import { NextResponse, type NextRequest } from "next/server";
import { getServerEnv } from "@/lib/env";
import { verifyWebhookSignature } from "@/lib/payments/signature";
import { isHandledEvent, normalizeRazorpayEvent, WebhookParseError } from "@/lib/payments/webhook";
import { applyVerifiedEvent } from "@/lib/payments/service";
import { applyVerifiedPayoutEvent, isPayoutEvent } from "@/lib/payouts/webhook";

/**
 * Razorpay webhook endpoint.
 * 1. Reads the RAW body (signature is computed over the exact bytes).
 * 2. Verifies X-Razorpay-Signature with RAZORPAY_WEBHOOK_SECRET (constant-time).
 * 3. Applies the event idempotently, keyed by X-Razorpay-Event-Id.
 * Returns 2xx only after the event is safely recorded, so Razorpay retries on failure.
 */
export async function POST(request: NextRequest) {
  const { razorpayWebhookSecret } = getServerEnv();
  if (!razorpayWebhookSecret) {
    console.error("[webhook] RAZORPAY_WEBHOOK_SECRET is not configured");
    return NextResponse.json({ error: "Webhook not configured" }, { status: 503 });
  }

  const rawBody = await request.text();
  if (rawBody.length > 1_000_000) return NextResponse.json({ error: "Payload too large" }, { status: 413 });

  const signature = request.headers.get("x-razorpay-signature");
  if (!verifyWebhookSignature(rawBody, signature, razorpayWebhookSecret)) {
    console.warn("[webhook] rejected request with invalid signature");
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }

  let event;
  try {
    event = normalizeRazorpayEvent(rawBody, request.headers.get("x-razorpay-event-id"));
  } catch (error) {
    if (error instanceof WebhookParseError) return NextResponse.json({ error: "Malformed payload" }, { status: 400 });
    throw error;
  }

  if (isPayoutEvent(event.eventType)) {
    // RazorpayX payout status (staff payouts). Same signature check as above.
    try {
      return NextResponse.json({ status: await applyVerifiedPayoutEvent(rawBody) });
    } catch (error) {
      console.error("[webhook] payout processing failed", { eventType: event.eventType, message: (error as Error).message });
      return NextResponse.json({ error: "Processing failed" }, { status: 500 });
    }
  }

  if (!isHandledEvent(event.eventType)) {
    // Acknowledge so Razorpay stops retrying, but record nothing for events we do not use.
    return NextResponse.json({ status: "ignored" });
  }

  try {
    const result = await applyVerifiedEvent(event);
    return NextResponse.json({ status: result.result });
  } catch (error) {
    console.error("[webhook] processing failed", { eventType: event.eventType, message: (error as Error).message });
    return NextResponse.json({ error: "Processing failed" }, { status: 500 });
  }
}
