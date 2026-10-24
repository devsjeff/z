import { NextResponse, type NextRequest } from "next/server";
import { getServerEnv, isSupabaseConfigured } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import { isAuthorizedCron } from "@/lib/maintenance/cron-auth";
import { ASSET_BUCKET } from "@/lib/domain/uploads";

/**
 * GET /api/health            → liveness only: {"status":"ok"} (public, reveals nothing).
 * GET /api/health + Bearer   → readiness: database, storage bucket and config checks.
 *                              Requires "Authorization: Bearer <CRON_SECRET>".
 */
export async function GET(request: NextRequest) {
  const env = getServerEnv();
  if (!isAuthorizedCron(request.headers.get("authorization"), env.cronSecret)) {
    return NextResponse.json({ status: "ok", time: new Date().toISOString() }, { headers: { "Cache-Control": "no-store" } });
  }

  const checks: Record<string, "ok" | "missing" | "error" | string> = {
    supabase_config: isSupabaseConfigured() && env.supabaseSecretKey ? "ok" : "missing",
    payments_mode: env.paymentsMode,
    razorpay_keys: env.razorpayKeyId && env.razorpayKeySecret ? "ok" : "missing",
    razorpay_webhook_secret: env.razorpayWebhookSecret ? "ok" : "missing",
    cleanup_destructive: env.cleanupAllowDestructive ? "enabled" : "dry-run",
    account_status_email: process.env.RESEND_API_KEY && process.env.RESEND_FROM_EMAIL ? "ok" : "missing",
  };
  let healthy = checks.supabase_config === "ok";
  if (healthy) {
    try {
      const admin = createAdminClient();
      const db = await admin.from("app_settings").select("key").limit(1);
      checks.database = db.error ? "error" : "ok";
      const bucket = await admin.storage.getBucket(ASSET_BUCKET);
      checks.storage_bucket = bucket.error ? "error" : bucket.data?.public ? "error: bucket is public" : "ok";
      const failed = await admin.from("payment_webhook_events").select("id", { count: "exact", head: true }).eq("status", "failed");
      checks.failed_webhook_events = String(failed.count ?? 0);
      healthy = checks.database === "ok" && checks.storage_bucket === "ok";
    } catch {
      checks.database = "error";
      healthy = false;
    }
  }
  return NextResponse.json(
    { status: healthy ? "ok" : "degraded", time: new Date().toISOString(), checks },
    { status: healthy ? 200 : 503, headers: { "Cache-Control": "no-store" } },
  );
}
