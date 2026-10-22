export const PAYMENT_STATUSES = [
  "awaiting_approval",
  "rejected",
  "approved",
  "created",
  "authorized",
  "partially_paid",
  "paid",
  "failed",
  "expired",
  "cancelled",
  "refund_pending",
  "partially_refunded",
  "refunded",
  "disputed",
] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  awaiting_approval: "Awaiting founder approval",
  rejected: "Rejected",
  approved: "Approved — link not created",
  created: "Link sent — awaiting payment",
  authorized: "Authorized (not yet captured)",
  partially_paid: "Partially paid",
  paid: "Paid",
  failed: "Payment attempt failed",
  expired: "Link expired",
  cancelled: "Cancelled",
  refund_pending: "Refund pending",
  partially_refunded: "Partially refunded",
  refunded: "Refunded",
  disputed: "Disputed / under review",
};

export const CLIENT_PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  awaiting_approval: "Waiting for ZEP approval",
  rejected: "Request needs an update",
  approved: "Payment link being prepared",
  created: "Payment due",
  authorized: "Payment being confirmed",
  partially_paid: "Payment incomplete",
  paid: "Paid",
  failed: "Payment did not go through",
  expired: "Payment link expired",
  cancelled: "Payment request cancelled",
  refund_pending: "Refund in progress",
  partially_refunded: "Partly refunded",
  refunded: "Refunded",
  disputed: "Payment under review",
};

export type Tone = "neutral" | "info" | "success" | "warning" | "danger" | "muted";

export const PAYMENT_STATUS_TONE: Record<PaymentStatus, Tone> = {
  awaiting_approval: "warning",
  rejected: "muted",
  approved: "info",
  created: "info",
  authorized: "info",
  partially_paid: "warning",
  paid: "success",
  failed: "danger",
  expired: "muted",
  cancelled: "muted",
  refund_pending: "warning",
  partially_refunded: "warning",
  refunded: "muted",
  disputed: "danger",
};

export const PAYMENT_KINDS = ["advance", "milestone", "final", "other"] as const;
export type PaymentKind = (typeof PAYMENT_KINDS)[number];
export const PAYMENT_KIND_LABELS: Record<PaymentKind, string> = {
  advance: "Advance",
  milestone: "Milestone",
  final: "Final payment",
  other: "Other",
};

export const CLIENT_PAYMENT_KIND_LABELS: Record<PaymentKind, string> = {
  advance: "Booking payment",
  milestone: "Project payment",
  final: "Final balance",
  other: "Other payment",
};

/** How a project's booking (advance) payment is calculated — projects.booking_rule. */
export type BookingRule = 1 | 2;

/**
 * Booking (advance) amount for a written project total, in paise. Mirrors
 * private.project_booking_amount():
 *   rule 2 (all new agreements): exactly 30%, rounded half-up to the paisa;
 *   rule 1 (projects agreed earlier): 30% rounded to the nearest ₹1,000,
 *          ₹1,000 minimum — kept so active contracts never change.
 * Never more than the total. The database amount is the one that is charged.
 */
export function bookingAmount(total: number, rule: BookingRule = 2): number {
  if (!Number.isSafeInteger(total) || total <= 0) return 0;
  const thirtyPercent = Math.floor((total * 30 + 50) / 100);
  if (rule === 2) return Math.min(total, thirtyPercent);
  const nearestThousand = Math.floor((thirtyPercent + 50_000) / 100_000) * 100_000;
  return Math.min(total, Math.max(100_000, nearestThousand));
}

/** A project's rule; projects from before the rule existed use the legacy rule. */
export function bookingRuleOf(project: { booking_rule?: number | null } | null | undefined): BookingRule {
  return project?.booking_rule === 2 ? 2 : 1;
}

export const REFUND_STATUSES = ["requested", "approved", "rejected", "processing", "processed", "failed"] as const;
export type RefundStatus = (typeof REFUND_STATUSES)[number];
export const REFUND_STATUS_LABELS: Record<RefundStatus, string> = {
  requested: "Awaiting founder decision",
  approved: "Approved — not yet submitted",
  rejected: "Rejected",
  processing: "Submitted — awaiting provider confirmation",
  processed: "Refunded (confirmed)",
  failed: "Failed",
};

export const ISSUE_STATUSES = [
  "open",
  "investigating",
  "waiting_for_founder",
  "waiting_for_provider",
  "resolved",
  "closed",
] as const;
export type IssueStatus = (typeof ISSUE_STATUSES)[number];
export const ISSUE_STATUS_LABELS: Record<IssueStatus, string> = {
  open: "Open",
  investigating: "Investigating",
  waiting_for_founder: "Waiting for founder",
  waiting_for_provider: "Waiting for provider",
  resolved: "Resolved",
  closed: "Closed",
};

/** Statuses from which a refund can be requested. */
export const REFUNDABLE_STATUSES: PaymentStatus[] = ["paid", "partially_refunded"];

export function refundableAmount(p: { amount_paid: number; amount_refunded: number }): number {
  return Math.max(0, p.amount_paid - p.amount_refunded);
}
