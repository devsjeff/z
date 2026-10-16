/**
 * Weekly maintenance. Safe by design:
 *  - Dry-run unless explicitly allowed (CLEANUP_ALLOW_DESTRUCTIVE=true AND a non-dry-run call).
 *  - The database decides what is eligible: only abandoned DRAFTS with no
 *    payments, refunds or issues; read notifications past retention.
 *    Completed projects, payments, webhook events and audit logs are never touched.
 *  - Storage objects with no database record are removed only after a grace period.
 *  - Every run is logged in maintenance_runs; repeated runs are harmless.
 * This module takes the service-role client as a parameter so it can be used
 * by both the cron route and the CLI script.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { ASSET_BUCKET } from "@/lib/domain/uploads";

export const RETENTION = {
  /** Default: drafts untouched for 60 days (configurable, minimum 14). */
  draftDays: 60,
  /** Read notifications older than this are deleted. Unread ones are kept. */
  notificationDays: 90,
  /** Uploaded objects with no database record are kept this long first (in-progress uploads). */
  orphanGraceHours: 24,
  /** Upper bound of project folders scanned per run, to keep runs short. */
  maxFoldersScanned: 500,
} as const;

export interface StorageObjectInfo {
  path: string;
  createdAt: string | null;
}

export interface CleanupOptions {
  dryRun: boolean;
  draftRetentionDays: number;
  notificationRetentionDays?: number;
  orphanGraceHours?: number;
  triggeredBy: string;
}

export interface CleanupReport {
  runId: string;
  dryRun: boolean;
  draftsEligible: { id: string; reference: string; title: string; updated_at: string }[];
  draftAssetObjects: number;
  notifications: number;
  orphanObjects: string[];
  storageRemoved: number;
  failures: string[];
  status: "succeeded" | "partial" | "failed";
}

/** Pure: which stored objects are orphans old enough to delete. */
export function findOrphans(objects: StorageObjectInfo[], known: Set<string>, now: Date, graceHours: number): string[] {
  const cutoff = now.getTime() - graceHours * 3_600_000;
  return objects
    .filter((o) => !known.has(o.path))
    .filter((o) => o.createdAt !== null && new Date(o.createdAt).getTime() < cutoff)
    .map((o) => o.path);
}

function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

async function listStoredObjects(admin: SupabaseClient, maxFolders: number): Promise<{ objects: StorageObjectInfo[]; truncated: boolean }> {
  const bucket = admin.storage.from(ASSET_BUCKET);
  const { data: folders, error } = await bucket.list("projects", { limit: maxFolders + 1 });
  if (error) throw new Error(`Could not list storage: ${error.message}`);
  const truncated = (folders ?? []).length > maxFolders;
  const objects: StorageObjectInfo[] = [];
  for (const folder of (folders ?? []).slice(0, maxFolders)) {
    if (!/^[0-9a-f-]{36}$/.test(folder.name)) continue;
    const { data: files } = await bucket.list(`projects/${folder.name}`, { limit: 1000 });
    for (const f of files ?? []) {
      if (f.id) objects.push({ path: `projects/${folder.name}/${f.name}`, createdAt: f.created_at ?? null });
    }
  }
  return { objects, truncated };
}

export async function runCleanup(admin: SupabaseClient, options: CleanupOptions): Promise<CleanupReport> {
  const notificationDays = options.notificationRetentionDays ?? RETENTION.notificationDays;
  const graceHours = options.orphanGraceHours ?? RETENTION.orphanGraceHours;
  const failures: string[] = [];

  const { data, error } = await admin.rpc("run_cleanup", {
    p_dry_run: options.dryRun,
    p_draft_retention_days: options.draftRetentionDays,
    p_notification_retention_days: notificationDays,
    p_triggered_by: options.triggeredBy,
  });
  if (error) throw new Error(`run_cleanup failed: ${error.message}`);
  const db = data as {
    run_id: string;
    drafts: CleanupReport["draftsEligible"];
    asset_paths: string[];
    notifications: number;
  };

  let storageRemoved = 0;
  // Storage objects belonging to drafts the database just deleted.
  if (!options.dryRun) {
    for (const batch of chunk(db.asset_paths, 100)) {
      const { data: removed, error: removeError } = await admin.storage.from(ASSET_BUCKET).remove(batch);
      if (removeError) failures.push(`Draft files: ${removeError.message}`);
      storageRemoved += removed?.length ?? 0;
    }
  }

  // Orphaned uploads (uploaded but never registered, or left behind by a failure).
  let orphanObjects: string[] = [];
  try {
    const { objects, truncated } = await listStoredObjects(admin, RETENTION.maxFoldersScanned);
    if (truncated) failures.push(`Only the first ${RETENTION.maxFoldersScanned} project folders were scanned; the rest will be scanned in later runs.`);
    const known = new Set<string>();
    for (const batch of chunk(objects.map((o) => o.path), 200)) {
      const { data: rows, error: knownError } = await admin.rpc("known_asset_paths", { p_paths: batch });
      if (knownError) throw new Error(knownError.message);
      for (const r of (rows ?? []) as unknown[]) known.add(typeof r === "string" ? r : String((r as Record<string, unknown>).known_asset_paths));
    }
    orphanObjects = findOrphans(objects, known, new Date(), graceHours);
    if (!options.dryRun) {
      for (const batch of chunk(orphanObjects, 100)) {
        const { data: removed, error: removeError } = await admin.storage.from(ASSET_BUCKET).remove(batch);
        if (removeError) failures.push(`Orphan files: ${removeError.message}`);
        storageRemoved += removed?.length ?? 0;
      }
    }
  } catch (err) {
    failures.push(`Orphan scan skipped: ${(err as Error).message}`);
  }

  const status: CleanupReport["status"] = failures.length ? "partial" : "succeeded";
  await admin.rpc("finish_maintenance_run", {
    p_run_id: db.run_id,
    p_status: status,
    p_summary: { orphan_objects: orphanObjects.length, storage_removed: storageRemoved },
    p_error: failures.length ? failures.join(" | ").slice(0, 2000) : null,
  });

  return {
    runId: db.run_id,
    dryRun: options.dryRun,
    draftsEligible: db.drafts,
    draftAssetObjects: db.asset_paths.length,
    notifications: db.notifications,
    orphanObjects,
    storageRemoved,
    failures,
    status,
  };
}
