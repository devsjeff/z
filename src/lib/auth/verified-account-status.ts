import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

export const ACCOUNT_STATUS_COOKIE = "zep_verified_account_status";
export const ACCOUNT_STATUS_COOKIE_TTL_SECONDS = 5 * 60;
const STATUS_VALUES = ["active_account", "inactive_account", "pending_application", "declined_application", "none"] as const;
export type VerifiedAccountStatus = (typeof STATUS_VALUES)[number];

function signingKey(): string | null {
  const secret = process.env.SUPABASE_SECRET_KEY;
  return secret && secret.length >= 32 ? `zep-account-status-v1:${secret}` : null;
}

function signature(payload: string, key: string): string {
  return createHmac("sha256", key).update(payload).digest("base64url");
}

export function signVerifiedAccountStatus(
  status: VerifiedAccountStatus,
  nowSeconds = Math.floor(Date.now() / 1000),
  key = signingKey(),
): string | null {
  if (!key || !STATUS_VALUES.includes(status)) return null;
  const payload = `${status}.${nowSeconds + ACCOUNT_STATUS_COOKIE_TTL_SECONDS}`;
  return `${payload}.${signature(payload, key)}`;
}

export function verifyAccountStatusReceipt(
  receipt: string | undefined,
  nowSeconds = Math.floor(Date.now() / 1000),
  key = signingKey(),
): VerifiedAccountStatus | null {
  if (!receipt || !key) return null;
  const parts = receipt.split(".");
  if (parts.length !== 3) return null;
  const [status, expiryText, receivedSignature] = parts;
  const expiry = Number(expiryText);
  if (!STATUS_VALUES.includes(status as VerifiedAccountStatus) || !Number.isInteger(expiry) || expiry <= nowSeconds || expiry > nowSeconds + ACCOUNT_STATUS_COOKIE_TTL_SECONDS + 5) {
    return null;
  }
  const payload = `${status}.${expiry}`;
  const expectedSignature = signature(payload, key);
  const received = Buffer.from(receivedSignature);
  const expected = Buffer.from(expectedSignature);
  if (received.length !== expected.length || !timingSafeEqual(received, expected)) return null;
  return status as VerifiedAccountStatus;
}
