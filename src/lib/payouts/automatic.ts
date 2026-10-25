import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { normalizeProviderPayoutStatus } from "@/lib/domain/earnings";
import { createPayout, fetchPayout, findPayoutByReference, isRazorpayXEnabled, payoutFailureText, RazorpayXError } from "./razorpayx";

/** Wait this long after a request with an unknown outcome before looking it up and re-sending. */
const RECONCILE_AFTER_MS = 15 * 60_000;

export interface PayoutJob {
  reference: string;
  amount: number;
  currency: string;
  fund_account_id: string;
}

export type SubmitOutcome = { ok: true; status: string } | { ok: false; error: string };

/** Record what RazorpayX reported. Unknown statuses are flagged, never guessed. */
export async function applyProviderStatus(admin: SupabaseClient, reference: string, providerId: string | null, status: unknown, failure: string | null): Promise<SubmitOutcome> {
  const normalized = normalizeProviderPayoutStatus(status);
  const { data, error } = await admin.rpc("apply_payout_event", {
    p_reference: reference,
    p_provider_payout_id: providerId,
    // An unknown status is passed through so the database flags the payout for a check.
    p_provider_status: normalized ?? String(status ?? "unknown").slice(0, 30),
    p_failure: failure,
  });
  if (error) return { ok: false, error: `Could not record the RazorpayX status (${error.code ?? "db"}).` };
  return { ok: true, status: String(data) };
}

/**
 * Send one queued payout. The idempotency key is our reference, so even a
 * repeated call cannot create a second transfer at RazorpayX. A definite
 * refusal (4xx) fails the payout and returns the money to the balance; an
 * unknown outcome (timeout, 5xx) is flagged for reconciliation and is NOT
 * re-sent until its real status has been looked up.
 */
export async function submitPayout(admin: SupabaseClient, job: PayoutJob): Promise<SubmitOutcome> {
  try {
    const entity = await createPayout({ reference: job.reference, amount: job.amount, currency: job.currency, fundAccountId: job.fund_account_id });
    return applyProviderStatus(admin, job.reference, entity.id, entity.status, payoutFailureText(entity));
  } catch (error) {
    if (error instanceof RazorpayXError && error.status >= 400 && error.status < 500 && error.status !== 409 && error.status !== 429) {
      await applyProviderStatus(admin, job.reference, null, "rejected", error.message.slice(0, 300));
      return { ok: false, error: `${error.message}. The payout failed and the money stays on the person's balance.` };
    }
    const note = error instanceof RazorpayXError ? error.message : "No response from RazorpayX";
    await admin.rpc("flag_payout_reconciliation", { p_reference: job.reference, p_note: note.slice(0, 300) });
    return { ok: false, error: "RazorpayX did not confirm the payout. It will be checked before anything is re-sent." };
  }
}

interface OpenPayout {
  id: string;
  reference: string;
  amount: number;
  currency: string;
  beneficiary_id: string;
  provider_payout_id: string | null;
  provider_attempted_at: string | null;
}

/** Look up every RazorpayX payout that is not final yet and record its real status. */
export async function reconcileOpenPayouts(admin: SupabaseClient, now = Date.now()) {
  const { data } = await admin
    .from("payouts")
    .select("id, reference, amount, currency, beneficiary_id, provider_payout_id, provider_attempted_at")
    .eq("method", "razorpayx")
    .in("status", ["queued", "processing"])
    .limit(100);
  let checked = 0;
  let resent = 0;
  for (const p of (data ?? []) as OpenPayout[]) {
    try {
      const entity = p.provider_payout_id ? await fetchPayout(p.provider_payout_id) : await findPayoutByReference(p.reference);
      if (entity) {
        await applyProviderStatus(admin, p.reference, entity.id, entity.status, payoutFailureText(entity));
        checked++;
        continue;
      }
      // RazorpayX has no payout with our reference: the request never arrived.
      // Only then (and after a pause) is it safe to send it again.
      const attempted = p.provider_attempted_at ? Date.parse(p.provider_attempted_at) : 0;
      if (now - attempted < RECONCILE_AFTER_MS) continue;
      const { data: account } = await admin.from("payout_accounts").select("razorpayx_fund_account_id, status").eq("profile_id", p.beneficiary_id).maybeSingle();
      if (!account?.razorpayx_fund_account_id || account.status !== "verified") {
        await admin.rpc("flag_payout_reconciliation", { p_reference: p.reference, p_note: "Not found at RazorpayX and the UPI destination is no longer verified — cancel or re-check." });
        continue;
      }
      await submitPayout(admin, { reference: p.reference, amount: Number(p.amount), currency: p.currency, fund_account_id: account.razorpayx_fund_account_id });
      resent++;
    } catch (error) {
      console.error("[payouts] reconciliation failed", { reference: p.reference, message: (error as Error).message.slice(0, 200) });
    }
  }
  return { checked, resent };
}

export interface PayoutRunReport {
  skipped?: string;
  reconciled: number;
  resent: number;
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
  const report: PayoutRunReport = { reconciled: 0, resent: 0, created: 0, sent: 0, failed: 0 };
  if (!isRazorpayXEnabled()) return { ...report, skipped: "RazorpayX payouts are not enabled (PAYOUTS_MODE=razorpayx and keys needed)." };
  const rec = await reconcileOpenPayouts(admin);
  report.reconciled = rec.checked;
  report.resent = rec.resent;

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
