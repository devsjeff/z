import "server-only";
import { getServerEnv } from "@/lib/env";

const API_BASE = "https://api.razorpay.com/v1";

/**
 * RazorpayX payouts. Off unless PAYOUTS_MODE=razorpayx, Razorpay keys and the
 * RazorpayX account number are all configured. Nothing here ever reports a
 * payout as paid by itself: statuses come from RazorpayX (API response,
 * status check or verified webhook) and go through public.apply_payout_event.
 */
export function isRazorpayXEnabled(): boolean {
  const env = getServerEnv();
  return env.payoutsMode === "razorpayx" && Boolean(env.razorpayKeyId && env.razorpayKeySecret && env.razorpayxAccountNumber);
}

export class RazorpayXError extends Error {
  constructor(
    message: string,
    public readonly status: number,
  ) {
    super(message);
  }
}

export interface PayoutEntity {
  id: string;
  status: string;
  reference_id?: string | null;
  failure_reason?: string | null;
  status_details?: { description?: string | null } | null;
}

async function call<T>(method: "GET" | "POST", path: string, body?: unknown, headers: Record<string, string> = {}): Promise<T> {
  const { razorpayKeyId, razorpayKeySecret } = getServerEnv();
  if (!isRazorpayXEnabled()) throw new RazorpayXError("RazorpayX payouts are not enabled.", 0);
  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers: {
      Authorization: `Basic ${Buffer.from(`${razorpayKeyId}:${razorpayKeySecret}`).toString("base64")}`,
      "Content-Type": "application/json",
      ...headers,
    },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
    signal: AbortSignal.timeout(20_000),
  });
  const json = (await res.json().catch(() => ({}))) as { error?: { description?: string } } & T;
  if (!res.ok) {
    throw new RazorpayXError(`RazorpayX: ${json.error?.description?.slice(0, 200) ?? `HTTP ${res.status}`}`, res.status);
  }
  return json;
}

/**
 * Create the payout. The idempotency key is our payout reference, so a retry
 * after a timeout can never send the money twice.
 */
export function createPayout(input: { reference: string; amount: number; currency: string; fundAccountId: string }) {
  return call<PayoutEntity>(
    "POST",
    "/payouts",
    {
      account_number: getServerEnv().razorpayxAccountNumber,
      fund_account_id: input.fundAccountId,
      amount: input.amount,
      currency: input.currency,
      mode: "IMPS",
      purpose: "payout",
      queue_if_low_balance: true,
      reference_id: input.reference.slice(0, 40),
      narration: "ZEP payout",
    },
    { "X-Payout-Idempotency": input.reference },
  );
}

export function fetchPayout(id: string) {
  return call<PayoutEntity>("GET", `/payouts/${encodeURIComponent(id)}`);
}

export function payoutFailureText(p: PayoutEntity): string | null {
  return (p.status_details?.description ?? p.failure_reason ?? null)?.slice(0, 300) ?? null;
}
