import { createHmac, timingSafeEqual } from "node:crypto";

/** HMAC-SHA256 hex digest, as used by every Razorpay signature scheme. */
export function hmacSha256Hex(payload: string, secret: string): string {
  return createHmac("sha256", secret).update(payload, "utf8").digest("hex");
}

function safeEqualHex(expected: string, received: string): boolean {
  if (!/^[0-9a-f]+$/i.test(received)) return false;
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(received.toLowerCase(), "utf8");
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Webhook signature: HMAC of the exact raw request body with the webhook
 * secret. The body must be the unparsed text — re-serialised JSON will not match.
 */
export function verifyWebhookSignature(rawBody: string, signature: string | null | undefined, secret: string): boolean {
  if (!secret || !signature) return false;
  return safeEqualHex(hmacSha256Hex(rawBody, secret), signature.trim());
}

/** Standard Checkout: HMAC(order_id + "|" + payment_id, key_secret). */
export function verifyOrderPaymentSignature(
  params: { orderId: string; paymentId: string; signature: string },
  keySecret: string,
): boolean {
  if (!keySecret || !params.orderId || !params.paymentId || !params.signature) return false;
  return safeEqualHex(hmacSha256Hex(`${params.orderId}|${params.paymentId}`, keySecret), params.signature);
}

/**
 * Payment Link callback redirect:
 * HMAC(link_id|reference_id|status|payment_id, key_secret).
 * `linkId` and `referenceId` must come from our own database, not the URL.
 */
export function verifyPaymentLinkSignature(
  params: { linkId: string; referenceId: string; status: string; paymentId: string; signature: string },
  keySecret: string,
): boolean {
  const { linkId, referenceId, status, paymentId, signature } = params;
  if (!keySecret || !linkId || !referenceId || !status || !paymentId || !signature) return false;
  return safeEqualHex(hmacSha256Hex(`${linkId}|${referenceId}|${status}|${paymentId}`, keySecret), signature);
}
