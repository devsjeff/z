import type { ProjectStatus } from "./project-status";
import type { Role } from "./roles";
import type { Tone } from "./payments";

/**
 * Plain-language view of where a project is, used by every dashboard:
 * six journey stages, a payment stage, and who has to act next.
 * Display only — the database enforces every rule.
 */

export const JOURNEY_STAGES = [
  { key: "request", label: "Request", hint: "Being written or checked", statuses: ["draft", "submitted", "manager_review"] },
  { key: "setup", label: "Booking & setup", hint: "Booking payment, then a developer", statuses: ["awaiting_assignment", "assigned"] },
  { key: "building", label: "Building", hint: "Developer at work", statuses: ["in_progress", "revision_requested"] },
  { key: "preview", label: "Preview check", hint: "Review, then final payment", statuses: ["internal_review", "ready_for_delivery"] },
  { key: "handover", label: "Handed over", hint: "Live site with the client", statuses: ["delivered"] },
  { key: "done", label: "Done", hint: "Closed", statuses: ["completed"] },
] as const satisfies readonly { key: string; label: string; hint: string; statuses: readonly ProjectStatus[] }[];

export type JourneyStageKey = (typeof JOURNEY_STAGES)[number]["key"];

export function journeyStageOf(status: ProjectStatus): JourneyStageKey | null {
  return JOURNEY_STAGES.find((s) => (s.statuses as readonly ProjectStatus[]).includes(status))?.key ?? null;
}

export function journeyStatuses(key: string): readonly ProjectStatus[] | null {
  return JOURNEY_STAGES.find((s) => s.key === key)?.statuses ?? null;
}

/** Mirrors private.project_payment_stage (migration 20261125000100). */
export const PAYMENT_STAGES = [
  "under_review",
  "awaiting_approval",
  "link_pending",
  "link_sent",
  "fully_paid",
  "paid",
  "booking_paid",
  "part_paid",
  "not_requested",
  "no_total",
] as const;
export type PaymentStage = (typeof PAYMENT_STAGES)[number];

export const PAYMENT_STAGE_LABELS: Record<PaymentStage, string> = {
  under_review: "Refund or dispute open",
  awaiting_approval: "Waiting for founder approval",
  link_pending: "Payment link not ready",
  link_sent: "Link sent — not paid yet",
  fully_paid: "Fully paid",
  paid: "Paid",
  booking_paid: "Booking paid · balance later",
  part_paid: "Partly paid",
  not_requested: "No payment requested yet",
  no_total: "Price not agreed yet",
};

export const PAYMENT_STAGE_TONES: Record<PaymentStage, Tone> = {
  under_review: "danger",
  awaiting_approval: "warning",
  link_pending: "danger",
  link_sent: "warning",
  fully_paid: "success",
  paid: "success",
  booking_paid: "info",
  part_paid: "info",
  not_requested: "muted",
  no_total: "muted",
};

export function isPaymentStage(value: unknown): value is PaymentStage {
  return typeof value === "string" && (PAYMENT_STAGES as readonly string[]).includes(value);
}

/** Booking has been confirmed by the provider (work may start). */
function bookingConfirmed(stage: PaymentStage | null): boolean {
  return stage === "booking_paid" || stage === "fully_paid" || stage === "paid";
}

export type FlowOwner = "sales" | "manager" | "developer" | "founder" | "customer";

export const FLOW_OWNER_LABELS: Record<FlowOwner, string> = {
  sales: "Sales",
  manager: "Manager",
  developer: "Developer",
  founder: "Founder",
  customer: "Customer",
};

export interface NextStep {
  /** Stable id, used to group projects into dashboard to-dos. */
  key: string;
  owner: FlowOwner | null;
  text: string;
}

/**
 * Who has to act next and what they do, in one short sentence.
 * `payment` is null when unknown (then payment-dependent steps are generic).
 */
export function nextStep(status: ProjectStatus, payment: PaymentStage | null): NextStep {
  const paymentStep = (purpose: "booking" | "final"): NextStep | null => {
    if (payment === "awaiting_approval") return { key: `approve_${purpose}`, owner: "founder", text: `Approve the ${purpose} payment request` };
    if (payment === "link_sent") return { key: `pay_${purpose}`, owner: "customer", text: `Pay the ${purpose} payment link` };
    if (payment === "under_review") return { key: "resolve_dispute", owner: "founder", text: "Resolve the refund or dispute" };
    return null;
  };
  if (payment === "link_pending") {
    return { key: "fix_payment_link", owner: "founder", text: "Check the payment link issue before asking the client to pay" };
  }
  switch (status) {
    case "draft":
      return { key: "finish_request", owner: "sales", text: "Finish the request and submit it" };
    case "submitted":
    case "manager_review":
      return { key: "check_requirements", owner: "manager", text: "Check the requirements" };
    case "awaiting_assignment":
    case "assigned": {
      if (payment && !bookingConfirmed(payment)) {
        const step = paymentStep("booking");
        if (step) return step;
        if (payment === "no_total") return { key: "confirm_price", owner: "manager", text: "Confirm the agreed price" };
        return { key: "request_booking", owner: "manager", text: "Request the booking payment" };
      }
      return status === "assigned"
        ? { key: "start_building", owner: "developer", text: "Start building" }
        : { key: "assign_developer", owner: "manager", text: "Assign a developer" };
    }
    case "in_progress":
      return { key: "build", owner: "developer", text: "Build and share a preview" };
    case "revision_requested":
      return { key: "make_changes", owner: "developer", text: "Make the requested changes" };
    case "internal_review":
      return { key: "review_preview", owner: "manager", text: "Review the preview" };
    case "ready_for_delivery": {
      if (payment === "fully_paid" || payment === "paid") return { key: "hand_over", owner: "manager", text: "Hand over the live website" };
      return paymentStep("final") ?? { key: "request_final", owner: "manager", text: "Request the final payment" };
    }
    case "delivered":
      return { key: "mark_complete", owner: "manager", text: "Mark the project complete" };
    case "on_hold":
      return { key: "resume", owner: "manager", text: "Resume when ready" };
    case "completed":
      return { key: "none", owner: null, text: "Nothing — project complete" };
    case "cancelled":
      return { key: "none", owner: null, text: "Nothing — cancelled" };
  }
}

/** True when the viewer is the one who should act ("Your turn"). */
export function isMyTurn(step: NextStep, role: Role): boolean {
  if (!step.owner) return false;
  if (step.owner === role) return true;
  // The founder can do every manager step.
  return role === "founder" && step.owner === "manager";
}

/** The customer's view of the same journey (portal). */
export const CLIENT_STEPS = [
  { label: "Request", statuses: ["draft", "submitted", "manager_review"] },
  { label: "Booking payment", statuses: ["awaiting_assignment"] },
  { label: "Building", statuses: ["assigned", "in_progress", "internal_review", "revision_requested"] },
  { label: "Preview & final payment", statuses: ["ready_for_delivery"] },
  { label: "Website live", statuses: ["delivered", "completed"] },
] as const satisfies readonly { label: string; statuses: readonly ProjectStatus[] }[];

/** Index into CLIENT_STEPS, or null for on hold / cancelled. */
export function clientStepIndex(status: ProjectStatus): number | null {
  const i = CLIENT_STEPS.findIndex((s) => (s.statuses as readonly ProjectStatus[]).includes(status));
  return i === -1 ? null : i;
}
