import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getServerEnv, isSupabaseConfigured } from "@/lib/env";
import { verifyPaymentLinkSignature } from "@/lib/payments/signature";
import { reconcilePayment } from "@/lib/payments/service";

/**
 * Where Razorpay sends the customer after paying a payment link.
 * The redirect itself is NOT proof of payment: the signature is checked
 * against the link id and reference stored in OUR database, and the status
 * is then confirmed by fetching the link from Razorpay's API (server-to-server).
 */
export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams;
  const linkId = q.get("razorpay_payment_link_id") ?? "";
  const status = q.get("razorpay_payment_link_status") ?? "";
  const paymentId = q.get("razorpay_payment_id") ?? "";
  const signature = q.get("razorpay_signature") ?? "";
  const done = (state: string) => NextResponse.redirect(new URL(`/pay/status?state=${state}`, request.url));

  const { razorpayKeySecret } = getServerEnv();
  if (!isSupabaseConfigured() || !razorpayKeySecret || !/^plink_[A-Za-z0-9]+$/.test(linkId)) return done("unknown");

  const admin = createAdminClient();
  const { data: payment } = await admin
    .from("payments")
    .select("id, reference, razorpay_payment_link_id")
    .eq("razorpay_payment_link_id", linkId)
    .maybeSingle();
  if (!payment) return done("unknown");

  const valid = verifyPaymentLinkSignature(
    { linkId: payment.razorpay_payment_link_id!, referenceId: payment.reference, status, paymentId, signature },
    razorpayKeySecret,
  );
  if (!valid) return done("unverified");

  const result = await reconcilePayment(payment.id);
  if (!result.ok) return done("pending");
  return done(status === "paid" ? "received" : "pending");
}
