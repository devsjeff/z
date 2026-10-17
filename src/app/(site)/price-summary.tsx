import { formatMoney } from "@/lib/domain/money";
import { formatGstRate, type PriceBreakdown } from "@/lib/domain/pricing";

type Summary = Pick<PriceBreakdown, "lines" | "gst_mode" | "gst_rate_bp" | "taxable_amount" | "tax_amount" | "total" | "currency">;

/** Customer-facing price breakdown (public website styling). */
export function PriceSummary({ price, label = "Total" }: { price: Summary; label?: string }) {
  return (
    <dl className="grid gap-2 text-sm" data-testid="price-summary">
      {price.lines.map((l, i) => (
        <div key={i} className="flex justify-between gap-4 border-b border-white/10 pb-2">
          <dt className="text-white/75">
            {l.description}
            {l.quantity > 1 && <span className="text-white/45"> × {l.quantity}</span>}
          </dt>
          <dd className="tabular-nums">{formatMoney(l.amount, price.currency)}</dd>
        </div>
      ))}
      {price.gst_mode !== "none" && (
        <div className="flex justify-between gap-4 text-white/60">
          <dt>
            GST {formatGstRate(price.gst_rate_bp)}
            {price.gst_mode === "inclusive" ? " (included in the price)" : ""}
          </dt>
          <dd className="tabular-nums">{formatMoney(price.tax_amount, price.currency)}</dd>
        </div>
      )}
      <div className="flex justify-between gap-4 pt-1 text-lg font-bold">
        <dt>{label}</dt>
        <dd className="tabular-nums text-primary" data-testid="price-total">
          {formatMoney(price.total, price.currency)}
        </dd>
      </div>
    </dl>
  );
}
