import type { Tone } from "@/lib/domain/payments";

/**
 * Earnings ledger and payout vocabulary. The rules themselves live in the
 * database (supabase/migrations/20261103000400_earnings_ledger_and_payouts.sql);
 * this file only labels them for the UI.
 */

export const LEDGER_KINDS = [
  "commission_earned",
  "commission_reversed",
  "commission_reinstated",
  "commission_founder_earned",
  "commission_founder_reversed",
  "commission_founder_reinstated",
  "developer_earned",
  "adjustment",
  "developer_share",
  "manager_share",
] as const;
export type LedgerKind = (typeof LEDGER_KINDS)[number];

export const LEDGER_KIND_LABELS: Record<LedgerKind, string> = {
  commission_earned: "Commission earned",
  commission_reversed: "Commission reversed",
  commission_reinstated: "Commission reinstated",
  commission_founder_earned: "Founder share earned",
  commission_founder_reversed: "Founder share reversed",
  commission_founder_reinstated: "Founder share reinstated",
  developer_earned: "Delivery payment",
  adjustment: "Adjustment by the founder",
  developer_share: "Developer share (25%)",
  manager_share: "Manager share (15%)",
};

export const PAYOUT_STATUSES = [
  "pending_review",
  "approved",
  "queued",
  "processing",
  "paid",
  "failed",
  "cancelled",
  "reversed",
  "disputed",
] as const;
export type PayoutStatus = (typeof PAYOUT_STATUSES)[number];

export const PAYOUT_STATUS_LABELS: Record<PayoutStatus, string> = {
  pending_review: "Waiting for manager or founder review",
  approved: "Approved — not sent yet",
  queued: "Sent to RazorpayX",
  processing: "Processing at the bank",
  paid: "Paid",
  failed: "Failed",
  cancelled: "Cancelled",
  reversed: "Reversed",
  disputed: "Disputed",
};


export function payoutTone(status: PayoutStatus): Tone {
  if (status === "paid") return "success";
  if (status === "failed" || status === "reversed" || status === "disputed") return "danger";
  if (status === "cancelled") return "neutral";
  if (status === "pending_review") return "warning";
  return "info";
}

export function isPayoutStatus(value: unknown): value is PayoutStatus {
  return typeof value === "string" && (PAYOUT_STATUSES as readonly string[]).includes(value);
}

/** Payouts that still hold their earnings (only one per person at a time). */
export const OPEN_PAYOUT_STATUSES: PayoutStatus[] = ["pending_review", "approved", "queued", "processing"];

/** Founder actions available on a payout, mirroring public.review_payout / record_manual_payout / close_payout. */
export function payoutActions(status: PayoutStatus, method: "manual" | "razorpayx") {
  return {
    review: status === "pending_review",
    recordManual: status === "approved" && method === "manual",
    sendProvider: status === "approved" && method === "manual",
    checkProvider: method === "razorpayx" && (status === "queued" || status === "processing"),
    cancel: status === "pending_review" || status === "approved",
    dispute: status === "paid" && method === "manual",
    resolveDispute: status === "disputed",
    reverse: (status === "paid" || status === "disputed") && method === "manual",
  };
}

export type DeveloperCompensation =
  | { mode: "off" }
  | { mode: "fixed"; amount: number }
  | { mode: "percent"; percent: number };

export function parseDeveloperCompensation(value: unknown): DeveloperCompensation {
  const v = (value ?? {}) as { mode?: unknown; amount?: unknown; percent?: unknown };
  if (v.mode === "fixed" && typeof v.amount === "number" && v.amount > 0) return { mode: "fixed", amount: v.amount };
  if (v.mode === "percent" && typeof v.percent === "number" && v.percent > 0) return { mode: "percent", percent: v.percent };
  return { mode: "off" };
}

/** Balance per person, as returned by public.get_payout_balances(). */
export interface PayoutBalance {
  beneficiary_id: string;
  full_name: string;
  role: string;
  ready: number;
  on_hold: number;
  in_payout: number;
  paid: number;
  /** Why this person cannot be paid now (no / unverified / recently changed UPI ID). null = payable. */
  hold_reason: string | null;
}

export function toBalance(row: Record<string, unknown>): PayoutBalance {
  return {
    beneficiary_id: String(row.beneficiary_id),
    full_name: String(row.full_name ?? ""),
    role: String(row.role ?? ""),
    ready: Number(row.ready) || 0,
    on_hold: Number(row.on_hold) || 0,
    in_payout: Number(row.in_payout) || 0,
    paid: Number(row.paid) || 0,
    hold_reason: typeof row.hold_reason === "string" && row.hold_reason ? row.hold_reason : null,
  };
}

/** Map a RazorpayX payout status to what public.apply_payout_event understands. */
export function normalizeProviderPayoutStatus(status: unknown): string | null {
  const known = ["queued", "pending", "processing", "processed", "reversed", "failed", "rejected", "cancelled"];
  return typeof status === "string" && known.includes(status) ? status : null;
}
