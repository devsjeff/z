/**
 * Signed referral cookie: `CODE.issuedAt.signature` (HMAC-SHA256).
 *
 * The browser cannot forge or edit it, so a visitor (or an agent) cannot
 * credit an enquiry to someone else by editing a cookie. The database still
 * re-checks that the code belongs to an active agent when the enquiry is saved.
 *
 * Policy: FIRST VALID REFERRAL WINS for 30 days. A later, different agent link
 * does not replace it; it is remembered as a conflict and flagged for review.
 *
 * Uses Web Crypto so the same code runs in the proxy and on the server.
 * Secret: REFERRAL_SIGNING_SECRET, or (if unset) a key derived from
 * SUPABASE_SECRET_KEY. Without either, referrals are not recorded (secure default).
 */
export const REFERRAL_COOKIE = "zep_ref";
export const REFERRAL_CONFLICT_COOKIE = "zep_ref_conflict";
export const REFERRAL_MAX_AGE_SECONDS = 60 * 60 * 24 * 30;
const CODE = /^[A-Z0-9]{8}$/;

function secret(): string | null {
  const own = process.env.REFERRAL_SIGNING_SECRET;
  if (own && own.length >= 32) return own;
  const derived = process.env.SUPABASE_SECRET_KEY;
  return derived ? `zep-referral-v1:${derived}` : null;
}

function b64url(bytes: ArrayBuffer): string {
  let s = "";
  for (const b of new Uint8Array(bytes)) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function hmac(message: string, key: string): Promise<string> {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64url(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(message)));
}

/** Constant-time string comparison. */
function same(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function signReferral(code: string, nowSeconds = Math.floor(Date.now() / 1000), key = secret()): Promise<string | null> {
  if (!key || !CODE.test(code)) return null;
  return `${code}.${nowSeconds}.${await hmac(`${code}.${nowSeconds}`, key)}`;
}

/** The referral code if the token is genuine and less than 30 days old, else null. */
export async function verifyReferral(token: string | null | undefined, nowSeconds = Math.floor(Date.now() / 1000), key = secret()): Promise<string | null> {
  if (!key || !token) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [code, issued, sig] = parts;
  const issuedAt = Number(issued);
  if (!CODE.test(code) || !Number.isInteger(issuedAt)) return null;
  if (issuedAt > nowSeconds + 60 || nowSeconds - issuedAt > REFERRAL_MAX_AGE_SECONDS) return null;
  return same(sig, await hmac(`${code}.${issuedAt}`, key)) ? code : null;
}

/**
 * Decide what to store when a visitor opens `?ref=NEWCODE`.
 * - no valid existing referral → remember NEWCODE
 * - same code → nothing to do
 * - a different valid code exists → keep it (first wins) and report a conflict
 */
export function referralDecision(existing: string | null, incoming: string): "set" | "keep" | "conflict" {
  if (!existing) return "set";
  return existing === incoming ? "keep" : "conflict";
}
