import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import type { DailyCheck } from "@/lib/domain/daily-check";
import { getReadyPayoutCount } from "@/lib/queries/payouts";

/** Today's and yesterday's numbers for the founder/manager check (null before the database update). */
export const getDailyCheck = cache(async (selfId: string): Promise<DailyCheck | null> => {
  const supabase = await createClient();
  const [{ data, error }, payoutsReady] = await Promise.all([supabase.rpc("get_daily_check"), getReadyPayoutCount(selfId)]);
  if (error || !data) return null;
  return { ...(data as DailyCheck), payoutsReady };
});
