import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createPayout, fetchPayout, findPayoutByReference, isRazorpayXEnabled, RazorpayXError } from "./razorpayx";
import { payoutEvidence } from "./parse";
import { recordPayoutEvidence } from "./webhook";

export interface PayoutJob {
  reference: string;
  amount: number;
  currency: string;
  fund_account_id: string;
}

export type SubmitOutcome = { ok: true; status: string } | { ok: false; error: string };

async function flag(admin: SupabaseClient, reference: string, note: string) {
  const { error } = await admin.rpc("flag_payout_reconciliation", { p_reference: reference, p_note: note });
  if (error) throw new Error("Could not flag payout for review.");
}

async function applyResponse(admin: SupabaseClient, reference: string, entity: unknown) {
  const payout = payoutEvidence(entity);
  if (!payout || payout.reference !== reference) {
    await flag(admin, reference, "Missing or mismatched provider response. Check RazorpayX.");
    return "mismatch";
  }
  return recordPayoutEvidence(admin, payout);
}

/** A refused request is different from a timeout, an invalid response or a failed database write. */
export async function submitPayout(admin: SupabaseClient, job: PayoutJob): Promise<SubmitOutcome> {
  let status: string;
  try {
    const entity = await createPayout({
      reference: job.reference,
      amount: job.amount,
      currency: job.currency,
      fundAccountId: job.fund_account_id,
    });
    status = await applyResponse(admin, job.reference, entity);
  } catch (error) {
    if (error instanceof RazorpayXError && [400, 422].includes(error.status)) {
      status = await recordPayoutEvidence(admin, {
        reference: job.reference,
        id: null,
        status: "rejected",
        amount: job.amount,
        currency: job.currency,
        fundAccountId: job.fund_account_id,
        utr: null,
        failure: "RazorpayX refused the request. Check the UPI ID and payout settings.",
      }).catch(() => "unknown");
    } else {
      status = "unknown";
    }
  }
  if (status === "no_change")
    return { ok: false, error: "A newer provider update was already recorded. Refresh to see the current status." };
  if (status === "paid" || status === "processing") return { ok: true, status };
  if (status === "failed" || status === "reversed") {
    return {
      ok: false,
      error: "Transfer unsuccessful. Earnings remain owed. Check the destination before preparing another payout.",
    };
  }
  if (status === "unknown") {
    try {
      await flag(admin, job.reference, "Transfer unconfirmed. Check RazorpayX before taking any action.");
    } catch {
      return { ok: false, error: "Status could not be saved. Check the original reference at RazorpayX. Do not send again." };
    }
  }
  return { ok: false, error: "Transfer unconfirmed. Check the original reference at RazorpayX. Do not send again." };
}

/** A missing search result is never permission to create another transfer. */
export async function reconcileOpenPayouts(admin: SupabaseClient, payoutId?: string) {
  let query = admin
    .from("payouts")
    .select("id, reference, provider_payout_id")
    .eq("method", "razorpayx")
    .in("status", ["queued", "processing"]);
  if (payoutId) query = query.eq("id", payoutId);
  const { data, error } = await query.order("updated_at").limit(100);
  if (error) throw new Error("Could not read pending payouts.");
  let checked = 0;
  let unresolved = 0;
  for (const p of data ?? []) {
    try {
      const entity = p.provider_payout_id ? await fetchPayout(p.provider_payout_id) : await findPayoutByReference(p.reference);
      const result = await applyResponse(admin, p.reference, entity);
      if (["unknown", "mismatch", "ignored"].includes(result)) unresolved++;
      else checked++;
    } catch {
      await flag(admin, p.reference, "Could not confirm this transfer. Check the original reference at RazorpayX.");
      unresolved++;
    }
  }
  return { checked, unresolved };
}

export interface PayoutRunReport {
  skipped?: string;
  reconciled: number;
  unresolved: number;
  created: number;
  sent: number;
  failed: number;
}

/**
 * Reconcile, prepare new payout requests for review, then send only automatic
 * payouts previously approved by a manager or founder.
 * Safe to run repeatedly: one open payout per person, one live payout per
 * ledger entry, idempotent RazorpayX requests.
 */
export async function runPayoutJob(admin: SupabaseClient): Promise<PayoutRunReport> {
  const report: PayoutRunReport = { reconciled: 0, unresolved: 0, created: 0, sent: 0, failed: 0 };
  if (!isRazorpayXEnabled())
    return { ...report, skipped: "RazorpayX payouts are not enabled (PAYOUTS_MODE=razorpayx and keys needed)." };
  const rec = await reconcileOpenPayouts(admin);
  report.reconciled = rec.checked;
  report.unresolved = rec.unresolved;

  const { data: ids, error } = await admin.rpc("prepare_automatic_payouts");
  if (error) throw new Error(`prepare_automatic_payouts failed (${error.code ?? "db"})`);
  report.created = ((ids ?? []) as string[]).length;
  const { data: approved, error: approvedError } = await admin
    .from("payouts")
    .select("id")
    .eq("automatic", true)
    .eq("status", "approved")
    .eq("founder_hold", false)
    .limit(100);
  if (approvedError) throw new Error(`Could not load approved automatic payouts (${approvedError.code ?? "db"})`);
  for (const { id } of approved ?? []) {
    const { data: job, error: queueError } = await admin.rpc("queue_provider_payout", { p_payout_id: id, p_actor: null });
    if (queueError) {
      report.failed++;
      continue;
    }
    const outcome = await submitPayout(admin, job as PayoutJob);
    if (outcome.ok) report.sent++;
    else report.failed++;
  }
  return report;
}
