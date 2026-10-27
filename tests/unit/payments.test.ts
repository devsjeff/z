import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  hmacSha256Hex,
  verifyOrderPaymentSignature,
  verifyPaymentLinkSignature,
  verifyWebhookSignature,
} from "@/lib/payments/signature";
import { isHandledEvent, normalizeRazorpayEvent, WebhookParseError } from "@/lib/payments/webhook";
import { isAuthorizedCron } from "@/lib/maintenance/cron-auth";
import { findOrphans } from "@/lib/maintenance/cleanup";
import { refundableAmount } from "@/lib/domain/payments";

const SECRET = "test_webhook_secret_value";

describe("Razorpay webhook signature", () => {
  const body = JSON.stringify({ event: "payment_link.paid", payload: {} });
  const good = createHmac("sha256", SECRET).update(body).digest("hex");

  it("accepts the exact raw body with the right secret", () => {
    expect(verifyWebhookSignature(body, good, SECRET)).toBe(true);
    expect(verifyWebhookSignature(body, good.toUpperCase(), SECRET)).toBe(true);
  });

  it("rejects tampered bodies, wrong secrets, missing or malformed signatures", () => {
    expect(verifyWebhookSignature(body.replace("paid", "PAID"), good, SECRET)).toBe(false);
    expect(verifyWebhookSignature(JSON.stringify(JSON.parse(body), null, 2), good, SECRET)).toBe(false); // re-serialised
    expect(verifyWebhookSignature(body, good, "other_secret")).toBe(false);
    expect(verifyWebhookSignature(body, null, SECRET)).toBe(false);
    expect(verifyWebhookSignature(body, "zz-not-hex", SECRET)).toBe(false);
    expect(verifyWebhookSignature(body, good.slice(0, 10), SECRET)).toBe(false);
    expect(verifyWebhookSignature(body, good, "")).toBe(false);
  });
});

describe("payment signatures", () => {
  it("verifies Standard Checkout order_id|payment_id signatures", () => {
    const sig = hmacSha256Hex("order_1|pay_1", "key_secret");
    expect(verifyOrderPaymentSignature({ orderId: "order_1", paymentId: "pay_1", signature: sig }, "key_secret")).toBe(true);
    expect(verifyOrderPaymentSignature({ orderId: "order_2", paymentId: "pay_1", signature: sig }, "key_secret")).toBe(false);
  });

  it("verifies payment-link callback signatures against stored ids", () => {
    const sig = hmacSha256Hex("plink_1|PAY-ABCDEF12|paid|pay_9", "key_secret");
    const params = { linkId: "plink_1", referenceId: "PAY-ABCDEF12", status: "paid", paymentId: "pay_9", signature: sig };
    expect(verifyPaymentLinkSignature(params, "key_secret")).toBe(true);
    expect(verifyPaymentLinkSignature({ ...params, status: "created" }, "key_secret")).toBe(false);
    expect(verifyPaymentLinkSignature({ ...params, referenceId: "PAY-OTHER000" }, "key_secret")).toBe(false);
    expect(verifyPaymentLinkSignature(params, "")).toBe(false);
  });
});

