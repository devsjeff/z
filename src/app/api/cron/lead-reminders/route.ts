import { NextResponse, type NextRequest } from "next/server";
import { getServerEnv } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import { isAuthorizedCron } from "@/lib/maintenance/cron-auth";

/** Today's calendar date in India, as YYYY-MM-DD. */
function todayInIndia(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

/**
 * Daily enquiry follow-up reminders, called by Vercel Cron (see vercel.json)
 * with "Authorization: Bearer $CRON_SECRET". The database sends each owner one
 * notification per enquiry per day, so repeated calls are harmless.
 */
export async function GET(request: NextRequest) {
  const env = getServerEnv();
  if (!env.cronSecret || env.cronSecret.length < 32) {
    return NextResponse.json({ error: "CRON_SECRET is not configured (min 32 characters)" }, { status: 503 });
  }
  if (!isAuthorizedCron(request.headers.get("authorization"), env.cronSecret)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const today = todayInIndia();
  const { data, error } = await createAdminClient().rpc("send_lead_follow_up_reminders", { p_today: today });
  if (error) {
    console.error("[cron/lead-reminders] failed", { code: error.code, message: error.message.slice(0, 300) });
    return NextResponse.json({ error: "Reminders failed — see server logs" }, { status: 500 });
  }
  return NextResponse.json({ date: today, reminders: data ?? 0 });
}
