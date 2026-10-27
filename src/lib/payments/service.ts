import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { getServerEnv } from "@/lib/env";
import { getAppOrigin } from "@/lib/app-url";
import type { NormalizedPaymentEvent } from "./webhook";
import { createPaymentLink, createRefund, fetchPaymentLink, isRazorpayConfigured, RazorpayError } from "./razorpay";

/**
 * Trusted payment operations. Every function here uses the service-role
 * client, so callers MUST have authorised the human actor first (Server
 * Actions check the role, and the founder-only database functions they call
 * before these re-check it). Provider events only arrive here after their
 * signature has been verified.
 */

export function simulationAllowed(): boolean {
  const env = getServerEnv();
  return env.paymentsMode === "simulated" && !env.isProduction;
}

export async function applyVerifiedEvent(event: NormalizedPaymentEvent) {
  const admin = createAdminClient();
  const { data, error } = await admin.rpc("apply_payment_event", {
    p_event_id: event.eventId,
    p_event_type: event.eventType,
    p_link_id: event.linkId,
    p_order_id: event.orderId,
    p_provider_payment_id: event.providerPaymentId,
    p_reference: event.reference ?? null,
    p_amount: event.amount,
    p_currency: event.currency,
    p_refund_id: event.refundId,
    p_refund_amount: event.refundAmount,
    p_occurred_at: event.occurredAt,
    p_summary: event.summary,
  });
  if (error) {
    await admin.rpc("record_webhook_failure", {
      p_event_id: event.eventId,
      p_event_type: event.eventType,
      p_error: `${error.code ?? "error"}: ${(error.message ?? "").slice(0, 300)}`,
    });
    throw new Error(`apply_payment_event failed (${error.code})`);
  }
  return data as { result: string; outcome?: string; payment_id?: string };
}

interface PaymentForLink {
  id: string;
  reference: string;
  amount: number;
  currency: string;
  description: string;
  kind: string;
  status: string;
  notify_customer: boolean;
  razorpay_payment_link_id: string | null;
  payment_link_url: string | null;
  link_expires_at: string | null;
  last_error: string | null;
  project: { reference: string; title: string; client: { contact_name: string; phone: string; email: string; business_name: string } };
}

/**
 * Create the customer-facing payment link for an approved request. actorId is
 * null for website orders whose request was pre-approved by the founder.
 */
