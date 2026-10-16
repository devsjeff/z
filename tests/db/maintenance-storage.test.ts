import { beforeAll, describe, expect, it } from "vitest";
import { createTestDb, expectDbError, intakePayload, type TestDb } from "./harness";

let t: TestDb;
let founder: string, manager: string, sales: string, otherSales: string, dev: string;

beforeAll(async () => {
  t = await createTestDb();
  founder = await t.createStaff("founder");
  manager = await t.createStaff("manager");
  sales = await t.createStaff("sales");
  otherSales = await t.createStaff("sales");
  dev = await t.createStaff("developer");
});

async function draft(owner = sales) {
  return t.rpc<string>(owner, "save_project_draft", { p_project_id: null, ...intakePayload() });
}

const cleanupArgs = (dryRun: boolean) => ({
  p_dry_run: dryRun,
  p_draft_retention_days: 30,
  p_notification_retention_days: 90,
  p_triggered_by: "test",
});

describe("cleanup", () => {
  it("only removes stale drafts and keeps completed projects and payment records", async () => {
    // Stale draft (eligible)
    const stale = await draft();
    const assetPath = `projects/${stale}/${crypto.randomUUID()}.png`;
    await t.rpc(sales, "register_project_asset", {
      p_project_id: stale, p_kind: "logo", p_storage_path: assetPath, p_original_name: "logo.png", p_mime_type: "image/png", p_size_bytes: 100,
    });
    // Recent draft (not eligible)
    const recent = await draft();
    // Completed project with a paid payment, also made "old"
    const done = await draft();
    await t.rpc(sales, "submit_project", { p_project_id: done });
    await t.rpc(manager, "assign_project", { p_project_id: done, p_developer_id: dev });
    const payId = await t.rpc<string>(manager, "request_payment", {
      p_project_id: done, p_kind: "final", p_amount: 1000, p_currency: "INR", p_description: "", p_notify_customer: false,
    });
    await t.admin("update projects set status = 'completed' where id = $1", [done]);
    // Bypass the updated_at trigger to simulate old records.
    await t.admin("set session_replication_role = replica");
    await t.admin("update projects set updated_at = now() - interval '400 days' where id = any($1)", [[stale, done]]);
    await t.admin("set session_replication_role = default");

    const dry = await t.rpc<{ drafts: { id: string }[]; asset_paths: string[] }>("service", "run_cleanup", cleanupArgs(true));
    expect(dry.drafts.map((d) => d.id)).toEqual([stale]);
    expect(dry.asset_paths).toEqual([assetPath]);
    // Dry run deletes nothing.
    expect(await t.admin("select id from projects where id = $1", [stale])).toHaveLength(1);

    const real = await t.rpc<{ drafts: { id: string }[] }>("service", "run_cleanup", cleanupArgs(false));
    expect(real.drafts.map((d) => d.id)).toEqual([stale]);
    expect(await t.admin("select id from projects where id = $1", [stale])).toEqual([]);
    expect(await t.admin("select id from project_assets where storage_path = $1", [assetPath])).toEqual([]);
    expect(await t.admin("select id from projects where id = any($1)", [[recent, done]])).toHaveLength(2);
    expect(await t.admin("select id from payments where id = $1", [payId])).toHaveLength(1);

    // Repeat runs are safe and find nothing new.
    const again = await t.rpc<{ drafts: unknown[] }>("service", "run_cleanup", cleanupArgs(false));
    expect(again.drafts).toEqual([]);

    const runs = await t.query(founder, "select dry_run from maintenance_runs order by started_at");
    expect(runs).toHaveLength(3);
    expect((await t.admin("select id from audit_logs where action = 'maintenance.cleanup'")).length).toBe(2);
  });

  it("refuses unsafe retention settings", async () => {
    await expectDbError(
      t.rpc("service", "run_cleanup", { ...cleanupArgs(true), p_draft_retention_days: 1 }),
      /at least 14 days/,
    );
  });
});

describe("file storage access", () => {
  it("lets only project members read asset objects", async () => {
    const id = await draft(sales);
    const objectPath = `projects/${id}/${crypto.randomUUID()}.jpg`;
    await t.admin("insert into storage.objects (bucket_id, name) values ('project-assets', $1)", [objectPath]);

    const visible = (who: string) => t.query(who, "select name from storage.objects where name = $1", [objectPath]);
    expect(await visible(sales)).toHaveLength(1);
    expect(await visible(manager)).toHaveLength(1);
    expect(await visible(otherSales)).toEqual([]);
    expect(await visible(dev)).toEqual([]);
  });

  it("stores the bucket as private with type and size limits", async () => {
    const [bucket] = await t.admin<{ public: boolean; file_size_limit: string; allowed_mime_types: string[] }>(
      "select public, file_size_limit::text, allowed_mime_types from storage.buckets where id = 'project-assets'",
    );
    expect(bucket.public).toBe(false);
    expect(bucket.file_size_limit).toBe("10485760");
    expect(bucket.allowed_mime_types).not.toContain("image/svg+xml");
  });

  it("rejects asset registration outside the project's folder or by unrelated staff", async () => {
    const id = await draft(sales);
    const other = await draft(otherSales);
    await expectDbError(
      t.rpc(sales, "register_project_asset", {
        p_project_id: id, p_kind: "logo", p_storage_path: `projects/${other}/${crypto.randomUUID()}.png`,
        p_original_name: "x.png", p_mime_type: "image/png", p_size_bytes: 10,
      }),
      /Invalid file location/,
    );
    await expectDbError(
      t.rpc(otherSales, "register_project_asset", {
        p_project_id: id, p_kind: "logo", p_storage_path: `projects/${id}/${crypto.randomUUID()}.png`,
        p_original_name: "x.png", p_mime_type: "image/png", p_size_bytes: 10,
      }),
      /not found/,
    );
    await expectDbError(
      t.rpc(sales, "register_project_asset", {
        p_project_id: id, p_kind: "logo", p_storage_path: `projects/${id}/${crypto.randomUUID()}.exe`,
        p_original_name: "x.exe", p_mime_type: "application/x-msdownload", p_size_bytes: 10,
      }),
      /check constraint/,
    );
  });
});
