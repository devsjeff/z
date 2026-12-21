/** Only keep transfer identifiers and reconciliation data. Never persist raw provider payloads. */
export interface PayoutEvidence {
  id: string;
  reference: string;
  status: string;
  amount: number | null;
  currency: string | null;
  fundAccountId: string | null;
  utr: string | null;
  failure: string | null;
}

export function isPayoutEvent(eventType: string): boolean {
  return /^payout\.[a-z_]+$/.test(eventType);
}

export function payoutEvidence(value: unknown): PayoutEvidence | null {
  const entity = value as Record<string, unknown> | null;
  if (
    !entity ||
    typeof entity.id !== "string" ||
    !/^pout_[A-Za-z0-9]{6,40}$/.test(entity.id) ||
    typeof entity.reference_id !== "string" ||
    !/^PO-[A-Z0-9-]{3,36}$/.test(entity.reference_id) ||
    typeof entity.status !== "string" ||
    !/^[a-z_]{1,30}$/.test(entity.status)
  )
    return null;
  const details = entity.status_details as { description?: unknown } | undefined;
  const failure = details?.description ?? entity.failure_reason;
  return {
    id: entity.id,
    reference: entity.reference_id,
    status: entity.status,
    amount: typeof entity.amount === "number" && Number.isSafeInteger(entity.amount) && entity.amount > 0 ? entity.amount : null,
    currency: entity.currency === "INR" ? entity.currency : null,
    fundAccountId:
      typeof entity.fund_account_id === "string" && /^fa_[a-zA-Z0-9]{6,40}$/.test(entity.fund_account_id)
        ? entity.fund_account_id
        : null,
    utr: typeof entity.utr === "string" && /^[a-zA-Z0-9/_-]{4,100}$/.test(entity.utr) ? entity.utr : null,
    failure: typeof failure === "string" ? failure.slice(0, 300).replace(/[\w.-]+@[\w.-]+/g, "[redacted]") : null,
  };
}

export function parsePayoutWebhook(rawBody: string): PayoutEvidence | null {
  try {
    const body = JSON.parse(rawBody);
    const payout = payoutEvidence(body?.payload?.payout?.entity);
    return payout && body.event === "payout." + payout.status ? payout : null;
  } catch {
    return null;
  }
}
