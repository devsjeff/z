"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { NativeSelect } from "@/components/forms/native-select";
import { formatMoney, parseMajorToSubunits, subunitsToMajorString } from "@/lib/domain/money";
import { calculatePrice, GST_MODE_LABELS, GST_MODES, PACKAGE_MODE_LABELS, PACKAGE_MODES, type GstMode, type PackageMode } from "@/lib/domain/pricing";
import type { ServicePackageRow } from "@/lib/domain/quotes";
import { savePackageAction } from "./actions";

interface AddonDraft {
  code: string;
  name: string;
  price: string;
}

const rupees = (paise: number) => (paise === 0 ? "0" : subunitsToMajorString(paise).replace(/\.00$/, ""));
const toPaise = (v: string) => (v.trim() === "" || /^0+(\.0{1,2})?$/.test(v.trim()) ? 0 : parseMajorToSubunits(v));

function Field({ id, label, hint, children }: { id: string; label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="grid content-start gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

export function PackageForm({ initial }: { initial: ServicePackageRow | null }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [slug, setSlug] = useState(initial?.slug ?? "");
  const [name, setName] = useState(initial?.name ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [mode, setMode] = useState<PackageMode>(initial?.mode ?? "instant");
  const [basePrice, setBasePrice] = useState(initial ? rupees(initial.base_price) : "");
  const [includedPages, setIncludedPages] = useState(String(initial?.included_pages ?? 5));
  const [features, setFeatures] = useState((initial?.features ?? []).join("\n"));
  const [addons, setAddons] = useState<AddonDraft[]>((initial?.addons ?? []).map((a) => ({ code: a.code, name: a.name, price: rupees(a.price) })));
  const [extraPagePrice, setExtraPagePrice] = useState(initial ? rupees(initial.extra_page_price) : "0");
  const [maxExtraPages, setMaxExtraPages] = useState(String(initial?.max_extra_pages ?? 0));
  const [gstMode, setGstMode] = useState<GstMode>(initial?.gst_mode ?? "exclusive");
  const [gstRate, setGstRate] = useState(String((initial?.gst_rate_bp ?? 1800) / 100));
  const [deliveryDays, setDeliveryDays] = useState(String(initial?.delivery_days ?? 14));
  const [terms, setTerms] = useState(initial?.terms ?? "");
  const [isActive, setIsActive] = useState(initial?.is_active ?? false);
  const [preapproved, setPreapproved] = useState(initial?.checkout_preapproved ?? false);
  const [sortOrder, setSortOrder] = useState(String(initial?.sort_order ?? 0));

  // Live preview only — the database recalculates every price itself.
  let preview: string;
  try {
    const base = toPaise(basePrice);
    const p = calculatePrice({
      name: name || "Package",
      base_price: base ?? 0,
      extra_page_price: toPaise(extraPagePrice) ?? 0,
      max_extra_pages: Number(maxExtraPages) || 0,
      addons: [],
      gst_mode: gstMode,
      gst_rate_bp: Math.round(Number(gstRate) * 100) || 0,
    });
    preview = base === null ? "—" : `${formatMoney(p.total)}${p.tax_amount ? ` (incl. ${formatMoney(p.tax_amount)} GST)` : ""}`;
  } catch {
    preview = "—";
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    start(async () => {
      const result = await savePackageAction(initial?.id ?? null, {
        slug,
        name,
        description,
        mode,
        basePrice,
        includedPages: Number(includedPages),
        features,
        addons,
        extraPagePrice,
        maxExtraPages: Number(maxExtraPages),
        gstMode,
        gstRatePercent: gstMode === "none" ? "0" : gstRate,
        deliveryDays: Number(deliveryDays),
        terms,
        isActive,
        checkoutPreapproved: mode === "instant" && preapproved,
        sortOrder: Number(sortOrder),
      });
      if (!result.ok) return setError(result.error);
      toast.success(result.message ?? "Saved");
      router.push("/settings/packages");
      router.refresh();
    });
  }

  return (
    <form onSubmit={submit} className="grid gap-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="pkg-name" label="Package name">
          <Input id="pkg-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} required />
        </Field>
        <Field id="pkg-slug" label="Web address" hint={initial ? "Fixed once created (used in links)." : "Lowercase letters, numbers and dashes, e.g. business-website."}>
          <Input id="pkg-slug" value={slug} onChange={(e) => setSlug(e.target.value.toLowerCase())} maxLength={60} disabled={Boolean(initial)} required />
        </Field>
        <Field id="pkg-desc" label="Description">
          <Textarea id="pkg-desc" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={1000} />
        </Field>
        <Field id="pkg-features" label="Included features" hint="One per line. Shown to customers.">
          <Textarea id="pkg-features" rows={3} value={features} onChange={(e) => setFeatures(e.target.value)} maxLength={4000} />
        </Field>
        <Field id="pkg-mode" label="How customers buy it">
          <NativeSelect id="pkg-mode" value={mode} onChange={(e) => setMode(e.target.value as PackageMode)}>
            {PACKAGE_MODES.map((m) => (
              <option key={m} value={m}>
                {PACKAGE_MODE_LABELS[m]}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field id="pkg-order" label="Display order" hint="Lower numbers show first.">
          <Input id="pkg-order" type="number" min={0} max={1000} value={sortOrder} onChange={(e) => setSortOrder(e.target.value)} />
        </Field>
      </div>

      <fieldset className="grid gap-4 rounded-xl border p-4">
        <legend className="px-1 text-sm font-semibold">Price</legend>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field id="pkg-base" label="Base price (₹)">
            <Input id="pkg-base" inputMode="decimal" value={basePrice} onChange={(e) => setBasePrice(e.target.value)} placeholder="14999" required />
          </Field>
          <Field id="pkg-pages" label="Included pages">
            <Input id="pkg-pages" type="number" min={1} max={100} value={includedPages} onChange={(e) => setIncludedPages(e.target.value)} />
          </Field>
          <Field id="pkg-days" label="Delivery estimate (days)">
            <Input id="pkg-days" type="number" min={1} max={365} value={deliveryDays} onChange={(e) => setDeliveryDays(e.target.value)} />
          </Field>
          <Field id="pkg-extra" label="Extra page price (₹)">
            <Input id="pkg-extra" inputMode="decimal" value={extraPagePrice} onChange={(e) => setExtraPagePrice(e.target.value)} />
          </Field>
          <Field id="pkg-max-extra" label="Max extra pages" hint="0 = no extra pages.">
            <Input id="pkg-max-extra" type="number" min={0} max={100} value={maxExtraPages} onChange={(e) => setMaxExtraPages(e.target.value)} />
          </Field>
          <Field id="pkg-gst" label="GST">
            <div className="flex gap-2">
              <NativeSelect id="pkg-gst" className="flex-1" value={gstMode} onChange={(e) => setGstMode(e.target.value as GstMode)}>
                {GST_MODES.map((g) => (
                  <option key={g} value={g}>
                    {GST_MODE_LABELS[g]}
                  </option>
                ))}
              </NativeSelect>
              {gstMode !== "none" && (
                <Input aria-label="GST rate (%)" className="w-20" inputMode="decimal" value={gstRate} onChange={(e) => setGstRate(e.target.value)} />
              )}
            </div>
          </Field>
        </div>
        <p className="text-sm text-muted-foreground">
          Customer pays from: <strong className="text-foreground">{preview}</strong>
        </p>
      </fieldset>

      <fieldset className="grid gap-3 rounded-xl border p-4">
        <legend className="px-1 text-sm font-semibold">Add-ons</legend>
        {addons.length === 0 && <p className="text-sm text-muted-foreground">No add-ons yet.</p>}
        {addons.map((a, i) => (
          <div key={i} className="flex flex-wrap items-end gap-2">
            <div className="grid min-w-48 flex-1 gap-1.5">
              <Label htmlFor={`addon-name-${i}`}>Add-on</Label>
              <Input
                id={`addon-name-${i}`}
                value={a.name}
                maxLength={80}
                onChange={(e) => setAddons(addons.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))}
              />
            </div>
            <div className="grid w-32 gap-1.5">
              <Label htmlFor={`addon-price-${i}`}>Price (₹)</Label>
              <Input
                id={`addon-price-${i}`}
                inputMode="decimal"
                value={a.price}
                onChange={(e) => setAddons(addons.map((x, j) => (j === i ? { ...x, price: e.target.value } : x)))}
              />
            </div>
            <Button type="button" variant="ghost" size="icon" aria-label={`Remove ${a.name || "add-on"}`} onClick={() => setAddons(addons.filter((_, j) => j !== i))}>
              <Trash2 />
            </Button>
          </div>
        ))}
        <Button type="button" variant="outline" className="w-fit" disabled={addons.length >= 20} onClick={() => setAddons([...addons, { code: "", name: "", price: "" }])}>
          <Plus /> Add an add-on
        </Button>
      </fieldset>

      <Field id="pkg-terms" label="Terms shown on quotes and orders">
        <Textarea id="pkg-terms" rows={4} value={terms} onChange={(e) => setTerms(e.target.value)} maxLength={4000} placeholder="Work starts after payment. Two rounds of changes included…" />
      </Field>

      <div className="grid gap-3 rounded-xl border p-4 text-sm">
        <label className="flex items-start gap-3">
          <input type="checkbox" className="mt-0.5 size-4 accent-primary" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />
          <span>
            <strong>Active</strong> — shown on the public pricing page and available for quotes.
          </span>
        </label>
        {mode === "instant" && (
          <label className="flex items-start gap-3">
            <input type="checkbox" className="mt-0.5 size-4 accent-primary" checked={preapproved} onChange={(e) => setPreapproved(e.target.checked)} />
            <span>
              <strong>Pre-approve online payments at this price</strong> — customers get a secure payment link straight away. This is your founder
              approval of every online order for this package at exactly this price; it is recorded on each payment and in the audit log. Leave it off
              to approve each online order yourself in the payment ledger. Changing any price later records a new approval.
            </span>
          </label>
        )}
      </div>

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <Button type="submit" className="w-fit" disabled={pending}>
        {pending && <Loader2 className="animate-spin" />} {initial ? "Save package" : "Create package"}
      </Button>
    </form>
  );
}
