"use server";

import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { actionUser, dbErrorMessage, fail, ok, type ActionResult } from "@/lib/actions";
import { fetchValidation, isRazorpayXEnabled, RazorpayXError, validateUpiDestination, validationAccountStatus, type ValidationEntity } from "@/lib/payouts/razorpayx";
import { reconcileOpenPayouts, runPayoutJob, submitPayout, type PayoutJob } from "@/lib/payouts/automatic";

const uuid = z.uuid();
const reason = (min: number) => z.string().trim().min(min, "Please give a reason.").max(1000);

export async function createPayoutAction(beneficiaryId: string, note?: string | null): Promise<ActionResult<{ id: string }>> {
  const auth = await actionUser("payouts.manage");
  if (auth.error) return auth.error;
  if (!uuid.safeParse(beneficiaryId).success) return fail("Invalid request.");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_payout", { p_beneficiary_id: beneficiaryId, p_note: note?.trim().slice(0, 1000) || null });
  if (error) return fail(dbErrorMessage(error, "create_payout"));
  return ok({ id: data as string }, "Payout prepared for manager or founder review");
}

export async function reviewPayoutAction(payoutId: string, approve: boolean, note?: string | null): Promise<ActionResult> {
  const auth = await actionUser("payouts.review");
  if (auth.error) return auth.error;
  if (!uuid.safeParse(payoutId).success) return fail("Invalid request.");
  if (!approve && !reason(5).safeParse(note ?? "").success) return fail("Give a reason for rejecting this payout.");
  const supabase = await createClient();
  const { error } = await supabase.rpc("review_payout", { p_payout_id: payoutId, p_approve: approve, p_reason: note?.trim() || null });
  if (error) return fail(dbErrorMessage(error, "review_payout"));
  return ok(undefined, approve ? "Payout approved" : "Payout rejected");
}

export async function setFounderPayoutHoldAction(payoutId: string, hold: boolean, note?: string | null): Promise<ActionResult> {
  const auth = await actionUser("payouts.approve");
  if (auth.error) return auth.error;
  if (!uuid.safeParse(payoutId).success || typeof hold !== "boolean") return fail("Invalid request.");
  if (hold && !reason(5).safeParse(note ?? "").success) return fail("Explain why this payout is being held.");
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_payout_founder_hold", {
    p_payout_id: payoutId,
    p_hold: hold,
    p_reason: hold ? note?.trim() ?? null : null,
  });
  if (error) return fail(dbErrorMessage(error, "set_payout_founder_hold"));
  return ok(undefined, hold ? "Founder hold placed" : "Founder hold released");
}

const manualSchema = z.object({
  payoutId: uuid,
  reference: z.string().trim().min(4, "Enter the bank or UPI transaction reference (UTR).").max(100),
  paidOn: z.iso.date("Enter the date the money was sent."),
  note: z.string().trim().max(1000).nullish(),
});

export async function recordManualPayoutAction(input: z.input<typeof manualSchema>): Promise<ActionResult> {
  const auth = await actionUser("payouts.approve");
  if (auth.error) return auth.error;
  const parsed = manualSchema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Invalid request.");
  const supabase = await createClient();
  const { error } = await supabase.rpc("record_manual_payout", {
    p_payout_id: parsed.data.payoutId,
    p_external_reference: parsed.data.reference,
    p_paid_on: parsed.data.paidOn,
    p_note: parsed.data.note || null,
  });
  if (error) return fail(dbErrorMessage(error, "record_manual_payout"));
  return ok(undefined, "Payout recorded as paid");
}

export async function closePayoutAction(payoutId: string, status: "cancelled" | "disputed" | "paid" | "reversed", note: string): Promise<ActionResult> {
  const auth = await actionUser("payouts.approve");
  if (auth.error) return auth.error;
  if (!uuid.safeParse(payoutId).success || !["cancelled", "disputed", "paid", "reversed"].includes(status)) return fail("Invalid request.");
  if (!reason(5).safeParse(note).success) return fail("Please give a reason.");
  const supabase = await createClient();
  const { error } = await supabase.rpc("close_payout", { p_payout_id: payoutId, p_status: status, p_reason: note.trim() });
  if (error) return fail(dbErrorMessage(error, "close_payout"));
  return ok(undefined, "Payout updated");
}

