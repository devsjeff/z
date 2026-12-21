"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { actionUser, dbErrorMessage, fail, ok, type ActionResult } from "@/lib/actions";
import { parseMajorToSubunits } from "@/lib/domain/money";
import { ISSUE_STATUSES, PAYMENT_KINDS } from "@/lib/domain/payments";
import { PRIORITIES } from "@/lib/validation/intake";
import { createLinkForPayment, reconcilePayment, simulateCustomerOutcome, submitRefund } from "@/lib/payments/service";

const uuid = z.uuid();

const requestSchema = z.object({
  kind: z.enum(PAYMENT_KINDS),
  amount: z.string(),
  description: z.string().max(500),
  notifyCustomer: z.boolean(),
});

export async function requestPaymentAction(projectId: string, input: unknown): Promise<ActionResult> {
  const auth = await actionUser("payment.request");
  if (auth.error) return auth.error;
  const parsed = requestSchema.safeParse(input);
  if (!uuid.safeParse(projectId).success || !parsed.success) return fail("Invalid payment request.");
  const amount = parseMajorToSubunits(parsed.data.amount);
  if (amount === null) return fail("Enter a valid amount, e.g. 12500 or 12500.50.");
  const supabase = await createClient();
  const { data: paymentId, error } = await supabase.rpc("request_payment", {
    p_project_id: projectId,
    p_kind: parsed.data.kind,
    p_amount: amount,
    p_currency: "INR",
    p_description: parsed.data.description.trim(),
    p_notify_customer: parsed.data.notifyCustomer,
  });
  if (error) return fail(dbErrorMessage(error, "request_payment"));
  if (paymentId) {
    // Final payments, and bookings that follow an approved quote, are approved
    // by the database rules: create the customer's link straight away.
    const { data: payment } = await supabase.from("payments").select("id, kind, status").eq("id", paymentId).maybeSingle();
    if (payment?.status === "approved") {
      const what = payment.kind === "final" ? "final payment" : "booking payment";
      const link = await createLinkForPayment(payment.id, auth.user.id);
      if (!link.ok) {
        revalidatePath(`/projects/${projectId}`);
        revalidatePath(`/payments/${payment.id}`);
        return fail(`The ${what} is approved, but its link could not be created: ${link.error} Retry it from the payment details.`);
      }
      revalidatePath(`/projects/${projectId}`);
      revalidatePath(`/payments/${payment.id}`);
      revalidatePath("/payments");
      return ok(undefined, payment.kind === "final" ? "Final payment link created" : "Booking payment link created");
    }
  }
  revalidatePath(`/projects/${projectId}`);
  revalidatePath("/payments");
  return ok(undefined, "Payment request sent to the founder for approval");
}

/** Sales may create a booking link only for their own project after its quote was approved and accepted. */
export async function createSalesBookingLinkAction(projectId: string): Promise<ActionResult> {
  const auth = await actionUser();
  if (auth.error) return auth.error;
  if (auth.user.role !== "sales") return fail("Only the assigned sales representative can create this booking link.");
  if (!uuid.safeParse(projectId).success) return fail("Invalid project.");
  const supabase = await createClient();
  const { data: paymentId, error } = await supabase.rpc("request_sales_booking_payment", { p_project_id: projectId });
  if (error) return fail(dbErrorMessage(error, "request_sales_booking_payment"));
  const link = await createLinkForPayment(paymentId, auth.user.id);
  if (!link.ok) {
    revalidatePath(`/projects/${projectId}`);
    revalidatePath(`/payments/${paymentId}`);
    return fail(`Booking recorded, but the payment link could not be created: ${link.error} Retry from the payment details.`);
  }
  revalidatePath(`/projects/${projectId}`);
  revalidatePath(`/payments/${paymentId}`);
  revalidatePath("/payments");
  return ok(undefined, "Official booking link created");
}

