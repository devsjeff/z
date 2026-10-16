/**
 * Run maintenance manually.
 *   npm run cleanup                 → dry run: reports what WOULD be removed, deletes nothing
 *   npm run cleanup -- --execute    → really deletes, only if CLEANUP_ALLOW_DESTRUCTIVE=true
 */
import { adminClient, flag } from "./_shared";
import { runCleanup, RETENTION } from "@/lib/maintenance/cleanup";

async function main() {
  const execute = flag("execute");
  if (execute && process.env.CLEANUP_ALLOW_DESTRUCTIVE !== "true") {
    console.error("✖ --execute requires CLEANUP_ALLOW_DESTRUCTIVE=true in the environment. Nothing was changed.");
    process.exit(1);
  }
  const days = Math.max(14, Number.parseInt(process.env.CLEANUP_DRAFT_RETENTION_DAYS ?? "", 10) || RETENTION.draftDays);
  const report = await runCleanup(adminClient(), { dryRun: !execute, draftRetentionDays: days, triggeredBy: "cli" });

  console.log(`\n${report.dryRun ? "DRY RUN — nothing deleted" : "LIVE RUN"} · run ${report.runId} · ${report.status}`);
  console.log(`Draft retention: ${days} days · notification retention: ${RETENTION.notificationDays} days · orphan grace: ${RETENTION.orphanGraceHours} h\n`);
  console.log(`Abandoned drafts:        ${report.draftsEligible.length}`);
  for (const d of report.draftsEligible) console.log(`  - ${d.reference}  ${d.title}  (last edited ${d.updated_at.slice(0, 10)})`);
  console.log(`Files of those drafts:   ${report.draftAssetObjects}`);
  console.log(`Old read notifications:  ${report.notifications}`);
  console.log(`Orphaned uploads:        ${report.orphanObjects.length}`);
  if (!report.dryRun) console.log(`Storage objects removed: ${report.storageRemoved}`);
  for (const f of report.failures) console.log(`! ${f}`);
  console.log("\nCompleted projects, payments, refunds, webhook events and audit logs are never touched.\n");
  if (report.status !== "succeeded") process.exitCode = 2;
}

main().catch((err) => {
  console.error("✖", err instanceof Error ? err.message : err);
  process.exit(1);
});
