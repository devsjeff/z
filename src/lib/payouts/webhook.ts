import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { normalizeProviderPayoutStatus } from "@/lib/domain/earnings";
import { parsePayoutWebhook } from "./parse";

export { isPayoutEvent } from "./parse";

/** Apply a signature-verified RazorpayX payout webhook. Returns the outcome. */
export async function applyVerifiedPayoutEvent(rawBody: string): Promise<string> {
  const payout = parsePayoutWebhook(rawBody);
  if (!payout) return "ignored";
  // Unknown statuses go through unchanged: the database keeps the payout as it is and flags it for a check.
  const status = normalizeProviderPayoutStatus(payout.status) ?? payout.status;
  const { data, error } = await createAdminClient().rpc("apply_payout_event", {
    p_reference: payout.reference,
    p_provider_payout_id: payout.id,
    p_provider_status: status,
    p_failure: payout.failure,
  });
  if (error) throw new Error(`apply_payout_event failed (${error.code ?? "unknown"})`);
  return String(data);
}
