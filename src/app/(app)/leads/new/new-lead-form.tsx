"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, CalendarClock, Check, Loader2, Plus, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { NativeSelect } from "@/components/forms/native-select";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { ToneBadge } from "@/components/status-badges";
import { BUSINESS_CATEGORIES, CATEGORY_LABELS } from "@/lib/domain/page-templates";
import type { SiteTemplate } from "@/lib/site-templates/types";
import { LEAD_SERVICES, LEAD_STATUS_LABELS, SALES_LEAD_STATUS_LABELS, SERVICE_LABELS, phoneKey, type LeadDuplicate } from "@/lib/domain/leads";
import { convertLeadAction, createLeadAction, findDuplicatesAction, type NewLeadInput } from "../actions";

const EMPTY: Required<NewLeadInput> = {
  name: "",
  phone: "",
  email: "",
  businessName: "",
  businessLinks: "",
  category: "",
  city: "",
  service: "website",
  message: "",
  ownerId: "",
  followUpOn: "",
  templateId: "",
  status: "new",
  requestType: "project",
};

function Field({ id, label, optional, error, children }: { id: string; label: string; optional?: boolean; error?: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>
        {label}
        {optional && <span className="font-normal text-muted-foreground"> (optional)</span>}
      </Label>
      {children}
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}

export function NewLeadForm({ today, owners, canChooseOwner, isSales, initialTemplate, initialTemplatePackageName, initialTemplatePrice, startProjectAfterCreate = false, discussionOnly = false }: { today: string; owners: { id: string; full_name: string }[]; canChooseOwner: boolean; isSales: boolean; initialTemplate: Pick<SiteTemplate, "id" | "name" | "slug" | "category"> | null; initialTemplatePackageName: string | null; initialTemplatePrice: string | null; startProjectAfterCreate?: boolean; discussionOnly?: boolean }) {
  const [v, setV] = useState(() => ({
    ...EMPTY,
    ...(initialTemplate ? { templateId: initialTemplate.id, category: initialTemplate.category } : {}),
  }));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [dups, setDups] = useState<{ key: string; rows: LeadDuplicate[] } | null>(null);
  const [readyToOrder, setReadyToOrder] = useState(false);
  const [readyError, setReadyError] = useState("");
  const [pending, start] = useTransition();
  const router = useRouter();
  const set = (k: keyof typeof EMPTY) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setV((s) => ({ ...s, [k]: e.target.value }));

  async function checkDuplicates() {
    const key = phoneKey(v.phone);
    if (key.length < 7 || dups?.key === key) return;
    const r = await findDuplicatesAction(v.phone);
    setDups({ key, rows: r.ok ? r.data : [] });
  }

  return (
    <form
      className="grid gap-5"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (isSales && startProjectAfterCreate && !readyToOrder) {
          setReadyError("Please confirm the customer agreed to the fixed price before continuing.");
          document.getElementById("ready-to-order")?.focus();
          return;
        }
        if (isSales && startProjectAfterCreate && !initialTemplatePrice) {
          toast.error("The fixed package price is unavailable. Ask a Manager or Founder before starting this order.");
          return;
        }
        setReadyError("");
        start(async () => {
          const r = await createLeadAction({ ...v, status: startProjectAfterCreate && isSales ? "qualified" : v.status, requestType: discussionOnly ? "discussion" : "project" });
          if (!r.ok) {
            setErrors(r.fieldErrors ?? {});
            toast.error(r.error);
            return;
          }
          if (startProjectAfterCreate) {
            const converted = await convertLeadAction(r.data.id);
            if (!converted.ok) {
              toast.error(`Client saved, but the project could not be started: ${converted.error}`);
              router.push(`/leads/${r.data.id}`);
              return;
            }
            toast.success("Customer saved. Complete the website brief and files to create the secure payment link.");
            router.push(`/projects/${converted.data.projectId}/edit${v.templateId ? `?template=${encodeURIComponent(v.templateId)}` : ""}`);
            return;
          }
          if (discussionOnly) {
            toast.success(r.message ?? "Call request sent to management. Your referral is saved.");
            router.push(`/leads/${r.data.id}`);
            return;
          }
          toast.success(isSales ? "Saved to your client book" : r.message ?? "Enquiry added");
          router.push(`/leads/${r.data.id}`);
        });
      }}
    >
      {startProjectAfterCreate ? (
        <div className="grid gap-3 rounded-xl border border-primary/30 bg-primary/5 p-4 text-sm">
          <p className="font-semibold">This is for a customer who has agreed to place a website order.</p>
          <p className="text-muted-foreground">The design and its fixed package price are selected above. Next, add their details and finish the website brief. ZEP creates the official payment link after the brief is submitted; work is forwarded to management only after the booking payment is confirmed.</p>
        </div>
      ) : discussionOnly ? (
        <div className="grid gap-2 rounded-xl border border-primary/30 bg-primary/5 p-4 text-sm">
          <p className="font-semibold">Quick callback request</p>
          <p className="text-muted-foreground">Only the customer’s name and phone are required. The manager and founder will see the request and handle the call. Your referral remains linked if it turns into a paid project.</p>
        </div>
      ) : isSales && (
        <div className="grid gap-1 rounded-xl border bg-muted/40 p-4 text-sm">
          <p className="font-semibold">Use the customer&apos;s own email for their client account.</p>
          <p className="text-muted-foreground">Project leads need an email so the customer can receive a secure invitation, log in with this same address, see payment updates and reset their password. Saving a contact does not start a project or charge anyone.</p>
        </div>
      )}
      {initialTemplate && v.templateId === initialTemplate.id && (
        <div className="grid gap-3 rounded-xl border-2 border-primary/40 bg-primary/5 p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="grid gap-1">
              <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Selected website design</p>
              <p className="font-bold">{initialTemplate.name} · {CATEGORY_LABELS[initialTemplate.category]}</p>
              {initialTemplatePrice ? (
                <p className="text-sm">{initialTemplatePackageName ?? "Fixed package"}: <strong>{initialTemplatePrice}</strong> <span className="text-muted-foreground">· set by ZEP, not editable here</span></p>
              ) : (
                <p className="text-sm font-medium text-amber-700 dark:text-amber-300">The current package price is unavailable. Do not share a payment link until the price is shown.</p>
              )}
              <p className="text-sm text-muted-foreground">This is a sample design. Your customer’s real details and photos are added in the next step.</p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link href={`/templates/${initialTemplate.slug}`} className="text-sm font-bold text-primary hover:underline">View sample</Link>
              {startProjectAfterCreate && <Link href="/templates?startProject=1" className="text-sm font-bold text-primary hover:underline">Change design</Link>}
            </div>
          </div>
        </div>
      )}
      {isSales && startProjectAfterCreate && (
        <label className="flex min-h-14 cursor-pointer items-start gap-3 rounded-xl border p-4 text-sm font-medium focus-within:ring-2 focus-within:ring-ring">
          <input
            id="ready-to-order"
            type="checkbox"
            required
            checked={readyToOrder}
            aria-describedby={readyError ? "ready-to-order-error" : undefined}
            onChange={(event) => {
              setReadyToOrder(event.target.checked);
              if (event.target.checked) setReadyError("");
            }}
            className="mt-0.5 size-5 accent-primary"
          />
          <span>I have confirmed the customer is ready to order at the fixed price shown above.</span>
        </label>
      )}
      {readyError && <p id="ready-to-order-error" role="alert" className="text-sm font-medium text-destructive">{readyError}</p>}
      <div className="grid gap-5 sm:grid-cols-2">
        <Field id="name" label="Customer name" error={errors.name}>
          <Input id="name" value={v.name} onChange={set("name")} maxLength={120} required autoComplete="off" />
        </Field>
        <Field id="phone" label="Phone / WhatsApp" error={errors.phone}>
          <Input id="phone" type="tel" inputMode="tel" value={v.phone} onChange={set("phone")} onBlur={checkDuplicates} placeholder="98765 43210" maxLength={25} required />
        </Field>
        {!discussionOnly && <>
        <Field id="businessName" label="Business name" optional error={errors.businessName}>
          <Input id="businessName" value={v.businessName} onChange={set("businessName")} maxLength={160} />
        </Field>
        <Field id="email" label={discussionOnly ? "Email" : "Client email"} optional={discussionOnly} error={errors.email}>
          <Input id="email" type="email" value={v.email} onChange={set("email")} maxLength={254} required={!discussionOnly} />
          {!discussionOnly && <p className="text-xs text-muted-foreground">Required. Enter the exact email the customer will use to log in. Their first password is their phone number (digits only); they can change or reset it later.</p>}
        </Field>
        <Field id="service" label={isSales ? "What are they looking for?" : "Service needed"} error={errors.service}>
          <NativeSelect id="service" value={v.service} onChange={set("service")}>
            {LEAD_SERVICES.map((s) => (
              <option key={s} value={s}>
                {SERVICE_LABELS[s]}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field id="category" label="Type of business" optional error={errors.category}>
          <NativeSelect id="category" value={v.category} onChange={set("category")}>
            <option value="">Select a category</option>
            {BUSINESS_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {CATEGORY_LABELS[c]}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field id="city" label="City" optional error={errors.city}>
          <Input id="city" value={v.city} onChange={set("city")} maxLength={120} />
        </Field>
        <Field id="businessLinks" label="Business links" optional error={errors.businessLinks}>
          <Input id="businessLinks" type="text" value={v.businessLinks} onChange={set("businessLinks")} maxLength={1000} placeholder="Website, Instagram, or reference links" />
        </Field>
        <Field id="followUpOn" label="First follow-up" optional error={errors.followUpOn}>
          <Input id="followUpOn" type="date" min={today} value={v.followUpOn} onChange={set("followUpOn")} />
        </Field>
        {canChooseOwner && (
          <Field id="ownerId" label="Owner" error={errors.ownerId}>
            <NativeSelect id="ownerId" value={v.ownerId} onChange={set("ownerId")}>
              <option value="">Me</option>
              {owners.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.full_name}
                </option>
              ))}
            </NativeSelect>
          </Field>
        )}
        </>}
      </div>
      {isSales && !discussionOnly && !startProjectAfterCreate && (
        <fieldset className="grid gap-2">
          <legend className="text-sm font-medium">Where are they now?</legend>
          <p className="text-xs text-muted-foreground">Choose a simple status. The follow-up reminder below is optional.</p>
          <RadioGroup
            value={v.status}
            onValueChange={(status) => setV((s) => ({ ...s, status: status as NewLeadInput["status"] }))}
            aria-label="Client status"
            className="grid gap-2 sm:grid-cols-3"
          >
            {([
              { value: "new", label: "New contact", hint: "Save the number and ask them later.", icon: CalendarClock },
              { value: "contacted", label: "Interested", hint: "You spoke and they want to know more.", icon: Check },
              { value: "qualified", label: "Serious", hint: "They are ready to discuss a website.", icon: Sparkles },
            ] as const).map(({ value, label, hint, icon: Icon }) => (
              <Label
                key={value}
                htmlFor={`contact-status-${value}`}
                className={`flex min-h-24 cursor-pointer items-start gap-3 rounded-xl border p-3 transition ${v.status === value ? "border-primary bg-primary/10 ring-1 ring-primary" : "bg-card hover:bg-muted/60"}`}
              >
                <RadioGroupItem id={`contact-status-${value}`} value={value} className="mt-0.5" />
                <span className="grid gap-1">
                  <span className="flex items-center gap-2 text-sm font-semibold"><Icon className="size-4" />{label}</span>
                  <span className="text-xs font-normal text-muted-foreground">{hint}</span>
                </span>
              </Label>
            ))}
          </RadioGroup>
        </fieldset>
      )}
      <Field id="message" label={discussionOnly ? "Additional information" : isSales ? "Notes for later" : "Notes"} optional error={errors.message}>
        <Textarea id="message" rows={4} value={v.message} onChange={set("message")} maxLength={2000} placeholder={discussionOnly ? "A good time to call or what they would like to discuss…" : isSales ? "What they need, when to call, or anything to remember…" : "Pages, features, budget range, how they heard about us…"} />
      </Field>

      {dups && dups.rows.length > 0 && (
        <div role="status" className="grid gap-2 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm dark:border-amber-800 dark:bg-amber-950/40">
          <p className="flex items-center gap-2 font-medium">
            <AlertTriangle className="size-4 text-amber-600" /> This phone number is already in {dups.rows.length} {isSales ? "client record" : "enquir"}{dups.rows.length === 1 ? "" : isSales ? "s" : "ies"}
          </p>
          <ul className="grid gap-1">
            {dups.rows.map((d, i) =>
              d.visible && d.id ? (
                <li key={d.id} className="flex flex-wrap items-center gap-2">
                  <Link href={`/leads/${d.id}`} className="font-medium text-primary hover:underline" target="_blank">
                    {d.name} · {d.reference}
                  </Link>
                  {d.status && <ToneBadge tone="muted">{(isSales ? SALES_LEAD_STATUS_LABELS : LEAD_STATUS_LABELS)[d.status] ?? d.status}</ToneBadge>}
                  <span className="text-muted-foreground">Owner: {d.owner_name ?? "unassigned"}</span>
                </li>
              ) : (
                <li key={`hidden-${i}`} className="text-muted-foreground">
                  One existing record handled by another team member — ask a manager before adding it again.
                </li>
              ),
            )}
          </ul>
          <p className="text-muted-foreground">Open the existing record to add a note, or continue if this is a different person.</p>
        </div>
      )}

      <div className="flex gap-2">
        <Button type="submit" disabled={pending || (isSales && startProjectAfterCreate && (!readyToOrder || !initialTemplatePrice))}>
          {pending ? <Loader2 className="animate-spin" /> : <Plus />} {startProjectAfterCreate ? "Save details and continue" : discussionOnly ? "Send call request" : isSales ? "Save contact" : "Add enquiry"}
        </Button>
        <Button type="button" variant="ghost" asChild>
          <Link href="/leads">Cancel</Link>
        </Button>
      </div>
    </form>
  );
}