export async function createLinkForPayment(
  paymentId: string,
  actorId: string | null,
): Promise<{ ok: true; amount: number; currency: string } | { ok: false; error: string }> {
  const admin = createAdminClient();
  const { data } = await admin
    .from("payments")
    .select(
      "id, reference, amount, currency, description, kind, status, notify_customer, razorpay_payment_link_id, payment_link_url, link_expires_at, last_error, project:projects(reference, title, client:clients(contact_name, phone, email, business_name))",
    )
    .eq("id", paymentId)
    .maybeSingle();
  const payment = data as unknown as PaymentForLink | null;
  if (!payment) return { ok: false, error: "Payment not found." };
  if (!Number.isSafeInteger(payment.amount) || payment.amount <= 0 || !payment.currency) {
    return { ok: false, error: "This payment has an invalid amount or currency. Ask a Manager or Founder to check it before sharing." };
  }
  const ready = () => ({ ok: true as const, amount: payment.amount, currency: payment.currency });
  if (payment.razorpay_payment_link_id) {
    const expired = payment.link_expires_at !== null && Date.parse(payment.link_expires_at) <= Date.now();
    return payment.payment_link_url && !expired && (payment.status === "approved" || payment.status === "created" || payment.status === "authorized" || payment.status === "partially_paid" || payment.status === "paid")
      ? ready()
      : { ok: false, error: "This payment link is missing or expired. Ask a Manager or Founder to check it before sharing another link." };
  }
  if (payment.status !== "approved") {
    return { ok: false, error: "A link can only be created for an approved payment request." };
  }
  if (payment.last_error) {
    return { ok: false, error: "An earlier link attempt needs a Manager or Founder to check it before another link is created. Do not ask the client to pay yet." };
  }
  const env = getServerEnv();
  const appUrl = await getAppOrigin();

  if (env.paymentsMode === "simulated") {
    if (env.isProduction) {
      const message = "Demo payment links are disabled in production. Set PAYMENT_SIMULATION=real and configure the intended Razorpay keys.";
      await admin.rpc("record_payment_link_error", { p_payment_id: payment.id, p_error: message, p_actor: actorId });
      return { ok: false, error: message };
    }
    const { error } = await admin.rpc("attach_payment_link", {
      p_payment_id: payment.id,
      p_mode: "simulated",
      p_link_id: `sim_plink_${crypto.randomUUID().replaceAll("-", "").slice(0, 14)}`,
      p_link_url: `${appUrl}/pay/simulated/${payment.id}`,
      p_expires_at: null,
      p_actor: actorId,
    });
    return error ? { ok: false, error: "Could not create the simulated link." } : ready();
  }

  if (!isRazorpayConfigured()) {
    const message = "Razorpay is selected but RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET are not set on the server.";
    await admin.rpc("record_payment_link_error", { p_payment_id: payment.id, p_error: message, p_actor: actorId });
    return { ok: false, error: message };
  }

  try {
    const link = await createPaymentLink({
      amount: payment.amount,
      currency: payment.currency,
      description: `${payment.project.client.business_name} — ${payment.kind} payment${payment.description ? `: ${payment.description}` : ""}`,
      referenceId: payment.reference,
      customer: {
        name: payment.project.client.contact_name || payment.project.client.business_name,
        contact: payment.project.client.phone,
        email: payment.project.client.email || undefined,
      },
      notify: { sms: payment.notify_customer, email: payment.notify_customer && Boolean(payment.project.client.email) },
      callbackUrl: `${appUrl}/pay/callback`,
      notes: { payment_ref: payment.reference, project_ref: payment.project.reference },
    });
    const { error } = await admin.rpc("attach_payment_link", {
      p_payment_id: payment.id,
      p_mode: env.razorpayEnvironment,
      p_link_id: link.id,
      p_link_url: link.short_url,
      p_expires_at: link.expire_by ? new Date(link.expire_by * 1000).toISOString() : null,
      p_actor: actorId,
    });
    if (error) {
      // The link exists at Razorpay but could not be stored: flag for manual follow-up.
      await admin.rpc("record_payment_link_error", {
        p_payment_id: payment.id,
        p_error: `Link ${link.id} was created at Razorpay but could not be saved. Cancel it in the Razorpay Dashboard before retrying.`,
        p_actor: actorId,
      });
      return { ok: false, error: "The link was created but could not be saved. A payment issue was opened." };
    }
    return ready();
  } catch (err) {
    const message = err instanceof RazorpayError ? err.message : "Could not reach Razorpay.";
    await admin.rpc("record_payment_link_error", { p_payment_id: payment.id, p_error: message, p_actor: actorId });
    return { ok: false, error: message };
  }
}

/** Pull the current state of a payment link from Razorpay and apply it. */
export async function reconcilePayment(paymentId: string): Promise<{ ok: true; outcome: string } | { ok: false; error: string }> {
  const admin = createAdminClient();
  const { data: payment } = await admin
    .from("payments")
    .select("id, reference, mode, razorpay_payment_link_id")
    .eq("id", paymentId)
    .maybeSingle();
  if (!payment?.razorpay_payment_link_id) return { ok: false, error: "This payment has no provider link yet." };
  if (payment.mode === "simulated") return { ok: false, error: "Simulated payments have no provider to reconcile with." };
  if (!isRazorpayConfigured()) return { ok: false, error: "Razorpay keys are not configured on the server." };

  try {
    const link = await fetchPaymentLink(payment.razorpay_payment_link_id);
    const eventType =
      link.status === "paid"
        ? "payment_link.paid"
        : link.status === "partially_paid"
          ? "payment_link.partially_paid"
          : link.status === "expired"
            ? "payment_link.expired"
            : link.status === "cancelled"
              ? "payment_link.cancelled"
              : null;
    if (!eventType) return { ok: true, outcome: "Razorpay reports the link is still awaiting payment." };
    const captured = link.payments?.find((p) => p.status === "captured") ?? link.payments?.[0];
    const result = await applyVerifiedEvent({
      eventId: `reconcile:${link.id}:${link.status}:${captured?.payment_id ?? "none"}`,
      eventType,
      linkId: link.id,
      orderId: link.order_id ?? null,
      providerPaymentId: captured?.payment_id ?? null,
      amount: link.amount_paid,
      currency: link.currency,
      refundId: null,
      refundAmount: null,
      occurredAt: new Date().toISOString(),
      summary: { event: eventType, link_status: link.status, source: "reconciliation", amount: link.amount_paid, currency: link.currency },
    });
    return { ok: true, outcome: result.result === "duplicate" ? "Already up to date." : (result.outcome ?? "Updated") };
  } catch (err) {
    return { ok: false, error: err instanceof RazorpayError ? err.message : "Could not reach Razorpay." };
  }
}