/** Founder: send an approved payout through RazorpayX (feature flag). */
export async function sendProviderPayoutAction(payoutId: string): Promise<ActionResult> {
  const auth = await actionUser("payouts.approve");
  if (auth.error) return auth.error;
  if (!uuid.safeParse(payoutId).success) return fail("Invalid request.");
  if (!isRazorpayXEnabled()) return fail("RazorpayX payouts are not enabled. Record the transfer manually instead.");
  const admin = createAdminClient();
  const { data, error } = await admin.rpc("queue_provider_payout", { p_payout_id: payoutId, p_actor: auth.user.id });
  if (error) return fail(dbErrorMessage(error, "queue_provider_payout"));
  const outcome = await submitPayout(admin, data as PayoutJob);
  return outcome.ok ? ok(undefined, `RazorpayX status: ${outcome.status}`) : fail(outcome.error);
}

/** Founder: look up the real status of open RazorpayX payouts (never re-sends blindly). */
export async function checkProviderPayoutAction(payoutId: string): Promise<ActionResult> {
  const auth = await actionUser("payouts.approve");
  if (auth.error) return auth.error;
  if (!uuid.safeParse(payoutId).success) return fail("Invalid request.");
  if (!isRazorpayXEnabled()) return fail("RazorpayX payouts are not enabled.");
  try {
    const r = await reconcileOpenPayouts(createAdminClient());
    return ok(undefined, `Checked ${r.checked} payout(s) with RazorpayX${r.resent ? `, re-sent ${r.resent} that never arrived` : ""}.`);
  } catch {
    return fail("RazorpayX could not be reached. Try again later.");
  }
}

/** Founder: approve or reject a staff member's UPI destination (never their own — the database refuses). */
export async function reviewDestinationAction(profileId: string, approve: boolean, note: string): Promise<ActionResult> {
  const auth = await actionUser("payouts.approve");
  if (auth.error) return auth.error;
  if (!uuid.safeParse(profileId).success) return fail("Invalid request.");
  if (note.trim().length < 10) return fail("Write how you checked it (at least 10 characters).");
  const supabase = await createClient();
  const { error } = await supabase.rpc("review_payout_destination", { p_profile_id: profileId, p_approve: approve, p_note: note.trim().slice(0, 1000) });
  if (error) return fail(dbErrorMessage(error, "review_payout_destination"));
  return ok(undefined, approve ? "UPI ID verified" : "UPI ID rejected");
}

/** Founder: ask RazorpayX to validate a UPI ID (registers a contact and fund account). */
export async function validateDestinationAction(profileId: string): Promise<ActionResult> {
  const auth = await actionUser("payouts.approve");
  if (auth.error) return auth.error;
  if (!uuid.safeParse(profileId).success) return fail("Invalid request.");
  if (!isRazorpayXEnabled()) return fail("RazorpayX is not enabled. Verify the UPI ID manually (for example with an INR 1 test transfer).");
  const supabase = await createClient();
  const { data: acc } = await supabase
    .from("payout_accounts")
    .select("upi_id, account_name, status, validation_id")
    .eq("profile_id", profileId)
    .maybeSingle();
  if (!acc?.upi_id) return fail("This person has not added a UPI ID.");
  if (acc.status === "verified") return fail("This UPI ID is already verified.");
  const admin = createAdminClient();
  try {
    if (acc.validation_id) {
      return await recordValidation(admin, profileId, acc.upi_id, null, null, await fetchValidation(acc.validation_id));
    }
    const res = await validateUpiDestination({ profileId, name: acc.account_name ?? "Staff", upi: acc.upi_id });
    return await recordValidation(admin, profileId, acc.upi_id, res.contactId, res.fundAccountId, res.validation);
  } catch (error) {
    return fail(error instanceof RazorpayXError ? error.message : "RazorpayX could not be reached. Try again later.");
  }
}

