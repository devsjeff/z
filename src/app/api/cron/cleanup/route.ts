import { NextResponse, type NextRequest } from "next/server";
import { getServerEnv } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import { isAuthorizedCron } from "@/lib/maintenance/cron-auth";
import { runCleanup } from "@/lib/maintenance/cleanup";

export const maxDuration = 60;

/**
 * Weekly cleanup, called by Vercel Cron (see vercel.json) or any scheduler
 * that can send "Authorization: Bearer $CRON_SECRET".
 * Runs as a DRY RUN unless CLEANUP_ALLOW_DESTRUCTIVE=true is set on the server.
 * Add ?dry_run=1 to force a dry run.
 */
export async function GET(request: NextRequest) {
  const env = getServerEnv();
  if (!env.cronSecret || env.cronSecret.length < 32) {
    return NextResponse.json({ error: "CRON_SECRET is not configured (min 32 characters)" }, { status: 503 });
  }
  if (!isAuthorizedCron(request.headers.get("authorization"), env.cronSecret)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const dryRun = !env.cleanupAllowDestructive || request.nextUrl.searchParams.get("dry_run") === "1";
  try {
    const report = await runCleanup(createAdminClient(), {
      dryRun,
      draftRetentionDays: env.cleanupDraftRetentionDays,
      triggeredBy: "cron",
    });
    return NextResponse.json({
      run_id: report.runId,
      dry_run: report.dryRun,
      status: report.status,
      drafts: report.draftsEligible.length,
      draft_files: report.draftAssetObjects,
      notifications: report.notifications,
      orphan_files: report.orphanObjects.length,
      storage_removed: report.storageRemoved,
      failures: report.failures,
    });
  } catch (error) {
    console.error("[cron/cleanup] failed", { message: (error as Error).message });
    return NextResponse.json({ error: "Cleanup failed — see server logs" }, { status: 500 });
  }
}
