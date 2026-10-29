"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Loader2, Lock, ReceiptText } from "lucide-react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { formatMoney } from "@/lib/domain/money";
import { bookingAmount, bookingRuleDescription } from "@/lib/domain/payments";
import { BUSINESS_CATEGORIES, CATEGORY_LABELS } from "@/lib/domain/page-templates";
import type { PriceBreakdown } from "@/lib/domain/pricing";
import type { PublicPackage } from "@/lib/domain/quotes";
import { PriceSummary } from "../price-summary";
import { ScaledPreview } from "@/components/site-templates/scaled-preview";
import { getTemplate } from "@/lib/site-templates/catalog";
import { personaliseTemplate } from "@/lib/site-templates/personalize";
import { CUSTOM_DESIGN_ID } from "@/lib/domain/website-packages";
import { placeOrderAction, previewCheckoutAction } from "./actions";

const field =
  "h-12 w-full rounded-xl border border-white/12 bg-[#120a22] px-4 text-base text-white placeholder:text-white/35 outline-none transition focus:border-[#8b5cf6] focus:ring-3 focus:ring-[#8b5cf6]/30 disabled:opacity-60";

function Field({
  label,
  error,
  children,
  optional,
}: {
  label: string;
  error?: string;
  children: React.ReactNode;
  optional?: boolean;
}) {
  return (
    <label className="grid gap-1.5 text-sm font-semibold text-white">
      <span>
        {label}
        {optional && <span className="ml-1 font-normal text-white/45">(optional)</span>}
      </span>
      {children}
      {error && <span className="text-xs font-normal text-red-300">{error}</span>}
    </label>
  );
}

export interface DesignOption {
  id: string;
  name: string;
  category: string;
}

