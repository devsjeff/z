import { createHash } from "node:crypto";

/**
 * Normalised, minimal view of a Razorpay webhook. Only identifiers, amounts
 * and statuses are kept — card details, VPAs, phone numbers and e-mails in the
 * raw payload are deliberately dropped and never stored.
 */
export interface NormalizedPaymentEvent {
  eventId: string;
  eventType: string;
  linkId: string | null;
  orderId: string | null;
  providerPaymentId: string | null;
  amount: number | null;
  currency: string | null;
  refundId: string | null;
  refundAmount: number | null;
  /** Our own payment reference (PAY-…) when the provider echoes it back. */
  reference?: string | null;
  occurredAt: string;
  summary: Record<string, string | number | boolean | null>;
}

export const HANDLED_EVENTS = [
  "payment_link.paid",
  "payment_link.partially_paid",
  "payment_link.expired",
  "payment_link.cancelled",
  "payment.authorized",
  "payment.captured",
  "payment.failed",
  "order.paid",
  "refund.created",
  "refund.processed",
  "refund.failed",
  "payment.dispute.created",
  "payment.dispute.won",
  "payment.dispute.lost",
  "payment.dispute.closed",
  "payment.dispute.under_review",
  "payment.dispute.action_required",
] as const;

type Entity = Record<string, unknown> | undefined;

function entity(payload: Record<string, unknown> | undefined, key: string): Entity {
  const wrapper = payload?.[key] as { entity?: Record<string, unknown> } | undefined;
  return wrapper?.entity;
}

function str(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 && value.length <= 200 ? value : null;
}

function int(value: unknown): number | null {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : null;
}

export class WebhookParseError extends Error {}

/** Derive a stable id when the X-Razorpay-Event-Id header is missing. */
export function fallbackEventId(rawBody: string): string {
  return `body_sha256:${createHash("sha256").update(rawBody, "utf8").digest("hex")}`;
}

export function normalizeRazorpayEvent(rawBody: string, headerEventId: string | null): NormalizedPaymentEvent {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawBody);
  } catch {
    throw new WebhookParseError("Body is not valid JSON");
  }
  if (!parsed || typeof parsed !== "object") throw new WebhookParseError("Body is not an object");
  const body = parsed as { event?: unknown; payload?: Record<string, unknown>; created_at?: unknown };
  const eventType = str(body.event);
  if (!eventType) throw new WebhookParseError("Missing event type");

  const payment = entity(body.payload, "payment");
  const link = entity(body.payload, "payment_link");
  const order = entity(body.payload, "order");
  const refund = entity(body.payload, "refund");
  const dispute = entity(body.payload, "dispute");

  let amount: number | null = null;
  let currency: string | null = null;
  if (eventType.startsWith("payment_link.")) {
    amount = int(link?.amount_paid);
    currency = str(link?.currency);
  } else if (eventType.startsWith("refund.")) {
    amount = int(refund?.amount);
    currency = str(refund?.currency);
  } else if (eventType.startsWith("payment.dispute.")) {
    amount = int(dispute?.amount);
    currency = str(dispute?.currency);
  } else if (eventType === "order.paid") {
    amount = int(order?.amount_paid);
    currency = str(order?.currency);
  } else {
    amount = int(payment?.amount);
    currency = str(payment?.currency);
  }

  const notes = (payment?.notes ?? order?.notes ?? link?.notes) as Record<string, unknown> | undefined;
  const reference = str(link?.reference_id) ?? str(notes?.payment_ref);
  const providerPaymentId = str(payment?.id) ?? str(refund?.payment_id) ?? str(dispute?.payment_id);
  const createdAt = int(body.created_at);
  const errorDescription = str(payment?.error_description);

  return {
    eventId: str(headerEventId) ?? fallbackEventId(rawBody),
    eventType,
    linkId: str(link?.id),
    orderId: str(order?.id) ?? str(payment?.order_id) ?? str(link?.order_id),
    providerPaymentId,
    amount,
    currency: currency?.toUpperCase() ?? null,
    refundId: str(refund?.id),
    refundAmount: eventType.startsWith("refund.") ? int(refund?.amount) : null,
    reference: reference && /^PAY-[A-Z0-9]{8}$/.test(reference) ? reference : null,
    occurredAt: new Date(createdAt ? createdAt * 1000 : Date.now()).toISOString(),
    summary: {
      event: eventType,
      payment_status: str(payment?.status),
      link_status: str(link?.status),
      refund_status: str(refund?.status),
      dispute_status: str(dispute?.status),
      method: str(payment?.method),
      error_code: str(payment?.error_code),
      error_description: errorDescription ? errorDescription.slice(0, 200) : null,
      amount,
      currency: currency?.toUpperCase() ?? null,
    },
  };
}

export function isHandledEvent(eventType: string): boolean {
  return (HANDLED_EVENTS as readonly string[]).includes(eventType);
}