/** Submit an approved refund to the provider (exactly once — guarded in the database). */
export async function submitRefund(refundId: string, actorId: string): Promise<{ ok: true; message: string } | { ok: false; error: string }> {
  const admin = createAdminClient();
  const { data, error } = await admin.rpc("begin_refund_processing", { p_refund_id: refundId, p_actor: actorId });
  if (error) return { ok: false, error: error.code === "P0001" || error.code === "P0002" ? error.message : "Could not start the refund." };
  const job = data as { refund_id: string; reference: string; amount: number; currency: string; mode: string; payment_id: string; razorpay_payment_id: string };

  if (job.mode === "simulated") {
    const simId = `sim_rfnd_${crypto.randomUUID().replaceAll("-", "").slice(0, 14)}`;
    await admin.rpc("record_refund_submission", { p_refund_id: refundId, p_razorpay_refund_id: simId, p_actor: actorId });
    await applyVerifiedEvent({
      eventId: `sim_evt_${crypto.randomUUID()}`,
      eventType: "refund.processed",
      linkId: null,
      orderId: null,
      providerPaymentId: job.razorpay_payment_id,
      amount: job.amount,
      currency: job.currency,
      refundId: simId,
      refundAmount: job.amount,
      occurredAt: new Date().toISOString(),
      summary: { event: "refund.processed", source: "simulation", amount: job.amount },
    });
    return { ok: true, message: "SIMULATED refund recorded — no real money moved." };
  }

  try {
    const refund = await createRefund(job.razorpay_payment_id, {
      amount: job.amount,
      receipt: job.reference,
      notes: { refund_ref: job.reference },
    });
    await admin.rpc("record_refund_submission", { p_refund_id: refundId, p_razorpay_refund_id: refund.id, p_actor: actorId });
    if (refund.status === "processed") {
      // Server-to-server API response from Razorpay is trusted provider data.
      await applyVerifiedEvent({
        eventId: `refund_api:${refund.id}:processed`,
        eventType: "refund.processed",
        linkId: null,
        orderId: null,
        providerPaymentId: job.razorpay_payment_id,
        amount: refund.amount,
        currency: job.currency,
        refundId: refund.id,
        refundAmount: refund.amount,
        occurredAt: new Date().toISOString(),
        summary: { event: "refund.processed", source: "refund_api", amount: refund.amount },
      });
      return { ok: true, message: "Refund processed by Razorpay." };
    }
    return { ok: true, message: "Refund submitted. It will show as refunded once Razorpay confirms it." };
  } catch (err) {
    const message = err instanceof RazorpayError ? err.message : "Could not reach Razorpay.";
    await admin.rpc("record_refund_failure", { p_refund_id: refundId, p_reason: message, p_actor: actorId });
    return { ok: false, error: `${message} The refund was marked as failed and a payment issue was opened.` };
  }
}

/** Development-only: pretend the customer paid or failed. Clearly labelled as simulated. */
export async function simulateCustomerOutcome(paymentId: string, outcome: "paid" | "failed") {
  if (!simulationAllowed()) return { ok: false as const, error: "Simulation is only available in simulated mode outside production." };
  const admin = createAdminClient();
  const { data: payment } = await admin
    .from("payments")
    .select("id, amount, currency, mode, razorpay_payment_link_id")
    .eq("id", paymentId)
    .maybeSingle();
  if (!payment || payment.mode !== "simulated" || !payment.razorpay_payment_link_id) {
    return { ok: false as const, error: "Only simulated payment links can be simulated." };
  }
  const result = await applyVerifiedEvent({
    eventId: `sim_evt_${crypto.randomUUID()}`,
    eventType: outcome === "paid" ? "payment_link.paid" : "payment.failed",
    linkId: payment.razorpay_payment_link_id,
    orderId: null,
    providerPaymentId: outcome === "paid" ? `sim_pay_${crypto.randomUUID().replaceAll("-", "").slice(0, 14)}` : null,
    amount: outcome === "paid" ? payment.amount : null,
    currency: payment.currency,
    refundId: null,
    refundAmount: null,
    occurredAt: new Date().toISOString(),
    summary: {
      event: outcome === "paid" ? "payment_link.paid" : "payment.failed",
      source: "simulation",
      error_description: outcome === "failed" ? "Simulated failure" : null,
    },
  });
  return { ok: true as const, outcome: result.outcome ?? result.result };
}
