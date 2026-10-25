import { beforeAll, describe, expect, it } from "vitest";
import { createTestDb, type TestDb } from "./harness";

let t: TestDb;
beforeAll(async () => {
  t = await createTestDb();
});

describe("migrations", () => {
  it("apply cleanly and enable RLS on every public table", async () => {
    const rows = await t.admin<{ relname: string; relrowsecurity: boolean }>(
      `select c.relname, c.relrowsecurity from pg_class c
       join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public' and c.relkind = 'r' order by 1`,
    );
    expect(rows.length).toBeGreaterThanOrEqual(17);
    expect(rows.filter((r) => !r.relrowsecurity).map((r) => r.relname)).toEqual([]);
  });

  it("gives the anon role no table access", async () => {
    const rows = await t.admin<{ table_name: string }>(
      `select table_name from information_schema.role_table_grants
       where grantee = 'anon' and table_schema = 'public'`,
    );
    expect(rows).toEqual([]);
  });

  it("gives authenticated users no direct insert/delete on any table", async () => {
    const rows = await t.admin<{ table_name: string; privilege_type: string }>(
      `select table_name, privilege_type from information_schema.role_table_grants
       where grantee = 'authenticated' and table_schema = 'public'
         and privilege_type in ('INSERT', 'DELETE', 'TRUNCATE')`,
    );
    expect(rows).toEqual([]);
  });

  it("keeps service-only functions away from signed-in users", async () => {
    const serviceOnly = [
      "apply_payment_event",
      "attach_payment_link",
      "create_staff_profile",
      "bootstrap_founder",
      "run_cleanup",
      "begin_refund_processing",
      "record_refund_failure",
      "record_webhook_failure",
      "sync_profile_email",
      "submit_public_lead",
      "create_instant_order",
      "send_lead_follow_up_reminders",
      "send_daily_digest",
      "prepare_booking_after_acceptance",
      "flag_referral_conflict",
      "queue_provider_payout",
      "apply_payout_event",
      "issue_account_status_verification",
      "consume_account_status_verification",
    ];
    for (const fn of serviceOnly) {
      const [row] = await t.admin<{ allowed: boolean }>(
        `select has_function_privilege('authenticated', p.oid, 'execute') as allowed
         from pg_proc p join pg_namespace n on n.oid = p.pronamespace
         where n.nspname = 'public' and p.proname = $1`,
        [fn],
      );
      expect(row, fn).toBeDefined();
      expect(row.allowed, fn).toBe(false);
    }
  });

  it("pins search_path on every SECURITY DEFINER function", async () => {
    const rows = await t.admin<{ proname: string }>(
      `select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname in ('public', 'private') and p.prosecdef
         and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')`,
    );
    expect(rows).toEqual([]);
  });

  it("keeps account status verification challenges private", async () => {
    const [{ enabled }] = await t.admin<{ enabled: boolean }>(
      `select c.relrowsecurity as enabled from pg_class c
       join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'private' and c.relname = 'account_status_verifications'`,
    );
    expect(enabled).toBe(true);
    const grants = await t.admin<{ grantee: string; privilege_type: string }>(
      `select grantee, privilege_type from information_schema.role_table_grants
       where table_schema = 'private' and table_name = 'account_status_verifications'
         and grantee in ('anon', 'authenticated')`,
    );
    expect(grants).toEqual([]);
  });
});
