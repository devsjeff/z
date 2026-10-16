import "server-only";
import { getServerEnv } from "@/lib/env";

const API_BASE = "https://api.razorpay.com/v1";

export class RazorpayError extends Error {
  constructor(
    message: string,
    public readonly status: number,
  ) {
    super(message);
  }
}

export function isRazorpayConfigured(): boolean {
  const env = getServerEnv();
  return env.paymentsMode === "razorpay" && Boolean(env.razorpayKeyId && env.razorpayKeySecret);
}

async function call<T>(method: "GET" | "POST", path: string, body?: unknown): Promise<T> {
  const { razorpayKeyId, razorpayKeySecret } = getServerEnv();
  if (!razorpayKeyId || !razorpayKeySecret) throw new RazorpayError("Razorpay keys are not configured.", 0);
  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers: {
      Authorization: `Basic ${Buffer.from(`${razorpayKeyId}:${razorpayKeySecret}`).toString("base64")}`,
      "Content-Type": "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });
  const json = (await res.json().catch(() => ({}))) as { error?: { description?: string; code?: string } } & T;
  if (!res.ok) {
    // Provider error descriptions do not contain secrets; keep them short.
    const description = json.error?.description?.slice(0, 200) ?? `HTTP ${res.status}`;
    throw new RazorpayError(`Razorpay: ${description}`, res.status);
  }
  return json;
}

export interface PaymentLinkInput {
  amount: number;
  currency: string;
  description: string;
  referenceId: string;
  customer: { name?: string; contact?: string; email?: string };
  notify: { sms: boolean; email: boolean };
  callbackUrl: string;
  expireBy?: number;
  notes: Record<string, string>;
}

export interface PaymentLinkEntity {
  id: string;
  short_url: string;
  status: "created" | "partially_paid" | "expired" | "cancelled" | "paid";
  amount: number;
  amount_paid: number;
  currency: string;
  reference_id: string;
  expire_by?: number;
  order_id?: string;
  payments?: { payment_id: string; amount: number; status: string }[] | null;
}

export function createPaymentLink(input: PaymentLinkInput) {
  const customer: Record<string, string> = {};
  if (input.customer.name) customer.name = input.customer.name.slice(0, 100);
  const contact = input.customer.contact?.replace(/[^\d+]/g, "");
  if (contact && /^\+?\d{8,15}$/.test(contact)) customer.contact = contact;
  if (input.customer.email) customer.email = input.customer.email;
  return call<PaymentLinkEntity>("POST", "/payment_links", {
    amount: input.amount,
    currency: input.currency,
    accept_partial: false,
    description: input.description.slice(0, 2048),
    reference_id: input.referenceId.slice(0, 40),
    customer,
    notify: input.notify,
    reminder_enable: input.notify.sms || input.notify.email,
    notes: input.notes,
    callback_url: input.callbackUrl,
    callback_method: "get",
    ...(input.expireBy ? { expire_by: input.expireBy } : {}),
  });
}

export function fetchPaymentLink(id: string) {
  return call<PaymentLinkEntity>("GET", `/payment_links/${encodeURIComponent(id)}`);
}

export interface RefundEntity {
  id: string;
  amount: number;
  status: "pending" | "processed" | "failed";
  payment_id: string;
}

export function createRefund(paymentId: string, params: { amount: number; receipt: string; notes: Record<string, string> }) {
  return call<RefundEntity>("POST", `/payments/${encodeURIComponent(paymentId)}/refund`, {
    amount: params.amount,
    speed: "normal",
    receipt: params.receipt.slice(0, 40),
    notes: params.notes,
  });
}
