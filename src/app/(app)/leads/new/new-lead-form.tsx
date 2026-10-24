"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, Loader2, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { NativeSelect } from "@/components/forms/native-select";
import { ToneBadge } from "@/components/status-badges";
import { BUSINESS_CATEGORIES, CATEGORY_LABELS } from "@/lib/domain/page-templates";
import type { SiteTemplate } from "@/lib/site-templates/types";
import { LEAD_SERVICES, LEAD_STATUS_LABELS, SERVICE_LABELS, phoneKey, type LeadDuplicate } from "@/lib/domain/leads";
import { createLeadAction, findDuplicatesAction, type NewLeadInput } from "../actions";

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

export function NewLeadForm({ today, owners, canChooseOwner, initialTemplate }: { today: string; owners: { id: string; full_name: string }[]; canChooseOwner: boolean; initialTemplate: Pick<SiteTemplate, "id" | "name" | "slug" | "category"> | null }) {
  const [v, setV] = useState(() => ({
    ...EMPTY,
    ...(initialTemplate ? { templateId: initialTemplate.id, category: initialTemplate.category } : {}),
  }));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [dups, setDups] = useState<{ key: string; rows: LeadDuplicate[] } | null>(null);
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
        start(async () => {
          const r = await createLeadAction(v);
          if (!r.ok) {
            setErrors(r.fieldErrors ?? {});
            toast.error(r.error);
            return;
          }
          toast.success(r.message ?? "Enquiry added");
          router.push(`/leads/${r.data.id}`);
        });
      }}
    >
      <div className="grid gap-5 sm:grid-cols-2">
        <Field id="name" label="Customer name" error={errors.name}>
          <Input id="name" value={v.name} onChange={set("name")} maxLength={120} required autoComplete="off" />
        </Field>
        <Field id="phone" label="Phone / WhatsApp" error={errors.phone}>
          <Input id="phone" type="tel" inputMode="tel" value={v.phone} onChange={set("phone")} onBlur={checkDuplicates} placeholder="98765 43210" maxLength={25} required />
        </Field>
        <Field id="businessName" label="Business name" optional error={errors.businessName}>
          <Input id="businessName" value={v.businessName} onChange={set("businessName")} maxLength={160} />
        </Field>
        <Field id="email" label="Email" optional error={errors.email}>
          <Input id="email" type="email" value={v.email} onChange={set("email")} maxLength={254} />
        </Field>
        <Field id="service" label="Service needed" error={errors.service}>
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
      </div>
      {initialTemplate && v.templateId === initialTemplate.id && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/40 bg-primary/5 p-4">
          <div>
            <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Selected design</p>
            <p className="font-bold">{initialTemplate.name} · {CATEGORY_LABELS[initialTemplate.category]}</p>
            <p className="text-sm text-muted-foreground">This attaches the sample design choice to the enquiry. It does not publish a client website.</p>
          </div>
          <Link href={`/templates/${initialTemplate.slug}`} className="text-sm font-bold text-primary hover:underline">View design</Link>
        </div>
      )}
      <Field id="message" label="Notes" optional error={errors.message}>
        <Textarea id="message" rows={4} value={v.message} onChange={set("message")} maxLength={2000} placeholder="Pages, features, budget range, how they heard about us…" />
      </Field>

      {dups && dups.rows.length > 0 && (
        <div role="status" className="grid gap-2 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm dark:border-amber-800 dark:bg-amber-950/40">
          <p className="flex items-center gap-2 font-medium">
            <AlertTriangle className="size-4 text-amber-600" /> This phone number is already in {dups.rows.length} enquir{dups.rows.length === 1 ? "y" : "ies"}
          </p>
          <ul className="grid gap-1">
            {dups.rows.map((d, i) =>
              d.visible && d.id ? (
                <li key={d.id} className="flex flex-wrap items-center gap-2">
                  <Link href={`/leads/${d.id}`} className="font-medium text-primary hover:underline" target="_blank">
                    {d.name} · {d.reference}
                  </Link>
                  {d.status && <ToneBadge tone="muted">{LEAD_STATUS_LABELS[d.status] ?? d.status}</ToneBadge>}
                  <span className="text-muted-foreground">Owner: {d.owner_name ?? "unassigned"}</span>
                </li>
              ) : (
                <li key={`hidden-${i}`} className="text-muted-foreground">
                  One enquiry handled by another team member — ask a manager before adding it again.
                </li>
              ),
            )}
          </ul>
          <p className="text-muted-foreground">Add a note to the existing enquiry instead, or continue if this is a different request.</p>
        </div>
      )}

      <div className="flex gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? <Loader2 className="animate-spin" /> : <Plus />} Add enquiry
        </Button>
        <Button type="button" variant="ghost" asChild>
          <Link href="/leads">Cancel</Link>
        </Button>
      </div>
    </form>
  );
}
