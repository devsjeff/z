import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import type { DailyCheck } from "@/lib/domain/daily-check";

/** Today's and yesterday's numbers for the founder/manager check (null before the database update). */
export const getDailyCheck = cache(async (): Promise<DailyCheck | null> => {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_daily_check");
  if (error || !data) return null;
  return data as DailyCheck;
});
