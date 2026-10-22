import { NextResponse, type NextRequest } from "next/server";
import { getServerEnv } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import { isAuthorizedCron } from "@/lib/maintenance/cron-auth";
import { runPayoutJob } from "@/lib/payouts/automatic";

export const maxDuration = 60;

/**
 * Automatic staff payouts, called by Vercel Cron (see vercel.json) with
 * "Authorization: Bearer $CRON_SECRET". Does nothing unless PAYOUTS_MODE=razorpayx,
 * the founder switched automatic payouts on and they are not paused.
 * Reconciles unfinished RazorpayX payouts first; repeated calls are safe.
 */
export async function GET(request: NextRequest) {
  const env = getServerEnv();
  if (!env.cronSecret || env.cronSecret.length < 32) {
    return NextResponse.json({ error: "CRON_SECRET is not configured (min 32 characters)" }, { status: 503 });
  }
  if (!isAuthorizedCron(request.headers.get("authorization"), env.cronSecret)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    return NextResponse.json(await runPayoutJob(createAdminClient()));
  } catch (error) {
    console.error("[cron/payouts] failed", { message: (error as Error).message.slice(0, 300) });
    return NextResponse.json({ error: "Payout run failed — see server logs" }, { status: 500 });
  }
}
