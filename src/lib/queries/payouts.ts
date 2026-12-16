import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { isMissingSchema } from "@/components/db-update-notice";
import type { DestinationStatus } from "@/lib/domain/upi";
import { DEFAULT_PAYOUT_SETTINGS, settingNumber, type PayoutSettings } from "@/lib/domain/payout-rules";

/**
 * The signed-in person's payout destination status. "missing" when no UPI ID
 * is saved. Returns null when the payout tables do not exist yet (older
 * database): nothing is blocked then.
 */
export const getMyUpiStatus = cache(async (userId: string): Promise<DestinationStatus | null> => {
  const supabase = await createClient();
  const { data, error } = await supabase.from("payout_accounts").select("upi_id, status").eq("profile_id", userId).maybeSingle();
  if (error) return isMissingSchema(error) ? null : "missing";
  const row = data as { upi_id: string | null; status: DestinationStatus } | null;
  return row?.upi_id ? row.status : "missing";
});

/** The founder's payout settings, with safe defaults. Staff can read them. */
export const getPayoutSettings = cache(async (): Promise<PayoutSettings> => {
  const supabase = await createClient();
  const { data } = await supabase.from("app_settings").select("key, value").in("key", ["payout_hold_days", "payout_min_amount", "payout_upi_cooling_hours"]);
  const byKey = new Map((data ?? []).map((r) => [r.key as string, r.value as unknown]));
  return {
    holdDays: settingNumber(byKey.get("payout_hold_days"), DEFAULT_PAYOUT_SETTINGS.holdDays),
    minAmount: settingNumber(byKey.get("payout_min_amount"), DEFAULT_PAYOUT_SETTINGS.minAmount),
    coolingHours: settingNumber(byKey.get("payout_upi_cooling_hours"), DEFAULT_PAYOUT_SETTINGS.coolingHours),
  };
});

/** People who are ready to be paid now: money past the refund window, enough to pay out, a usable UPI ID, and no payout already open. */
export const getReadyPayoutCount = cache(async (selfId: string): Promise<number> => {
  const supabase = await createClient();
  const [{ data, error }, settings] = await Promise.all([supabase.rpc("get_payout_balances"), getPayoutSettings()]);
  if (error) return 0;
  return ((data ?? []) as { beneficiary_id: string; ready: number | string; in_payout: number | string; hold_reason: string | null }[]).filter(
    (r) => r.beneficiary_id !== selfId && Number(r.ready) >= Math.max(1, settings.minAmount) && Number(r.in_payout) === 0 && !r.hold_reason,
  ).length;
});