export function CheckoutForm({
  pkg,
  designs,
  presetDesign,
  allowCustom = false,
}: {
  pkg: PublicPackage;
  designs: DesignOption[];
  presetDesign: string;
  allowCustom?: boolean;
}) {
  const router = useRouter();
  const [startedAt] = useState(() => Date.now());
  const [pending, start] = useTransition();
  const [extraPages, setExtraPages] = useState(0);
  const [addons, setAddons] = useState<string[]>([]);
  const preset = designs.find((d) => d.id === presetDesign);
  const [category, setCategory] = useState(preset?.category ?? "");
  const [templateId, setTemplateId] = useState(
    preset?.id ?? (allowCustom && presetDesign === CUSTOM_DESIGN_ID ? CUSTOM_DESIGN_ID : ""),
  );
  const [form, setForm] = useState({ name: "", phone: "", email: "", businessName: "", city: "", message: "", website: "" });
  const [consent, setConsent] = useState(false);
  const [price, setPrice] = useState<PriceBreakdown | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const shownDesigns = designs.filter((d) => !category || category === "other" || d.category === category);
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm({ ...form, [k]: e.target.value });
  const editing = price === null;
  // Live preview of the chosen design with the customer's own details.
  const chosen = templateId && templateId !== CUSTOM_DESIGN_ID ? getTemplate(templateId) : undefined;
  const preview = chosen
    ? personaliseTemplate(chosen, { businessName: form.businessName || form.name, city: form.city, about: form.message })
    : null;

  function review(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    const errs: Record<string, string> = {};
    if (!form.name.trim()) errs.name = "Please enter your name.";
    if (!form.phone.trim()) errs.phone = "Please enter your phone number.";
    if (!form.email.trim()) errs.email = "Client email is required for account setup and project updates.";
    else if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(form.email.trim())) errs.email = "Enter a valid email address.";
    if (!templateId) errs.templateId = "Choose a design for your website.";
    if (!consent) errs.consent = "Please allow us to contact you about this order.";
    setFieldErrors(errs);
    if (Object.keys(errs).length) return setError("Please check the highlighted fields.");
    start(async () => {
      const r = await previewCheckoutAction({ slug: pkg.slug, extraPages, addons });
      if (!r.ok) return setError(r.error);
      setPrice(r.price);
    });
  }

  function confirm() {
    if (!price) return;
    setError(null);
    start(async () => {
      const r = await placeOrderAction({
        slug: pkg.slug,
        extraPages,
        addons,
        ...form,
        category,
        templateId,
        consent: consent ? "on" : "",
        expectedTotal: price.total,
        startedAt,
      });
      if (r.ok) return router.push(r.url);
      setError(r.error);
      setFieldErrors(r.fieldErrors ?? {});
      if (r.fieldErrors || r.priceChanged) setPrice(null);
    });
  }

  return (
    <form
      onSubmit={review}
      className="grid gap-6 rounded-3xl border border-white/10 bg-[#1c1331] p-6 shadow-2xl shadow-black/40 sm:p-8"
      noValidate
    >
      {/* Honeypot: hidden from people, filled by bots. */}
      <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label>
          Website <input name="website" tabIndex={-1} autoComplete="off" value={form.website} onChange={set("website")} />
        </label>
      </div>
      {error && (
        <p role="alert" className="rounded-xl border border-red-400/40 bg-red-950/40 px-4 py-3 text-sm text-red-200">
          {error}
        </p>
      )}

      <fieldset disabled={!editing || pending} className="grid gap-5">
        <legend className="mb-2 text-lg font-bold">1. Your package</legend>
        {pkg.max_extra_pages > 0 && (
          <Field label={`Extra pages (${formatMoney(pkg.extra_page_price, pkg.currency)} each, up to ${pkg.max_extra_pages})`}>
            <input
              type="number"
              min={0}
              max={pkg.max_extra_pages}
              value={extraPages}
              onChange={(e) => setExtraPages(Math.max(0, Math.min(pkg.max_extra_pages, Math.trunc(Number(e.target.value) || 0))))}
              className={cn(field, "w-32")}
            />
          </Field>
        )}
        {pkg.addons.length > 0 && (
          <div className="grid gap-2">
            <p className="text-sm font-semibold">Add-ons (optional)</p>
            {pkg.addons.map((a) => (
              <label key={a.code} className="flex items-center gap-3 rounded-xl border border-white/10 px-4 py-3 text-sm">
                <input
                  type="checkbox"
                  className="size-4 accent-[#c6f432]"
                  checked={addons.includes(a.code)}
                  onChange={(e) => setAddons(e.target.checked ? [...addons, a.code] : addons.filter((x) => x !== a.code))}
                />
                <span className="flex-1">{a.name}</span>
                <span className="text-white/70 tabular-nums">+ {formatMoney(a.price, pkg.currency)}</span>
              </label>
            ))}
          </div>
        )}
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Type of business" optional>
            <select
              value={category}
              onChange={(e) => {
                setCategory(e.target.value);
                const still = designs.find((d) => d.id === templateId);
                if (still && e.target.value && e.target.value !== "other" && still.category !== e.target.value) setTemplateId("");
              }}
              className={cn(field, "appearance-none")}
            >
              <option value="">Select a category</option>
              {BUSINESS_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {CATEGORY_LABELS[c]}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Website design" error={fieldErrors.templateId}>
            <select
              value={templateId}
              onChange={(e) => setTemplateId(e.target.value)}
              className={cn(field, "appearance-none")}
              required
            >
              <option value="">Choose a design</option>
              {allowCustom && <option value={CUSTOM_DESIGN_ID}>Custom design — made only for my brand</option>}
              {shownDesigns.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <a
          href={`/designs?package=${pkg.slug}${category && category !== "other" ? `&category=${category}` : ""}`}
          className="text-primary w-fit text-sm hover:underline"
        >
          ← Browse designs with live previews
        </a>
      </fieldset>

      {preview ? (
        <section aria-labelledby="preview-heading" className="grid gap-3 rounded-2xl border border-white/10 bg-[#120a22] p-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="preview-heading" className="text-sm font-bold">
              Your website preview
            </h2>
            <span className="text-xs text-white/50">Updates as you type your details below</span>
          </div>
          <div className="overflow-hidden rounded-xl border border-white/10">
            <ScaledPreview template={preview.template} />
          </div>
          <p className="text-xs text-white/55">
            This is a guide, not your finished website. Our developer builds the real site with your content. Sample parts that
            will be replaced: {preview.replacedSamples.join(" · ")}.
          </p>
        </section>
      ) : templateId === CUSTOM_DESIGN_ID ? (
        <p className="rounded-2xl border border-white/10 bg-[#120a22] p-4 text-sm text-white/65">
          Custom design: after you order, our designer contacts you for your brand colours, reference websites and content, then
          shares design previews for approval.
        </p>
      ) : null}

      <fieldset disabled={!editing || pending} className="grid gap-5">
        <legend className="mb-2 text-lg font-bold">2. Your details</legend>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Full name" error={fieldErrors.name}>
            <input value={form.name} onChange={set("name")} className={field} autoComplete="name" maxLength={120} required />
          </Field>
          <Field label="Business name" optional error={fieldErrors.businessName}>
            <input
              value={form.businessName}
              onChange={set("businessName")}
              className={field}
              autoComplete="organization"
              maxLength={160}
            />
          </Field>
          <Field label="Phone / WhatsApp number" error={fieldErrors.phone}>
            <input
              value={form.phone}
              onChange={set("phone")}
              type="tel"
              inputMode="tel"
              className={field}
              autoComplete="tel"
              placeholder="98765 43210"
              maxLength={25}
              required
            />
          </Field>
          <Field label="Client email" error={fieldErrors.email}>
            <input
              value={form.email}
              onChange={set("email")}
              type="email"
              className={field}
              autoComplete="email"
              maxLength={254}
              required
            />
            <p className="text-xs text-white/55">Use the same email for your client login, payment updates and password reset. Your first password will be your phone number (digits only); you can change it after signing in.</p>
          </Field>
          <Field label="City" optional error={fieldErrors.city}>
            <input value={form.city} onChange={set("city")} className={field} autoComplete="address-level2" maxLength={120} />
          </Field>
        </div>
        <Field label="Anything we should know?" optional error={fieldErrors.message}>
          <textarea
            value={form.message}
            onChange={set("message")}
            rows={3}
            maxLength={2000}
            className={cn(field, "h-auto py-3")}
            placeholder="Colours you like, pages you need…"
          />
        </Field>
        <label className="flex items-start gap-3 text-sm text-white/75">
          <input
            type="checkbox"
            checked={consent}
            onChange={(e) => setConsent(e.target.checked)}
            className="mt-1 size-4 accent-[#c6f432]"
          />
          <span>
            I agree that ZEP Tech Solution may call, WhatsApp or email me about this order, and I accept the{" "}
            <a href="/terms" target="_blank" className="text-primary underline">
              terms
            </a>{" "}
            and{" "}
            <a href="/refund-policy" target="_blank" className="text-primary underline">
              refund policy
            </a>
            .{fieldErrors.consent && <span className="block text-xs text-red-300">{fieldErrors.consent}</span>}
          </span>
        </label>
      </fieldset>

      {editing ? (
        <Button type="submit" size="lg" disabled={pending} className="h-13 rounded-full text-base tracking-wide uppercase">
          {pending ? <Loader2 className="animate-spin" /> : <ReceiptText />} Review price
        </Button>
      ) : (
        <section aria-labelledby="review-heading" className="border-primary/40 grid gap-4 rounded-2xl border bg-[#120a22] p-5">
          <h2 id="review-heading" className="text-lg font-bold">
            3. Review your order
          </h2>
          <PriceSummary price={price} label="Total project price" />
          <div className="grid gap-2 rounded-xl border border-white/10 bg-white/[.03] p-4 text-sm sm:grid-cols-2">
            <div>
              <p className="text-xs text-white/55">Booking payment to start</p>
              <p className="mt-1 font-semibold tabular-nums">{formatMoney(bookingAmount(price.total), pkg.currency)}</p>
            </div>
            <div>
              <p className="text-xs text-white/55">Remaining after your preview</p>
              <p className="mt-1 font-semibold tabular-nums">
                {formatMoney(price.total - bookingAmount(price.total), pkg.currency)}
              </p>
            </div>
            <p className="text-xs leading-5 text-white/55 sm:col-span-2">
              The booking amount is {bookingRuleDescription(3)}. We begin after the payment is confirmed. The remaining balance
              is the exact remainder after the booking payment and is due after preview approval, before live-site handover.
            </p>
          </div>
          {pkg.terms && <p className="text-xs whitespace-pre-wrap text-white/55">{pkg.terms}</p>}
          <div className="flex flex-wrap gap-3">
            <Button
              type="button"
              size="lg"
              disabled={pending}
              onClick={confirm}
              className="h-13 flex-1 rounded-full text-base tracking-wide uppercase"
            >
              {pending ? <Loader2 className="animate-spin" /> : <Lock />} Confirm order & view payment
            </Button>
            <Button
              type="button"
              variant="outline"
              size="lg"
              disabled={pending}
              onClick={() => setPrice(null)}
              className="h-13 rounded-full border-white/20 bg-transparent"
            >
              <ArrowLeft /> Change
            </Button>
          </div>
          <p className="text-xs text-white/50">
            The price and booking amount are calculated by our server. Pay only through the secure ZEP payment link; we never ask
            you to pay a personal UPI ID or bank account.
          </p>
        </section>
      )}
    </form>
  );
}
