/**
 * Package pricing in integer paise. MIRROR of private.price_package in
 * supabase/migrations/20261021000100_packages_quotes.sql — the database result
 * is the one that is stored and charged; this copy is for previews and tests.
 * tests/db/quotes.test.ts fails if the two ever disagree.
 */

export const GST_MODES = ["exclusive", "inclusive", "none"] as const;
export type GstMode = (typeof GST_MODES)[number];

export const PACKAGE_MODES = ["instant", "quote"] as const;
export type PackageMode = (typeof PACKAGE_MODES)[number];

export const GST_MODE_LABELS: Record<GstMode, string> = {
  exclusive: "GST added on top",
  inclusive: "Price includes GST",
  none: "No GST",
};

export const PACKAGE_MODE_LABELS: Record<PackageMode, string> = {
  instant: "Instant checkout",
  quote: "Quote on request",
};

export const MAX_TOTAL_PAISE = 10_000_000_000;

export interface PackageAddon {
  code: string;
  name: string;
  price: number;
}

export interface PricedPackage {
  name: string;
  base_price: number;
  extra_page_price: number;
  max_extra_pages: number;
  addons: PackageAddon[];
  gst_mode: GstMode;
  gst_rate_bp: number;
  currency?: string;
}

export interface PriceLine {
  kind: "base" | "extra_pages" | "addon" | "adjustment";
  code: string | null;
  description: string;
  quantity: number;
  unit_price: number;
  amount: number;
}

export interface PriceBreakdown {
  currency: string;
  lines: PriceLine[];
  extra_pages: number;
  addon_codes: string[];
  subtotal: number;
  adjustment: number;
  gst_mode: GstMode;
  gst_rate_bp: number;
  taxable_amount: number;
  tax_amount: number;
  total: number;
}

export class PricingError extends Error {}

export function calculatePrice(
  pkg: PricedPackage,
  options: { extraPages?: number; addons?: readonly string[]; adjustment?: number } = {},
): PriceBreakdown {
  const extra = options.extraPages ?? 0;
  const adjustment = options.adjustment ?? 0;
  if (!Number.isInteger(extra) || extra < 0 || extra > pkg.max_extra_pages) {
    throw new PricingError(
      pkg.max_extra_pages === 0 ? "This package does not offer extra pages." : `You can add up to ${pkg.max_extra_pages} extra pages to this package.`,
    );
  }
  if (!Number.isSafeInteger(adjustment)) throw new PricingError("The price adjustment is not valid.");
  // Same as SQL: distinct, sorted codes; empty strings ignored.
  const codes = [...new Set((options.addons ?? []).filter((c) => c !== ""))].sort();
  if (codes.some((c) => !pkg.addons.some((a) => a.code === c))) {
    throw new PricingError("One of the selected add-ons is not available for this package.");
  }

  const lines: PriceLine[] = [
    { kind: "base", code: null, description: pkg.name, quantity: 1, unit_price: pkg.base_price, amount: pkg.base_price },
  ];
  let subtotal = pkg.base_price;
  if (extra > 0) {
    const amount = extra * pkg.extra_page_price;
    lines.push({ kind: "extra_pages", code: null, description: "Extra pages", quantity: extra, unit_price: pkg.extra_page_price, amount });
    subtotal += amount;
  }
  for (const addon of pkg.addons) {
    if (!codes.includes(addon.code)) continue;
    lines.push({ kind: "addon", code: addon.code, description: addon.name, quantity: 1, unit_price: addon.price, amount: addon.price });
    subtotal += addon.price;
  }
  if (adjustment !== 0) {
    lines.push({
      kind: "adjustment",
      code: null,
      description: adjustment < 0 ? "Discount" : "Additional charge",
      quantity: 1,
      unit_price: adjustment,
      amount: adjustment,
    });
  }

  const pre = subtotal + adjustment;
  if (pre < 0) throw new PricingError("The discount cannot be larger than the price.");
  const rate = pkg.gst_mode === "none" ? 0 : pkg.gst_rate_bp;
  let taxable: number;
  let tax: number;
  let total: number;
  // GST rounded half up to the nearest paisa (integer arithmetic only).
  if (pkg.gst_mode === "exclusive") {
    taxable = pre;
    tax = Math.floor((pre * rate + 5000) / 10000);
    total = pre + tax;
  } else if (pkg.gst_mode === "inclusive") {
    total = pre;
    taxable = Math.floor((pre * 20000 + (10000 + rate)) / (2 * (10000 + rate)));
    tax = total - taxable;
  } else {
    taxable = pre;
    tax = 0;
    total = pre;
  }
  if (total > MAX_TOTAL_PAISE) throw new PricingError("The total is too large.");

  return {
    currency: pkg.currency ?? "INR",
    lines,
    extra_pages: extra,
    addon_codes: codes,
    subtotal,
    adjustment,
    gst_mode: pkg.gst_mode,
    gst_rate_bp: rate,
    taxable_amount: taxable,
    tax_amount: tax,
    total,
  };
}

/** "18%" from basis points. */
export function formatGstRate(bp: number): string {
  return `${(bp / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}%`;
}

/** Add-on code derived from its name (same shape the database accepts). */
export function addonCode(name: string, taken: readonly string[] = []): string {
  const base =
    name
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 36) || "addon";
  const padded = base.length < 2 ? `${base}-x` : base;
  let code = padded;
  for (let i = 2; taken.includes(code); i++) code = `${padded}-${i}`;
  return code;
}
