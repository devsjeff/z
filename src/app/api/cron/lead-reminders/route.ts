import { NextResponse, type NextRequest } from "next/server";
import { getServerEnv } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import { isAuthorizedCron } from "@/lib/maintenance/cron-auth";

/** Today's calendar date in India, as YYYY-MM-DD. */
function todayInIndia(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

/**
 * Daily enquiry follow-up reminders and the morning summary, called by Vercel
 * Cron (see vercel.json) with "Authorization: Bearer $CRON_SECRET". The
 * database sends each person at most one of each per day, so repeated calls
 * are harmless.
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
  const admin = createAdminClient();
  const { data, error } = await admin.rpc("send_lead_follow_up_reminders", { p_today: today });
  if (error) {
    console.error("[cron/lead-reminders] failed", { code: error.code, message: error.message.slice(0, 300) });
    return NextResponse.json({ error: "Reminders failed — see server logs" }, { status: 500 });
  }
  // Morning summary: founder/managers get what needs them, sales get today's calls.
  // Older databases without the function simply skip it.
  const digest = await admin.rpc("send_daily_digest", { p_today: today });
  if (digest.error) console.error("[cron/lead-reminders] daily digest failed", { code: digest.error.code });
  return NextResponse.json({ date: today, reminders: data ?? 0, digests: digest.error ? 0 : (digest.data ?? 0) });
}