/** Founder approves (link is created immediately) or rejects a payment request. */
export async function reviewPaymentAction(paymentId: string, approve: boolean, note: string): Promise<ActionResult> {
  const auth = await actionUser("payment.approve");
  if (auth.error) return auth.error;
  if (!uuid.safeParse(paymentId).success || typeof approve !== "boolean" || !z.string().max(1000).safeParse(note).success) return fail("Invalid payment.");
  const supabase = await createClient();
  // The database function re-checks that the caller is an active founder.
  const { error } = await supabase.rpc("review_payment_request", { p_payment_id: paymentId, p_approve: approve, p_note: note || null });
  if (error) return fail(dbErrorMessage(error, "review_payment_request"));
  if (!approve) return ok(undefined, "Payment request rejected");
  const link = await createLinkForPayment(paymentId, auth.user.id);
  if (!link.ok) return fail(`Approved, but the payment link could not be created: ${link.error}`);
  return ok(undefined, "Approved — payment link created");
}

export async function retryPaymentLinkAction(paymentId: string): Promise<ActionResult> {
  const auth = await actionUser("payment.request");
  if (auth.error) return auth.error;
  if (!uuid.safeParse(paymentId).success) return fail("Invalid payment.");
  // Confirm visibility through RLS before using the service role.
  const supabase = await createClient();
  const { data } = await supabase
    .from("payments")
    .select("id, status, kind, approved_by, requested_by, project:projects(payment_plan_version)")
    .eq("id", paymentId)
    .maybeSingle();
  if (!data) return fail("Payment not found.");
  if (data.status !== "approved") return fail("Only an approved payment request can receive a link.");
  const project = data.project as unknown as { payment_plan_version: number } | null;
  const autoApprovedFinal = data.kind === "final" && data.approved_by === null && project?.payment_plan_version === 1;
  const ownSalesBooking = auth.user.role === "sales" && data.kind === "advance" && data.approved_by === null &&
    data.requested_by === auth.user.id && project?.payment_plan_version === 1;
  if (auth.user.role !== "founder" && !autoApprovedFinal && !ownSalesBooking) {
    return fail("Only the founder can create a link for this approved payment.");
  }
  const link = await createLinkForPayment(paymentId, auth.user.id);
  if (!link.ok) return fail(link.error);
  revalidatePath(`/payments/${paymentId}`);
  revalidatePath("/payments");
  return ok(undefined, "Payment link created");
}

export async function cancelPaymentAction(paymentId: string, reason: string): Promise<ActionResult> {
  const auth = await actionUser("payment.request");
  if (auth.error) return auth.error;
  if (!uuid.safeParse(paymentId).success) return fail("Invalid payment.");
  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_payment_request", { p_payment_id: paymentId, p_reason: reason });
  if (error) return fail(dbErrorMessage(error, "cancel_payment_request"));
  return ok(undefined, "Payment request cancelled");
}

export async function reconcilePaymentAction(paymentId: string): Promise<ActionResult> {
  const auth = await actionUser("payment.reconcile");
  if (auth.error) return auth.error;
  if (!uuid.safeParse(paymentId).success) return fail("Invalid payment.");
  const supabase = await createClient();
  const { data } = await supabase.from("payments").select("id").eq("id", paymentId).maybeSingle();
  if (!data) return fail("Payment not found.");
  const result = await reconcilePayment(paymentId);
  return result.ok ? ok(undefined, result.outcome) : fail(result.error);
}

export async function simulateOutcomeAction(paymentId: string, outcome: "paid" | "failed"): Promise<ActionResult> {
  const auth = await actionUser("payment.reconcile");
  if (auth.error) return auth.error;
  if (!uuid.safeParse(paymentId).success || !["paid", "failed"].includes(outcome)) return fail("Invalid request.");
  const supabase = await createClient();
  const { data } = await supabase.from("payments").select("id").eq("id", paymentId).maybeSingle();
  if (!data) return fail("Payment not found.");
  const result = await simulateCustomerOutcome(paymentId, outcome);
  return result.ok ? ok(undefined, `SIMULATED: ${result.outcome}`) : fail(result.error);
}

export async function requestRefundAction(paymentId: string, amountText: string, reason: string): Promise<ActionResult> {
  const auth = await actionUser("refund.request");
  if (auth.error) return auth.error;
  if (!uuid.safeParse(paymentId).success) return fail("Invalid payment.");
  const amount = parseMajorToSubunits(amountText);
  if (amount === null) return fail("Enter a valid refund amount.");
  const supabase = await createClient();
  const { error } = await supabase.rpc("request_refund", { p_payment_id: paymentId, p_amount: amount, p_reason: reason });
  if (error) return fail(dbErrorMessage(error, "request_refund"));
  return ok(undefined, "Refund request sent to the founder");
}

