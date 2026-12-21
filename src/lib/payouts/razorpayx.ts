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
  return (
    env.payoutsMode === "razorpayx" &&
    env.razorpayEnvironment === "live" &&
    Boolean(env.razorpayKeyId && env.razorpayKeySecret && env.razorpayxAccountNumber)
  );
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
  amount: number;
  currency: string;
  fund_account_id: string;
  utr?: string | null;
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

/** Do not choose between ambiguous matches. */
export async function findPayoutByReference(reference: string): Promise<PayoutEntity | null> {
  const account = encodeURIComponent(getServerEnv().razorpayxAccountNumber);
  const list = await call<{ items?: PayoutEntity[] }>(
    "GET",
    `/payouts?account_number=${account}&reference_id=${encodeURIComponent(reference)}`,
  );
  const matches = list.items?.filter((p) => p.reference_id === reference);
  return matches?.length === 1 ? matches[0] : null;
}

type ValidationResults = { account_status?: string | null; registered_name?: string | null };

export interface ValidationEntity {
  id: string;
  status: string;
  validation_results?: ValidationResults | null;
  results?: ValidationResults | null;
  fund_account?: {
    id?: string;
    active?: boolean;
    account_type?: string;
    vpa?: { address?: string };
    contact?: { id?: string };
  };
}

/** Use the VPA validation contract. One request registers the contact and fund account. */
export async function validateUpiDestination(input: { profileId: string; version: string; name: string; upi: string }) {
  return call<ValidationEntity>("POST", "/fund_accounts/validations", {
    source_account_number: getServerEnv().razorpayxAccountNumber,
    validation_type: "pennydrop",
    reference_id: input.version,
    fund_account: {
      account_type: "vpa",
      vpa: { address: input.upi },
      contact: { name: input.name.slice(0, 50), type: "employee", reference_id: input.profileId },
    },
  });
}

export function fetchValidation(id: string) {
  return call<ValidationEntity>("GET", `/fund_accounts/validations/${encodeURIComponent(id)}`);
}

/** An API failure is not proof that a VPA is invalid. Do not guess an account status. */
export function readValidation(
  v: ValidationEntity,
  expected: { upi_id: string; validation_id: string | null; razorpayx_fund_account_id: string | null },
) {
  const fund = v.fund_account;
  const result = v.validation_results ?? v.results;
  if (
    !/^fav_[A-Za-z0-9]{6,40}$/.test(v.id) ||
    (expected.validation_id && v.id !== expected.validation_id) ||
    (expected.razorpayx_fund_account_id && fund?.id !== expected.razorpayx_fund_account_id) ||
    (fund?.vpa?.address && fund.vpa.address.trim().toLowerCase() !== expected.upi_id)
  ) {
    throw new RazorpayXError("The validation does not match the saved destination. Refresh and check the account.", 0);
  }
  const invalid = ["invalid", "inactive", "closed"].includes(result?.account_status ?? "");
  const active = v.status === "completed" && result?.account_status === "active";
  if (!invalid && (v.status === "failed" || (v.status === "completed" && !active))) {
    throw new RazorpayXError("The verification could not be completed. Check the result in RazorpayX.", 0);
  }
  if (
    active &&
    (!fund?.id ||
      !/^fa_[A-Za-z0-9]{6,40}$/.test(fund.id) ||
      fund.active === false ||
      fund.account_type !== "vpa" ||
      !fund.vpa?.address ||
      !result?.registered_name?.trim())
  ) {
    throw new RazorpayXError("No confirmed UPI destination and holder name. Check the result in RazorpayX.", 0);
  }
  return {
    id: v.id,
    contactId: fund?.contact?.id ?? null,
    fundAccountId: fund?.id ?? null,
    status: active ? "active" : invalid ? "invalid" : null,
    name: active ? result?.registered_name?.trim() : null,
  };
}
