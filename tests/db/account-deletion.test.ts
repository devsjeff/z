import { beforeAll, describe, expect, it } from "vitest";
import { createTestDb, expectDbError, type TestDb } from "./harness";

let t: TestDb;
let founder: string;
let manager: string;

beforeAll(async () => {
  t = await createTestDb();
  founder = await t.createStaff("founder");
  manager = await t.createStaff("manager");
});

describe("permanent account deletion", () => {
  it("allows a manager to prepare deletion only for revoked sales accounts", async () => {
    const sales = await t.createStaff("sales", "Revoked sales", false);
    const result = await t.rpc<{ role: string; email: string }>(manager, "assert_staff_account_deletable", { p_user_id: sales });
    expect(result.role).toBe("sales");

    const developer = await t.createStaff("developer", "Revoked developer", false);
    await expectDbError(t.rpc(manager, "assert_staff_account_deletable", { p_user_id: developer }), /managers may permanently delete.*sales/i);
  });

  it("requires deactivation and protects founder accounts and self-deletion", async () => {
    const active = await t.createStaff("sales");
    await expectDbError(t.rpc(founder, "assert_staff_account_deletable", { p_user_id: active }), /deactivate or revoke/i);
    await expectDbError(t.rpc(founder, "assert_staff_account_deletable", { p_user_id: founder }), /cannot delete your own/i);

    const secondFounder = await t.createStaff("founder", "Another founder", false);
    await expectDbError(t.rpc(founder, "assert_staff_account_deletable", { p_user_id: secondFounder }), /founder accounts are protected/i);
  });

  it("refuses accounts referenced by immutable audit history", async () => {
    const sales = await t.createStaff("sales", "Audited sales", false);
    await t.admin("insert into public.audit_logs (actor_id, action, entity_type, entity_id) values ($1, 'test.event', 'test', gen_random_uuid())", [sales]);
    await expectDbError(t.rpc(founder, "assert_staff_account_deletable", { p_user_id: sales }), /linked to .*audit history/i);
  });

  it("removes a clean profile through Auth deletion and records the completed deletion", async () => {
    const sales = await t.createStaff("sales", "Clean sales", false);
    const snapshot = await t.rpc<{ role: "sales"; email: string }>(founder, "assert_staff_account_deletable", { p_user_id: sales });

    // Supabase Auth uses this FK cascade, so Auth and profile removal share one DB transaction.
    await t.admin("delete from auth.users where id = $1", [sales]);
    const profiles = await t.admin("select id from public.profiles where id = $1", [sales]);
    expect(profiles).toHaveLength(0);

    await t.rpc(founder, "record_staff_account_deleted", { p_user_id: sales, p_role: snapshot.role, p_email: snapshot.email });
    const logs = await t.admin<{ action: string; actor_id: string }>("select action, actor_id from public.audit_logs where entity_id = $1", [sales]);
    expect(logs).toContainEqual({ action: "account.permanently_deleted", actor_id: founder });
  });

  it("prevents managers from forging a deletion audit entry for another role", async () => {
    const developer = await t.createStaff("developer", "Deleted developer", false);
    await t.admin("delete from auth.users where id = $1", [developer]);
    await expectDbError(
      t.rpc(manager, "record_staff_account_deleted", { p_user_id: developer, p_role: "developer", p_email: "dev@example.test" }),
      /cannot record deletion/i,
    );
  });
});
