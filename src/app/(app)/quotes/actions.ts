"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createLinkForPayment } from "@/lib/payments/service";
import { actionUser, dbErrorMessage, fail, ok, type ActionResult } from "@/lib/actions";
import { getAppOrigin } from "@/lib/app-url";
import { parseMajorToSubunits } from "@/lib/domain/money";
import { PAYMENT_KINDS } from "@/lib/domain/payments";
import { quoteLinkPath, QUOTE_TOKEN_PATTERN } from "@/lib/domain/quotes";

const uuid = z.uuid();

/**
 * The browser sends only WHAT is quoted (package, extra pages, add-on codes)
 * and an optional discount/extra charge with its reason. Every amount is
 * computed by the database from the package record.
 */
const pricingSchema = z.object({
  packageId: z.uuid({ error: "Choose a package." }),
  extraPages: z.number().int().min(0).max(100),
  addons: z.array(z.string().regex(/^[a-z0-9][a-z0-9-]{1,39}$/)).max(20),
  adjustmentKind: z.enum(["none", "discount", "charge"]),
  adjustmentAmount: z.string().max(20),
  adjustmentReason: z.string().trim().max(500),
  terms: z.string().trim().max(4000),
  validUntil: z.iso.date({ error: "Choose a valid-until date." }),
});

function adjustmentPaise(kind: "none" | "discount" | "charge", amount: string): number | null {
  if (kind === "none") return 0;
  const paise = parseMajorToSubunits(amount);
  if (paise === null) return null;
  return kind === "discount" ? -paise : paise;
}

const createSchema = pricingSchema.extend({
  leadId: z.uuid().nullable(),
  projectId: z.uuid().nullable(),
  internalNote: z.string().trim().max(2000),
});

export async function createQuoteAction(input: unknown): Promise<ActionResult<{ id: string }>> {
  const auth = await actionUser("quotes.manage");
  if (auth.error) return auth.error;
  const parsed = createSchema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0].message);
  const v = parsed.data;
  if (!v.leadId && !v.projectId) return fail("A quote must belong to an enquiry or a project.");
  const adjustment = adjustmentPaise(v.adjustmentKind, v.adjustmentAmount);
  if (adjustment === null) return fail("Enter a valid adjustment amount in rupees.");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_quote", {
    p_lead_id: v.leadId,
    p_project_id: v.projectId,
    p_package_id: v.packageId,
    p_extra_pages: v.extraPages,
    p_addons: v.addons,
    p_adjustment: adjustment,
    p_adjustment_reason: v.adjustmentReason || null,
    p_terms: v.terms,
    p_valid_until: v.validUntil,
    p_internal_note: v.internalNote,
  });
  if (error) return fail(dbErrorMessage(error, "create_quote"));
  return ok({ id: data as string }, "Quote created — approve it before sending");
}

const reviseSchema = pricingSchema.extend({
  changeReason: z.string().trim().min(1, "Explain why the quote is being changed.").max(1000),
});

export async function reviseQuoteAction(quoteId: string, input: unknown): Promise<ActionResult<{ id: string }>> {
  const auth = await actionUser("quotes.manage");
  if (auth.error) return auth.error;
  const parsed = reviseSchema.safeParse(input);
  if (!uuid.safeParse(quoteId).success) return fail("Invalid quote.");
  if (!parsed.success) return fail(parsed.error.issues[0].message);
  const v = parsed.data;
  const adjustment = adjustmentPaise(v.adjustmentKind, v.adjustmentAmount);
  if (adjustment === null) return fail("Enter a valid adjustment amount in rupees.");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("revise_quote", {
    p_quote_id: quoteId,
    p_package_id: v.packageId,
    p_extra_pages: v.extraPages,
    p_addons: v.addons,
    p_adjustment: adjustment,
    p_adjustment_reason: v.adjustmentReason || null,
    p_terms: v.terms,
    p_valid_until: v.validUntil,
    p_change_reason: v.changeReason,
  });
  if (error) return fail(dbErrorMessage(error, "revise_quote"));
  return ok({ id: quoteId }, `Version ${data} created — approve it before sending`);
}

