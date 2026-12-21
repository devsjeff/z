import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import { parsePayoutWebhook, type PayoutEvidence } from "./parse";

export { isPayoutEvent } from "./parse";

export async function recordPayoutEvidence(admin: SupabaseClient, payout: Omit<PayoutEvidence, "id"> & { id: string | null }) {
  const { data, error } = await admin.rpc("apply_payout_event", {
    p_reference: payout.reference,
    p_provider_payout_id: payout.id,
    p_provider_status: payout.status,
    p_failure: payout.failure,
    p_amount: payout.amount,
    p_currency: payout.currency,
    p_fund_account_id: payout.fundAccountId,
    p_utr: payout.utr,
  });
  if (error) throw new Error(`apply_payout_event failed (${error.code ?? "unknown"})`);
  return String(data);
}

/** Only called after the route has checked the raw body signature. */
export async function applyVerifiedPayoutEvent(rawBody: string): Promise<string> {
  const payout = parsePayoutWebhook(rawBody);
  if (!payout) return "ignored";
  return recordPayoutEvidence(createAdminClient(), payout);
}