describe("webhook normalisation", () => {
  const linkPaid = {
    event: "payment_link.paid",
    created_at: 1760000000,
    payload: {
      payment_link: { entity: { id: "plink_ABC", amount_paid: 500000, currency: "INR", status: "paid", reference_id: "PAY-1A2B3C4D", order_id: "order_X" } },
      payment: {
        entity: {
          id: "pay_123",
          amount: 500000,
          currency: "INR",
          status: "captured",
          method: "card",
          card: { last4: "1111", number: "4111111111111111" },
          vpa: "someone@upi",
          contact: "+919999999999",
          email: "customer@example.com",
        },
      },
    },
  };

  it("extracts identifiers and amounts", () => {
    const e = normalizeRazorpayEvent(JSON.stringify(linkPaid), "evt_1");
    expect(e).toMatchObject({
      eventId: "evt_1",
      eventType: "payment_link.paid",
      linkId: "plink_ABC",
      orderId: "order_X",
      providerPaymentId: "pay_123",
      amount: 500000,
      currency: "INR",
      reference: "PAY-1A2B3C4D",
    });
    expect(e.occurredAt).toBe(new Date(1760000000 * 1000).toISOString());
  });

  it("never keeps card numbers, VPAs, phone numbers or emails", () => {
    const e = normalizeRazorpayEvent(JSON.stringify(linkPaid), "evt_1");
    const stored = JSON.stringify(e);
    for (const secret of ["4111111111111111", "1111", "someone@upi", "+919999999999", "customer@example.com"]) {
      expect(stored).not.toContain(secret);
    }
  });

  it("derives a stable id from the body when the event-id header is missing", () => {
    const a = normalizeRazorpayEvent(JSON.stringify(linkPaid), null);
    const b = normalizeRazorpayEvent(JSON.stringify(linkPaid), null);
    expect(a.eventId).toBe(b.eventId);
    expect(a.eventId).toMatch(/^body_sha256:/);
  });

  it("reads refund events", () => {
    const e = normalizeRazorpayEvent(
      JSON.stringify({ event: "refund.processed", payload: { refund: { entity: { id: "rfnd_1", amount: 1000, currency: "INR", payment_id: "pay_123" } } } }),
      "evt_r",
    );
    expect(e).toMatchObject({ refundId: "rfnd_1", refundAmount: 1000, providerPaymentId: "pay_123" });
  });

  it("rejects malformed bodies", () => {
    expect(() => normalizeRazorpayEvent("not json", null)).toThrow(WebhookParseError);
    expect(() => normalizeRazorpayEvent(JSON.stringify({ payload: {} }), null)).toThrow(WebhookParseError);
  });

  it("knows which events are handled", () => {
    expect(isHandledEvent("payment_link.paid")).toBe(true);
    expect(isHandledEvent("refund.processed")).toBe(true);
    expect(isHandledEvent("subscription.charged")).toBe(false);
  });
});

describe("refund maths", () => {
  it("never allows refunding more than was paid", () => {
    expect(refundableAmount({ amount_paid: 1000, amount_refunded: 300 })).toBe(700);
    expect(refundableAmount({ amount_paid: 1000, amount_refunded: 1200 })).toBe(0);
  });
});

describe("maintenance safety", () => {
  it("requires a strong cron secret and an exact bearer match", () => {
    const secret = "x".repeat(40);
    expect(isAuthorizedCron(`Bearer ${secret}`, secret)).toBe(true);
    expect(isAuthorizedCron(`Bearer ${secret}x`, secret)).toBe(false);
    expect(isAuthorizedCron(secret, secret)).toBe(false);
    expect(isAuthorizedCron(null, secret)).toBe(false);
    expect(isAuthorizedCron("Bearer short", "short")).toBe(false);
  });

  it("only treats unknown, old objects as orphans", () => {
    const now = new Date("2026-10-15T12:00:00Z");
    const objects = [
      { path: "projects/a/known.png", createdAt: "2026-10-01T00:00:00Z" },
      { path: "projects/a/old-orphan.png", createdAt: "2026-10-13T00:00:00Z" },
      { path: "projects/a/fresh-upload.png", createdAt: "2026-10-15T11:00:00Z" },
      { path: "projects/a/no-date.png", createdAt: null },
    ];
    expect(findOrphans(objects, new Set(["projects/a/known.png"]), now, 24)).toEqual(["projects/a/old-orphan.png"]);
  });
});

describe("booking (advance) amount", () => {
  it("matches the database: new bookings round about 30% to ₹500 and preserve older rules", async () => {
    const { bookingAmount, bookingRuleOf } = await import("@/lib/domain/payments");
    expect(bookingAmount(1600000)).toBe(500000);
    expect(bookingAmount(900000)).toBe(250000);
    expect(bookingAmount(500000)).toBe(150000);
    expect(bookingAmount(50000)).toBe(50000);
    expect(bookingAmount(1600000, 2)).toBe(480000);
    expect(bookingAmount(999999, 2)).toBe(300000);
    expect(bookingAmount(50000, 2)).toBe(15000);
    expect(bookingAmount(1600000, 1)).toBe(500000);
    expect(bookingAmount(50000, 1)).toBe(50000); // legacy INR 1,000 minimum, capped at the total
    expect(bookingAmount(0)).toBe(0);
    expect(bookingRuleOf({ booking_rule: 3 })).toBe(3);
    expect(bookingRuleOf({ booking_rule: 2 })).toBe(2);
    expect(bookingRuleOf({})).toBe(1); // before the migration: legacy rule
  });
});