async function recordValidation(
  admin: ReturnType<typeof createAdminClient>,
  profileId: string,
  upi: string,
  contactId: string | null,
  fundAccountId: string | null,
  v: ValidationEntity,
): Promise<ActionResult> {
  const status = validationAccountStatus(v);
  const { error } = await admin.rpc("record_upi_validation", {
    p_profile_id: profileId,
    p_upi_id: upi,
    p_contact_id: contactId,
    p_fund_account_id: fundAccountId,
    p_validation_id: v.id,
    p_account_status: status,
    p_registered_name: v.results?.registered_name ?? null,
  });
  if (error) return fail(dbErrorMessage(error, "record_upi_validation"));
  if (status === "active") return ok(undefined, `RazorpayX: active, registered to "${v.results?.registered_name ?? "unknown"}". Compare the name, then approve.`);
  if (status === "invalid") return ok(undefined, "RazorpayX reports this UPI ID as invalid. It was rejected.");
  return ok(undefined, "RazorpayX is still checking. Press Validate again in a minute.");
}

/** Founder: run the automatic payout job now (same rules as the daily run). */
export async function runPayoutsNowAction(): Promise<ActionResult> {
  const auth = await actionUser("payouts.approve");
  if (auth.error) return auth.error;
  try {
    const r = await runPayoutJob(createAdminClient());
    if (r.skipped) return fail(r.skipped);
    return ok(undefined, `Checked ${r.reconciled}, created ${r.created}, sent ${r.sent}, failed ${r.failed}.`);
  } catch {
    return fail("The payout run failed. See the server logs.");
  }
}

/** Founder: emergency stop for all RazorpayX payouts. Payment collection is not affected. */
export async function setPayoutsPausedAction(paused: boolean): Promise<ActionResult> {
  const auth = await actionUser("payouts.approve");
  if (auth.error) return auth.error;
  const supabase = await createClient();
  const { error } = await supabase.rpc("update_app_setting", { p_key: "payouts_paused", p_value: Boolean(paused) });
  if (error) return fail(dbErrorMessage(error, "update_app_setting"));
  return ok(undefined, paused ? "Payouts paused" : "Payouts resumed");
}

const rulesSchema = z.object({
  holdDays: z.number().int("Use whole days.").min(0).max(90, "The hold can be at most 90 days."),
  devMode: z.enum(["off", "fixed", "percent"]),
  devAmountRupees: z.number().min(0).max(100000),
  devPercent: z.number().min(0).max(60),
  automatic: z.boolean(),
  coolingHours: z.number().int("Use whole hours.").min(0).max(720, "The cooling-off can be at most 720 hours."),
  minAmountRupees: z.number().min(1, "The minimum is at least INR 1.").max(100000),
});

export async function updatePayoutRulesAction(input: z.input<typeof rulesSchema>): Promise<ActionResult> {
  const auth = await actionUser("settings.manage");
  if (auth.error) return auth.error;
  const parsed = rulesSchema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Invalid request.");
  const d = parsed.data;
  const dev =
    d.devMode === "fixed"
      ? { mode: "fixed", amount: Math.round(d.devAmountRupees * 100) }
      : d.devMode === "percent"
        ? { mode: "percent", percent: d.devPercent }
        : { mode: "off" };
  const supabase = await createClient();
  for (const [key, value] of [
    ["payout_hold_days", d.holdDays],
    ["developer_compensation", dev],
    ["payouts_automatic", d.automatic],
    ["payout_upi_cooling_hours", d.coolingHours],
    ["payout_min_amount", Math.round(d.minAmountRupees * 100)],
  ] as const) {
    const { error } = await supabase.rpc("update_app_setting", { p_key: key, p_value: value });
    if (error?.message === "Unknown setting.") return fail("Apply the latest database update (npx supabase db push) first.");
    if (error) return fail(dbErrorMessage(error, "update_app_setting"));
  }
  return ok(undefined, "Payout rules saved");
}
