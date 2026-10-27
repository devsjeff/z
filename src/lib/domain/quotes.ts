import type { GstMode, PackageAddon, PackageMode, PriceLine } from "./pricing";
import type { PaymentKind } from "./payments";

export const QUOTE_STATUSES = ["draft", "approved", "sent", "accepted", "declined", "withdrawn"] as const;
export type QuoteStatus = (typeof QUOTE_STATUSES)[number];

export const QUOTE_STATUS_LABELS: Record<QuoteStatus | "expired", string> = {
  draft: "Draft — needs approval",
  approved: "Approved — not sent",
  sent: "Sent to customer",
  accepted: "Accepted",
  declined: "Declined",
  withdrawn: "Withdrawn",
  expired: "Expired",
};

export const QUOTE_STATUS_TONES: Record<QuoteStatus | "expired", "neutral" | "info" | "success" | "warning" | "danger"> = {
  draft: "warning",
  approved: "info",
  sent: "info",
  accepted: "success",
  declined: "danger",
  withdrawn: "neutral",
  expired: "neutral",
};

/** Package row as staff read it (RLS: staff only). */
export interface ServicePackageRow {
  id: string;
  slug: string;
  name: string;
  description: string;
  mode: PackageMode;
  currency: string;
  base_price: number;
  included_pages: number;
  features: string[];
  addons: PackageAddon[];
  extra_page_price: number;
  max_extra_pages: number;
  gst_mode: GstMode;
  gst_rate_bp: number;
  delivery_days: number;
  terms: string;
  is_active: boolean;
  checkout_preapproved: boolean;
  sort_order: number;
  price_version: number;
  price_approved_at: string;
  updated_at: string;
}

/** What get_public_packages() returns — safe for anonymous visitors. */
export interface PublicPackage {
  slug: string;
  name: string;
  description: string;
  mode: PackageMode;
  currency: string;
  base_price: number;
  included_pages: number;
  features: string[];
  addons: PackageAddon[];
  extra_page_price: number;
  max_extra_pages: number;
  gst_mode: GstMode;
  gst_rate_bp: number;
  delivery_days: number;
  terms: string;
  price_version: number;
  starting_total: number;
}

export interface QuoteVersionRow {
  id: string;
  quote_id: string;
  version: number;
  package_id: string;
  package_snapshot: {
    name: string;
    slug: string;
    description: string;
    features: string[];
    included_pages: number;
    delivery_days: number;
  };
  extra_pages: number;
  addon_codes: string[];
  lines: PriceLine[];
  currency: string;
  subtotal: number;
  adjustment: number;
  adjustment_reason: string | null;
  gst_mode: GstMode;
  gst_rate_bp: number;
  taxable_amount: number;
  tax_amount: number;
  total: number;
  terms: string;
  valid_until: string;
  change_reason: string | null;
  created_at: string;
  approved_at: string | null;
  creator: { full_name: string } | null;
  approver: { full_name: string } | null;
}

/** What get_public_quote(token) returns — nothing internal. */
export interface PublicQuote {
  reference: string;
  status: QuoteStatus | "expired";
  source: "staff" | "instant";
  booking_rule: 1 | 2 | 3;
  version: number;
  customer_name: string;
  customer_business: string;
  package: { name: string; slug: string; description: string; features: string[]; included_pages: number; delivery_days: number };
  lines: PriceLine[];
  currency: string;
  subtotal: number;
  adjustment: number;
  gst_mode: GstMode;
  gst_rate_bp: number;
  taxable_amount: number;
  tax_amount: number;
  total: number;
  terms: string;
  valid_until: string;
  accepted_at: string | null;
  accepted_by_name: string | null;
  declined_at: string | null;
  payment: {
    reference: string;
    kind: PaymentKind;
    status: string;
    amount: number;
    currency: string;
    mode: "simulated" | "test" | "live" | null;
    pay_url: string | null;
    paid: boolean;
  } | null;
}

/** Customer-facing link token: 64 lowercase hex characters. */
export const QUOTE_TOKEN_PATTERN = /^[0-9a-f]{64}$/;

export function quoteLinkPath(token: string): string {
  return `/proposal/${token}`;
}