export async function approveQuoteAction(quoteId: string): Promise<ActionResult> {
  const auth = await actionUser("quotes.manage");
  if (auth.error) return auth.error;
  if (!uuid.safeParse(quoteId).success) return fail("Invalid quote.");
  const supabase = await createClient();
  const { error } = await supabase.rpc("approve_quote", { p_quote_id: quoteId });
  if (error) return fail(dbErrorMessage(error, "approve_quote"));
  return ok(undefined, "Quote approved");
}

/** Creates a fresh customer link. The token is shown once and never stored in plain text. */
export async function issueQuoteLinkAction(quoteId: string, days: number): Promise<ActionResult<{ url: string }>> {
  const auth = await actionUser("quotes.manage");
  if (auth.error) return auth.error;
  if (!uuid.safeParse(quoteId).success || !Number.isInteger(days) || days < 1 || days > 60) return fail("Invalid request.");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("issue_quote_link", { p_quote_id: quoteId, p_days: days });
  if (error) return fail(dbErrorMessage(error, "issue_quote_link"));
  const token = String(data);
  if (!QUOTE_TOKEN_PATTERN.test(token)) return fail("Something went wrong. Please try again.");
  return ok({ url: `${await getAppOrigin()}${quoteLinkPath(token)}` }, "New customer link created — any earlier link no longer works");
}

export async function withdrawQuoteAction(quoteId: string, reason: string): Promise<ActionResult> {
  const auth = await actionUser("quotes.manage");
  if (auth.error) return auth.error;
  if (!uuid.safeParse(quoteId).success) return fail("Invalid quote.");
  const supabase = await createClient();
  const { error } = await supabase.rpc("withdraw_quote", { p_quote_id: quoteId, p_reason: reason.slice(0, 1000) });
  if (error) return fail(dbErrorMessage(error, "withdraw_quote"));
  return ok(undefined, "Quote withdrawn");
}

const paymentSchema = z.object({
  kind: z.enum(PAYMENT_KINDS),
  amount: z.string().max(20),
  description: z.string().trim().max(500),
});

/** Sends a payment request for an accepted quote to the founder for approval. */
export async function requestQuotePaymentAction(quoteId: string, input: unknown): Promise<ActionResult> {
  const auth = await actionUser("payment.request");
  if (auth.error) return auth.error;
  const parsed = paymentSchema.safeParse(input);
  if (!uuid.safeParse(quoteId).success || !parsed.success) return fail("Invalid payment request.");
  let amount: number | null = null;
  if (parsed.data.amount.trim() !== "") {
    amount = parseMajorToSubunits(parsed.data.amount);
    if (amount === null) return fail("Enter a valid amount, or leave it empty for the full remaining amount.");
  }
  const supabase = await createClient();
  const { data: paymentId, error } = await supabase.rpc("request_quote_payment", {
    p_quote_id: quoteId,
    p_kind: parsed.data.kind,
    p_amount: amount,
    p_description: parsed.data.description || null,
  });
  if (error) return fail(dbErrorMessage(error, "request_quote_payment"));
  if (parsed.data.kind === "final" && paymentId) {
    const { data: payment } = await supabase.from("payments").select("id, kind, status").eq("id", paymentId).maybeSingle();
    if (payment?.kind === "final" && payment.status === "approved") {
      const link = await createLinkForPayment(payment.id, auth.user.id);
      if (!link.ok) {
        revalidatePath(`/payments/${payment.id}`);
        return fail(`The final payment is approved, but its link could not be created: ${link.error} Retry it from the payment details.`);
      }
      revalidatePath(`/payments/${payment.id}`);
      revalidatePath("/payments");
      return ok(undefined, "Final payment link created");
    }
  }
  revalidatePath("/payments");
  return ok(undefined, "Payment request sent to the founder for approval");
}
