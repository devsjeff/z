"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { NativeSelect } from "@/components/forms/native-select";
import { formatMoney, parseMajorToSubunits, subunitsToMajorString } from "@/lib/domain/money";
import { calculatePrice, formatGstRate, PACKAGE_MODE_LABELS, type PriceBreakdown } from "@/lib/domain/pricing";
import type { ServicePackageRow } from "@/lib/domain/quotes";
import { createQuoteAction, reviseQuoteAction } from "./actions";

export interface QuoteFormInitial {
  packageId: string;
  extraPages: number;
  addons: string[];
  adjustment: number;
  adjustmentReason: string;
  terms: string;
  validUntil: string;
}

export function PriceTable({ price }: { price: Pick<PriceBreakdown, "lines" | "gst_mode" | "gst_rate_bp" | "taxable_amount" | "tax_amount" | "total" | "currency"> }) {
  return (
    <table className="w-full text-sm">
      <tbody>
        {price.lines.map((l, i) => (
          <tr key={i} className="border-b last:border-0">
            <td className="py-1.5 pr-2">
              {l.description}
              {l.quantity > 1 && <span className="text-muted-foreground"> × {l.quantity}</span>}
            </td>
            <td className="py-1.5 text-right tabular-nums">{formatMoney(l.amount, price.currency)}</td>
          </tr>
        ))}
        {price.gst_mode !== "none" && (
          <tr className="text-muted-foreground">
            <td className="py-1.5 pr-2">
              GST {formatGstRate(price.gst_rate_bp)} {price.gst_mode === "inclusive" ? "(included)" : ""} on {formatMoney(price.taxable_amount, price.currency)}
            </td>
            <td className="py-1.5 text-right tabular-nums">{formatMoney(price.tax_amount, price.currency)}</td>
          </tr>
        )}
        <tr className="font-semibold">
          <td className="pt-2 pr-2">Total</td>
          <td className="pt-2 text-right tabular-nums">{formatMoney(price.total, price.currency)}</td>
        </tr>
      </tbody>
    </table>
  );
}

