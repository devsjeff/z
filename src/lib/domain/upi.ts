/**
 * UPI payout destinations and the commission split. The database enforces the
 * same rules (supabase/migrations/20261104000100_commission_split_and_upi_payouts.sql);
 * this file is for the UI and early validation only.
 */

/** name@handle — mirrors the database CHECK. Format only: it does not prove the ID exists or is yours. */
export const UPI_PATTERN = /^[a-z0-9._-]{2,100}@[a-z][a-z0-9.-]{1,63}$/;

export function normalizeUpi(value: string): string {
  return value.trim().toLowerCase();
}

export function isValidUpiFormat(value: string): boolean {
  return UPI_PATTERN.test(normalizeUpi(value));
}

/** "ravi.k@okhdfc" → "ra****@okhdfc" (matches private.mask_upi). */
export function maskUpi(upi: string | null | undefined): string | null {
  if (!upi) return null;
  const [user, handle] = upi.split("@");
  return `${user.slice(0, 2)}${"*".repeat(Math.max(user.length - 2, 1))}@${handle ?? ""}`;
}

/** Shown before saving or changing a UPI ID. The user must confirm explicitly. */
export const WRONG_UPI_WARNING =
  "IMPORTANT: Verify your UPI ID carefully before saving. An incorrect UPI ID may send money to the wrong recipient. Completed UPI transfers may be irreversible, and recovery is not guaranteed. We cannot promise to recover a mistaken payment. Confirm that the ID is correct and belongs to you.";

export const UPI_FORMAT_NOTE =
  "We only check the format here. A correct-looking UPI ID can still belong to someone else, so payouts start only after it is verified.";

export const DESTINATION_STATUSES = ["missing", "unverified", "pending_approval", "verified", "rejected"] as const;
export type DestinationStatus = (typeof DESTINATION_STATUSES)[number];

export const DESTINATION_STATUS_LABELS: Record<DestinationStatus, string> = {
  missing: "No UPI ID",
  unverified: "Not verified",
  pending_approval: "Checked by RazorpayX — waiting for founder",
  verified: "Verified",
  rejected: "Rejected",
};

export function destinationTone(status: DestinationStatus) {
  if (status === "verified") return "success" as const;
  if (status === "rejected") return "danger" as const;
  if (status === "missing") return "neutral" as const;
  return "warning" as const;
}

/** The split frozen on new projects: sales 30%, developer 25%, manager 15%, company 30%. */
export const COMMISSION_SPLIT = { sales: 30, developer: 25, manager: 15, company: 30 } as const;
export type SplitRole = keyof typeof COMMISSION_SPLIT;

/**
 * Split a confirmed, tax-exclusive amount (paise) the way the database does:
 * each staff share is rounded to the paisa, the company keeps the remainder.
 * Direct clients (no agent): the sales share goes to the founder / company.
 */
export function splitPayment(base: number, split: Record<SplitRole, number> = COMMISSION_SPLIT, hasAgent = true): Record<SplitRole, number> {
  const share = (pct: number) => Math.round((base * pct) / 100);
  const sales = hasAgent ? share(split.sales) : 0;
  const developer = share(split.developer);
  const manager = share(split.manager);
  return { sales, developer, manager, company: base - sales - developer - manager };
}
