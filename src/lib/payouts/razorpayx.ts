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
      // Fund accounts are UPI (VPA) destinations, so the transfer mode is UPI.
      mode: "UPI",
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

/** Find a payout by our reference (used before ever re-sending an ambiguous request). */
export async function findPayoutByReference(reference: string): Promise<PayoutEntity | null> {
  const account = encodeURIComponent(getServerEnv().razorpayxAccountNumber);
  const list = await call<{ items?: PayoutEntity[] }>("GET", `/payouts?account_number=${account}&reference_id=${encodeURIComponent(reference)}`);
  return list.items?.find((p) => p.reference_id === reference) ?? null;
}

export interface ValidationEntity {
  id: string;
  status: string;
  results?: { account_status?: string | null; registered_name?: string | null } | null;
}

/**
 * Register a UPI ID with RazorpayX and ask RazorpayX to validate it. The
 * result (active / invalid and the registered name) goes to the founder, who
 * still approves the destination. Validation may cost a small fee per check.
 */
export async function validateUpiDestination(input: { profileId: string; name: string; upi: string }) {
  const contact = await call<{ id: string }>("POST", "/contacts", {
    name: input.name.slice(0, 50),
    type: "employee",
    reference_id: input.profileId.slice(0, 40),
  });
  const fundAccount = await call<{ id: string }>("POST", "/fund_accounts", {
    contact_id: contact.id,
    account_type: "vpa",
    vpa: { address: input.upi },
  });
  const validation = await call<ValidationEntity>("POST", "/fund_accounts/validations", {
    account_number: getServerEnv().razorpayxAccountNumber,
    fund_account: { id: fundAccount.id },
    notes: { purpose: "ZEP payout destination check" },
  });
  return { contactId: contact.id, fundAccountId: fundAccount.id, validation };
}

export function fetchValidation(id: string) {
  return call<ValidationEntity>("GET", `/fund_accounts/validations/${encodeURIComponent(id)}`);
}

/** RazorpayX validation → what public.record_upi_validation understands (null = still pending). */
export function validationAccountStatus(v: ValidationEntity): "active" | "invalid" | null {
  if (v.status !== "completed") return null;
  return v.results?.account_status === "active" ? "active" : "invalid";
}

export function payoutFailureText(p: PayoutEntity): string | null {
  return (p.status_details?.description ?? p.failure_reason ?? null)?.slice(0, 300) ?? null;
}