/** Founder decision. On approval the refund is submitted to the provider straight away. */
export async function reviewRefundAction(refundId: string, approve: boolean, note: string): Promise<ActionResult> {
  const auth = await actionUser("refund.approve");
  if (auth.error) return auth.error;
  if (!uuid.safeParse(refundId).success) return fail("Invalid refund.");
  const supabase = await createClient();
  const { error } = await supabase.rpc("review_refund_request", { p_refund_id: refundId, p_approve: approve, p_note: note || null });
  if (error) return fail(dbErrorMessage(error, "review_refund_request"));
  if (!approve) return ok(undefined, "Refund rejected");
  const submitted = await submitRefund(refundId, auth.user.id);
  return submitted.ok ? ok(undefined, submitted.message) : fail(submitted.error);
}

export async function submitApprovedRefundAction(refundId: string): Promise<ActionResult> {
  const auth = await actionUser("refund.approve");
  if (auth.error) return auth.error;
  if (!uuid.safeParse(refundId).success) return fail("Invalid refund.");
  const supabase = await createClient();
  const { data } = await supabase.from("refund_requests").select("id").eq("id", refundId).maybeSingle();
  if (!data) return fail("Refund not found.");
  const submitted = await submitRefund(refundId, auth.user.id);
  return submitted.ok ? ok(undefined, submitted.message) : fail(submitted.error);
}

// ---------------------------------------------------------------- issues

const issueSchema = z.object({
  projectId: z.uuid(),
  paymentId: z.uuid().nullable(),
  title: z.string().trim().min(3, "Give the issue a short title.").max(200),
  description: z.string().max(5000),
  priority: z.enum(PRIORITIES),
  assignedTo: z.uuid().nullable(),
});

export async function createIssueAction(input: unknown): Promise<ActionResult<{ issueId: string }>> {
  const auth = await actionUser("issue.create");
  if (auth.error) return auth.error;
  const parsed = issueSchema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0].message);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_payment_issue", {
    p_project_id: parsed.data.projectId,
    p_payment_id: parsed.data.paymentId,
    p_title: parsed.data.title,
    p_description: parsed.data.description,
    p_priority: parsed.data.priority,
    p_assigned_to: parsed.data.assignedTo,
  });
  if (error) return fail(dbErrorMessage(error, "create_payment_issue"));
  return ok({ issueId: data as string }, "Issue created");
}

const issueUpdateSchema = z.object({
  status: z.enum(ISSUE_STATUSES).nullable(),
  priority: z.enum(PRIORITIES).nullable(),
  assignedTo: z.uuid().nullable(),
  clearAssignee: z.boolean(),
  resolutionSummary: z.string().max(2000).nullable(),
});

export async function updateIssueAction(issueId: string, input: unknown): Promise<ActionResult> {
  const auth = await actionUser("issue.view");
  if (auth.error) return auth.error;
  const parsed = issueUpdateSchema.safeParse(input);
  if (!uuid.safeParse(issueId).success || !parsed.success) return fail("Invalid update.");
  const supabase = await createClient();
  const { error } = await supabase.rpc("update_payment_issue", {
    p_issue_id: issueId,
    p_status: parsed.data.status,
    p_priority: parsed.data.priority,
    p_assigned_to: parsed.data.assignedTo,
    p_resolution_summary: parsed.data.resolutionSummary?.trim() || null,
    p_clear_assignee: parsed.data.clearAssignee,
  });
  if (error) return fail(dbErrorMessage(error, "update_payment_issue"));
  return ok(undefined, "Issue updated");
}

export async function addIssueNoteAction(issueId: string, body: string, technicalResolution: boolean): Promise<ActionResult> {
  const auth = await actionUser("issue.view");
  if (auth.error) return auth.error;
  if (!uuid.safeParse(issueId).success) return fail("Invalid issue.");
  if (!body.trim()) return fail("Write a note first.");
  const supabase = await createClient();
  const { error } = await supabase.rpc("add_payment_issue_note", {
    p_issue_id: issueId,
    p_body: body.slice(0, 5000),
    p_technical_resolution: technicalResolution,
  });
  if (error) return fail(dbErrorMessage(error, "add_payment_issue_note"));
  return ok(undefined, technicalResolution ? "Note added — technical part marked resolved" : "Note added");
}
