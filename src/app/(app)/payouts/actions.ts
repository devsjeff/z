"use server";

import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { actionUser, dbErrorMessage, fail, ok, type ActionResult } from "@/lib/actions";
import { normalizeProviderPayoutStatus } from "@/lib/domain/earnings";
import { createPayout, fetchPayout, isRazorpayXEnabled, payoutFailureText, RazorpayXError } from "@/lib/payouts/razorpayx";

const uuid = z.uuid();
const reason = (min: number) => z.string().trim().min(min, "Please give a reason.").max(1000);

export async function createPayoutAction(beneficiaryId: string, note?: string | null): Promise<ActionResult<{ id: string }>> {
  const auth = await actionUser("payouts.manage");
  if (auth.error) return auth.error;
  if (!uuid.safeParse(beneficiaryId).success) return fail("Invalid request.");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_payout", { p_beneficiary_id: beneficiaryId, p_note: note?.trim().slice(0, 1000) || null });
  if (error) return fail(dbErrorMessage(error, "create_payout"));
  return ok({ id: data as string }, "Payout prepared for founder approval");
}

export async function reviewPayoutAction(payoutId: string, approve: boolean, note?: string | null): Promise<ActionResult> {
  const auth = await actionUser("payouts.approve");
  if (auth.error) return auth.error;
  if (!uuid.safeParse(payoutId).success) return fail("Invalid request.");
  if (!approve && !reason(5).safeParse(note ?? "").success) return fail("Give a reason for rejecting this payout.");
  const supabase = await createClient();
  const { error } = await supabase.rpc("review_payout", { p_payout_id: payoutId, p_approve: approve, p_reason: note?.trim() || null });
  if (error) return fail(dbErrorMessage(error, "review_payout"));
  return ok(undefined, approve ? "Payout approved" : "Payout rejected");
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

export async function setPayoutAccountAction(profileId: string, fundAccountId: string, label: string): Promise<ActionResult> {
  const auth = await actionUser("payouts.approve");
  if (auth.error) return auth.error;
  if (!uuid.safeParse(profileId).success) return fail("Invalid request.");
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_payout_account", {
    p_profile_id: profileId,
    p_fund_account_id: fundAccountId.trim().slice(0, 60),
    p_label: label.trim().slice(0, 60),
  });
  if (error) return fail(dbErrorMessage(error, "set_payout_account"));
  return ok(undefined, fundAccountId.trim() ? "Payout account saved" : "Payout account removed");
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
  const job = data as { reference: string; amount: number; currency: string; fund_account_id: string };
  return submitToProvider(job);
}

/** Founder: retry a queued payout (same idempotency key) or refresh its status from RazorpayX. */
export async function checkProviderPayoutAction(payoutId: string): Promise<ActionResult> {
  const auth = await actionUser("payouts.approve");
  if (auth.error) return auth.error;
  if (!uuid.safeParse(payoutId).success) return fail("Invalid request.");
  if (!isRazorpayXEnabled()) return fail("RazorpayX payouts are not enabled.");
  const admin = createAdminClient();
  const { data: payout } = await admin
    .from("payouts")
    .select("reference, amount, currency, status, method, provider_payout_id, beneficiary_id")
    .eq("id", payoutId)
    .maybeSingle();
  if (!payout || payout.method !== "razorpayx") return fail("This payout is not handled by RazorpayX.");
  if (payout.provider_payout_id) {
    try {
      const entity = await fetchPayout(payout.provider_payout_id);
      return applyProviderStatus(payout.reference, entity.id, entity.status, payoutFailureText(entity));
    } catch (error) {
      return fail(error instanceof RazorpayXError ? error.message : "RazorpayX could not be reached. Try again later.");
    }
  }
  if (payout.status !== "queued") return ok(undefined, "No change");
  const { data: account } = await admin.from("payout_accounts").select("razorpayx_fund_account_id").eq("profile_id", payout.beneficiary_id).maybeSingle();
  if (!account) return fail("The payout account was removed. Cancel at RazorpayX if needed and ask the developer.");
  return submitToProvider({ reference: payout.reference, amount: Number(payout.amount), currency: payout.currency, fund_account_id: account.razorpayx_fund_account_id });
}

async function submitToProvider(job: { reference: string; amount: number; currency: string; fund_account_id: string }): Promise<ActionResult> {
  try {
    const entity = await createPayout({ reference: job.reference, amount: job.amount, currency: job.currency, fundAccountId: job.fund_account_id });
    return applyProviderStatus(job.reference, entity.id, entity.status, payoutFailureText(entity));
  } catch (error) {
    // Unknown outcome (timeout) or a provider refusal: the payout stays queued.
    // Retrying uses the same idempotency key, so money is never sent twice.
    if (error instanceof RazorpayXError && error.status >= 400 && error.status < 500) {
      return fail(`${error.message}. The payout is still queued — fix the problem and press "Check status / retry".`);
    }
    return fail("RazorpayX did not confirm the payout. It is still queued; use \"Check status / retry\" in a minute.");
  }
}

async function applyProviderStatus(reference: string, providerId: string, status: string, failure: string | null): Promise<ActionResult> {
  const normalized = normalizeProviderPayoutStatus(status);
  if (!normalized) return fail(`RazorpayX returned an unknown status (${String(status).slice(0, 30)}).`);
  const { data, error } = await createAdminClient().rpc("apply_payout_event", {
    p_reference: reference,
    p_provider_payout_id: providerId,
    p_provider_status: normalized,
    p_failure: failure,
  });
  if (error) return fail(dbErrorMessage(error, "apply_payout_event"));
  return ok(undefined, `RazorpayX status: ${normalized}${data === "no_change" ? " (no change)" : ""}`);
}

const rulesSchema = z.object({
  holdDays: z.number().int("Use whole days.").min(0).max(90, "The hold can be at most 90 days."),
  devMode: z.enum(["off", "fixed", "percent"]),
  devAmountRupees: z.number().min(0).max(100000),
  devPercent: z.number().min(0).max(60),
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
  ] as const) {
    const { error } = await supabase.rpc("update_app_setting", { p_key: key, p_value: value });
    if (error?.message === "Unknown setting.") return fail("Apply the latest database update (npx supabase db push) first.");
    if (error) return fail(dbErrorMessage(error, "update_app_setting"));
  }
  return ok(undefined, "Payout rules saved");
}
