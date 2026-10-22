/**
 * Minimal view of a RazorpayX payout webhook: our reference, the provider id,
 * the status and a short failure text. Bank / UPI details are ignored.
 */
export interface PayoutWebhook {
  id: string;
  reference: string;
  status: string;
  failure: string | null;
}

export function isPayoutEvent(eventType: string): boolean {
  return /^payout\.[a-z_]+$/.test(eventType);
}

export function parsePayoutWebhook(rawBody: string): PayoutWebhook | null {
  let body: unknown;
  try {
    body = JSON.parse(rawBody);
  } catch {
    return null;
  }
  const entity = (body as { payload?: { payout?: { entity?: Record<string, unknown> } } })?.payload?.payout?.entity;
  if (!entity) return null;
  const id = typeof entity.id === "string" && /^pout_[A-Za-z0-9]{6,40}$/.test(entity.id) ? entity.id : null;
  const reference = typeof entity.reference_id === "string" && /^PO-[A-Z0-9-]{3,36}$/.test(entity.reference_id) ? entity.reference_id : null;
  const status = typeof entity.status === "string" && entity.status.length <= 30 ? entity.status : null;
  if (!id || !reference || !status) return null;
  const details = entity.status_details as { description?: unknown } | undefined;
  const failureRaw = typeof details?.description === "string" ? details.description : typeof entity.failure_reason === "string" ? entity.failure_reason : null;
  return { id, reference, status, failure: failureRaw ? failureRaw.slice(0, 300) : null };
}
