import "server-only";
import { cookies } from "next/headers";
import { createAdminClient } from "@/lib/supabase/admin";
import { REFERRAL_CONFLICT_COOKIE, REFERRAL_COOKIE, verifyReferral } from "@/lib/referral-token";

/** The visitor's verified referral (first valid link) and any later conflicting link. */
export async function readReferral(): Promise<{ code: string | null; conflict: string | null }> {
  const jar = await cookies();
  const code = await verifyReferral(jar.get(REFERRAL_COOKIE)?.value);
  const conflict = await verifyReferral(jar.get(REFERRAL_CONFLICT_COOKIE)?.value);
  return { code, conflict: conflict && conflict !== code ? conflict : null };
}

/** After an enquiry is saved: queue a review if the visitor also opened another agent's link. */
export async function flagReferralConflict(leadReference: string | null, conflict: string | null): Promise<void> {
  if (!leadReference || !conflict) return;
  const { error } = await createAdminClient().rpc("flag_referral_conflict", { p_lead_reference: leadReference, p_other_code: conflict });
  // Never block the customer's enquiry because of the review queue.
  if (error && error.code !== "PGRST202") console.error("[referral] could not flag conflict", { code: error.code });
}
