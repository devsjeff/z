"use client";

import { useActionState, useState } from "react";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, Loader2, Send } from "lucide-react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { BUSINESS_CATEGORIES, CATEGORY_LABELS } from "@/lib/domain/page-templates";
import { LEAD_SERVICES, SERVICE_LABELS } from "@/lib/domain/leads";
import { submitEnquiryAction, type EnquiryState } from "./actions";
import { formatPackagePrice, getWebsitePackage } from "@/lib/domain/website-packages";

const field =
  "h-12 w-full rounded-xl border border-white/12 bg-[#120a22] px-4 text-base text-white placeholder:text-white/35 outline-none transition focus:border-[#8b5cf6] focus:ring-3 focus:ring-[#8b5cf6]/30";

function Field({ label, error, children, optional }: { label: string; error?: string; children: React.ReactNode; optional?: boolean }) {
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

export function QuoteForm({ designs }: { designs: { id: string; name: string }[] }) {
  const params = useSearchParams();
  // Re-mount when "Ask for a quote" / "I like this" links change the presets.
  const key = ["service", "design", "category", "package"].map((k) => params.get(k) ?? "").join("|");
  return <QuoteFormInner key={key} designs={designs} params={params} />;
}

function QuoteFormInner({ designs, params }: { designs: { id: string; name: string }[]; params: URLSearchParams | ReturnType<typeof useSearchParams> }) {
  const [state, action, pending] = useActionState<EnquiryState, FormData>(submitEnquiryAction, {});
  const [startedAt] = useState(() => Date.now());
  const presetService = params.get("service") ?? "website";
  const chosenPackage = getWebsitePackage(params.get("package"));
  const isCustom = presetService === "custom_software";
  const presetDesign = params.get("design") ?? "";
  const presetCategory = params.get("category") ?? "";
  const e = state.fieldErrors ?? {};

  if (state.ok) {
    return (
      <div className="grid justify-items-center gap-3 rounded-3xl border border-white/10 bg-[#1c1331] p-10 text-center" role="status">
        <CheckCircle2 className="size-12 text-primary" />
        <h3 className="text-2xl font-bold">Thank you! We have your request.</h3>
        <p className="max-w-md text-white/70">
          Our team will call you soon with next steps.
          {state.reference && state.reference !== "RECEIVED" && (
            <>
              {" "}
              Your reference is <strong className="font-mono text-white">{state.reference}</strong>.
            </>
          )}
        </p>
      </div>
    );
  }

  return (
    <form action={action} className="grid gap-5 rounded-3xl border border-white/10 bg-[#1c1331] p-6 shadow-2xl shadow-black/40 sm:p-8" noValidate>
      <input type="hidden" name="startedAt" value={startedAt} />
      <input type="hidden" name="packageSlug" value={params.get("package") ?? ""} />
      {chosenPackage && (
        <p className="rounded-xl border border-primary/40 bg-primary/10 px-4 py-3 text-sm">
          Package: <strong>{chosenPackage.name}</strong> · from {formatPackagePrice(chosenPackage.price)}
        </p>
      )}
      {/* Honeypot: hidden from people, filled by bots. */}
      <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label>
          Website <input name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      {state.error && (
        <p role="alert" className="rounded-xl border border-red-400/40 bg-red-950/40 px-4 py-3 text-sm text-red-200">
          {state.error}
        </p>
      )}
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Full name" error={e.name}>
          <input name="name" className={field} autoComplete="name" maxLength={120} required />
        </Field>
        <Field label="Business name" optional error={e.businessName}>
          <input name="businessName" className={field} autoComplete="organization" maxLength={160} />
        </Field>
        <Field label="Phone / WhatsApp number" error={e.phone}>
          <input name="phone" type="tel" inputMode="tel" className={field} autoComplete="tel" placeholder="98765 43210" maxLength={25} required />
        </Field>
        <Field label="Email" optional error={e.email}>
          <input name="email" type="email" className={field} autoComplete="email" maxLength={254} />
        </Field>
        <Field label="Service required" error={e.service}>
          <select name="service" defaultValue={presetService} className={cn(field, "appearance-none")}>
            {LEAD_SERVICES.map((s) => (
              <option key={s} value={s}>
                {SERVICE_LABELS[s]}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Type of business" optional error={e.category}>
          <select name="category" defaultValue={presetCategory} className={cn(field, "appearance-none")}>
            <option value="">Select a category</option>
            {BUSINESS_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {CATEGORY_LABELS[c]}
              </option>
            ))}
          </select>
        </Field>
        <Field label="City" optional error={e.city}>
          <input name="city" className={field} autoComplete="address-level2" maxLength={120} />
        </Field>
        <Field label="Design you liked" optional error={e.templateId}>
          <select name="templateId" defaultValue={presetDesign} className={cn(field, "appearance-none")}>
            <option value="">Not sure yet</option>
            {designs.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </Field>
      </div>
      {isCustom && (
        <fieldset className="grid gap-5 rounded-2xl border border-dashed border-white/15 p-4">
          <legend className="px-1 text-sm font-semibold">Custom project details (optional)</legend>
          <Field label="Websites you like" optional error={e.referenceSites}>
            <textarea name="referenceSites" rows={2} maxLength={600} className={cn(field, "h-auto py-3")} placeholder="Paste links to websites whose look or features you like" />
          </Field>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Budget range" optional error={e.budget}>
              <select name="budget" defaultValue="" className={cn(field, "appearance-none")}>
                <option value="">Not sure yet</option>
                <option>Under ₹25,000</option>
                <option>₹25,000 – ₹50,000</option>
                <option>₹50,000 – ₹1,00,000</option>
                <option>Above ₹1,00,000</option>
              </select>
            </Field>
            <Field label="When do you need it?" optional error={e.deadline}>
              <input name="deadline" className={field} maxLength={60} placeholder="e.g. by 15 December" />
            </Field>
          </div>
        </fieldset>
      )}
      <Field label="Tell us about your project" optional error={e.message}>
        <textarea name="message" rows={4} maxLength={2000} className={cn(field, "h-auto py-3")} placeholder="Pages you need, features, timeline, budget range…" />
      </Field>
      <label className="flex items-start gap-3 text-sm text-white/75">
        <input type="checkbox" name="consent" className="mt-1 size-4 accent-[#c6f432]" required />
        <span>
          I agree that ZEP Tech Solution may call, WhatsApp or email me about this request.
          {e.consent && <span className="block text-xs text-red-300">{e.consent}</span>}
        </span>
      </label>
      <Button type="submit" size="lg" disabled={pending} className="h-13 rounded-full text-base tracking-wide uppercase">
        {pending ? <Loader2 className="animate-spin" /> : <Send />} Get my free quote
      </Button>
      <p className="text-center text-xs text-white/45">No spam. We only use your details to respond to this request.</p>
    </form>
  );
}