export function QuoteForm({
  packages,
  leadId,
  projectId,
  quoteId,
  initial,
}: {
  packages: ServicePackageRow[];
  leadId?: string | null;
  projectId?: string | null;
  /** Set when revising an existing quote (creates a new version). */
  quoteId?: string;
  initial: QuoteFormInitial;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [packageId, setPackageId] = useState(initial.packageId);
  const [extraPages, setExtraPages] = useState(String(initial.extraPages));
  const [addons, setAddons] = useState<string[]>(initial.addons);
  const [adjustmentKind, setAdjustmentKind] = useState<"none" | "discount" | "charge">(
    initial.adjustment < 0 ? "discount" : initial.adjustment > 0 ? "charge" : "none",
  );
  const [adjustmentAmount, setAdjustmentAmount] = useState(initial.adjustment ? subunitsToMajorString(Math.abs(initial.adjustment)) : "");
  const [adjustmentReason, setAdjustmentReason] = useState(initial.adjustmentReason);
  const [terms, setTerms] = useState(initial.terms);
  const [validUntil, setValidUntil] = useState(initial.validUntil);
  const [internalNote, setInternalNote] = useState("");
  const [changeReason, setChangeReason] = useState("");

  const pkg = packages.find((p) => p.id === packageId) ?? null;
  let preview: PriceBreakdown | null = null;
  let previewError: string | null = null;
  if (pkg) {
    try {
      const adj = adjustmentKind === "none" ? 0 : (parseMajorToSubunits(adjustmentAmount) ?? 0) * (adjustmentKind === "discount" ? -1 : 1);
      preview = calculatePrice(
        { ...pkg, base_price: Number(pkg.base_price), extra_page_price: Number(pkg.extra_page_price) },
        { extraPages: Number(extraPages) || 0, addons: addons.filter((a) => pkg.addons.some((x) => x.code === a)), adjustment: adj },
      );
    } catch (e) {
      previewError = (e as Error).message;
    }
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    const pricing = {
      packageId,
      extraPages: Number(extraPages) || 0,
      addons: pkg ? addons.filter((a) => pkg.addons.some((x) => x.code === a)) : [],
      adjustmentKind,
      adjustmentAmount,
      adjustmentReason,
      terms,
      validUntil,
    };
    start(async () => {
      const result = quoteId
        ? await reviseQuoteAction(quoteId, { ...pricing, changeReason })
        : await createQuoteAction({ ...pricing, leadId: leadId ?? null, projectId: projectId ?? null, internalNote });
      if (!result.ok) return setError(result.error);
      toast.success(result.message ?? "Saved");
      router.push(`/quotes/${result.data.id}`);
      router.refresh();
    });
  }

  return (
    <form onSubmit={submit} className="grid gap-6 lg:grid-cols-[1fr_340px]">
      <div className="grid content-start gap-4">
        <div className="grid gap-1.5">
          <Label htmlFor="q-package">Package</Label>
          <NativeSelect
            id="q-package"
            value={packageId}
            onChange={(e) => {
              setPackageId(e.target.value);
              setAddons([]);
              setExtraPages("0");
            }}
          >
            <option value="">Choose a package…</option>
            {packages.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} — {PACKAGE_MODE_LABELS[p.mode]}
              </option>
            ))}
          </NativeSelect>
          {pkg && (
            <p className="text-xs text-muted-foreground">
              {pkg.included_pages} pages included · delivery in about {pkg.delivery_days} days
            </p>
          )}
        </div>
        {pkg && pkg.max_extra_pages > 0 && (
          <div className="grid gap-1.5">
            <Label htmlFor="q-extra">Extra pages (max {pkg.max_extra_pages}, {formatMoney(Number(pkg.extra_page_price))} each)</Label>
            <Input id="q-extra" type="number" min={0} max={pkg.max_extra_pages} value={extraPages} onChange={(e) => setExtraPages(e.target.value)} className="w-32" />
          </div>
        )}
        {pkg && pkg.addons.length > 0 && (
          <fieldset className="grid gap-2">
            <legend className="mb-1 text-sm font-medium">Add-ons</legend>
            {pkg.addons.map((a) => (
              <label key={a.code} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  className="size-4 accent-primary"
                  checked={addons.includes(a.code)}
                  onChange={(e) => setAddons(e.target.checked ? [...addons, a.code] : addons.filter((x) => x !== a.code))}
                />
                {a.name} <span className="text-muted-foreground">({formatMoney(Number(a.price))})</span>
              </label>
            ))}
          </fieldset>
        )}
        <div className="grid gap-3 rounded-xl border p-4">
          <div className="flex flex-wrap items-end gap-3">
            <div className="grid gap-1.5">
              <Label htmlFor="q-adj-kind">Price adjustment</Label>
              <NativeSelect id="q-adj-kind" value={adjustmentKind} onChange={(e) => setAdjustmentKind(e.target.value as typeof adjustmentKind)} className="w-44">
                <option value="none">None</option>
                <option value="discount">Discount</option>
                <option value="charge">Extra charge</option>
              </NativeSelect>
            </div>
            {adjustmentKind !== "none" && (
              <div className="grid gap-1.5">
                <Label htmlFor="q-adj-amount">Amount (₹, before GST)</Label>
                <Input id="q-adj-amount" inputMode="decimal" value={adjustmentAmount} onChange={(e) => setAdjustmentAmount(e.target.value)} className="w-40" />
              </div>
            )}
          </div>
          {adjustmentKind !== "none" && (
            <div className="grid gap-1.5">
              <Label htmlFor="q-adj-reason">Why? (internal — recorded with your name)</Label>
              <Input id="q-adj-reason" value={adjustmentReason} onChange={(e) => setAdjustmentReason(e.target.value)} maxLength={500} required />
            </div>
          )}
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="q-valid">Valid until</Label>
          <Input id="q-valid" type="date" value={validUntil} onChange={(e) => setValidUntil(e.target.value)} className="w-48" required />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="q-terms">Terms (leave empty to use the package terms)</Label>
          <Textarea id="q-terms" rows={4} value={terms} onChange={(e) => setTerms(e.target.value)} maxLength={4000} />
        </div>
        {quoteId ? (
          <div className="grid gap-1.5">
            <Label htmlFor="q-change">Reason for this new version (internal)</Label>
            <Textarea id="q-change" rows={2} value={changeReason} onChange={(e) => setChangeReason(e.target.value)} maxLength={1000} required />
          </div>
        ) : (
          <div className="grid gap-1.5">
            <Label htmlFor="q-note">Internal note (never shown to the customer)</Label>
            <Textarea id="q-note" rows={2} value={internalNote} onChange={(e) => setInternalNote(e.target.value)} maxLength={2000} />
          </div>
        )}
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <Button type="submit" className="w-fit" disabled={pending || !pkg}>
          {pending && <Loader2 className="animate-spin" />} {quoteId ? "Save new version" : "Create quote"}
        </Button>
      </div>
      <aside className="grid content-start gap-2 rounded-xl border bg-muted/30 p-4">
        <p className="text-sm font-semibold">Price preview</p>
        {preview ? <PriceTable price={preview} /> : <p className="text-sm text-muted-foreground">{previewError ?? "Choose a package."}</p>}
        <p className="text-xs text-muted-foreground">The final price is calculated by the server from the package record when you save.</p>
      </aside>
    </form>
  );
}
