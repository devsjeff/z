import { beforeAll, describe, expect, it } from "vitest";
import { createTestDb, expectDbError, type TestDb } from "./harness";

let t: TestDb;
let founder: string, manager: string, sales: string, dev: string, client: string;

/** An invited account that has not signed in yet; last invitation sent `minutesAgo` minutes ago. */
async function invited(role: string, minutesAgo = 10) {
  const id = await t.createStaff(role as never);
  await t.admin("update public.profiles set last_invited_at = now() - make_interval(mins => $2) where id = $1", [id, minutesAgo]);
  return id;
}

async function signIn(id: string) {
  await t.admin("update auth.users set last_sign_in_at = now() where id = $1", [id]);
}

async function profile(id: string) {
  const [row] = await t.admin<{ is_active: boolean; invite_revoked_at: string | null; deactivated_at: string | null; last_invited_at: string | null; email: string }>(
    "select is_active, invite_revoked_at, deactivated_at, last_invited_at, email from public.profiles where id = $1",
    [id],
  );
  return row;
}

async function audits(id: string, action: string) {
  return t.admin<{ actor_id: string; metadata: Record<string, unknown> }>(
    "select actor_id, metadata from public.audit_logs where entity_id = $1 and action = $2",
    [id, action],
  );
}

beforeAll(async () => {
  t = await createTestDb();
  founder = await t.createStaff("founder");
  manager = await t.createStaff("manager");
  sales = await t.createStaff("sales");
  dev = await t.createStaff("developer");
  client = await t.createStaff("client" as never);
  for (const id of [founder, manager, sales, dev, client]) await signIn(id);
});

describe("duplicate invitations", () => {
  it("allows a new email for roles the caller may manage", async () => {
    const res = await t.rpc<{ email: string }>(manager, "assert_can_create_account", { p_target_role: "developer", p_email: "  New.Person@Example.test " });
    expect(res.email).toBe("new.person@example.test");
    await t.rpc(founder, "assert_can_create_account", { p_target_role: "manager", p_email: "boss@example.test" });
  });

  it("refuses an email that already has a pending invitation, case-insensitively", async () => {
    const pending = await invited("sales");
    const { email } = await profile(pending);
    await expectDbError(t.rpc(manager, "assert_can_create_account", { p_target_role: "sales", p_email: email.toUpperCase() }), /pending invitation/);
  });

  it("refuses accepted, deactivated and revoked accounts with a matching hint", async () => {
    const { email: acceptedEmail } = await profile(dev);
    await expectDbError(t.rpc(founder, "assert_can_create_account", { p_target_role: "developer", p_email: acceptedEmail }), /already exists/);

    const paused = await t.createStaff("developer", "Paused Dev", false);
    await expectDbError(t.rpc(founder, "assert_can_create_account", { p_target_role: "developer", p_email: (await profile(paused)).email }), /deactivated account/);

    const revoked = await invited("developer");
    await expectDbError(t.rpc(manager, "revoke_account_invitation", { p_user_id: revoked }), /only the founder can revoke/i);
    await t.rpc(founder, "revoke_account_invitation", { p_user_id: revoked });
    await expectDbError(t.rpc(founder, "assert_can_create_account", { p_target_role: "developer", p_email: (await profile(revoked)).email }), /was revoked/);
  });

  it("refuses an email already registered in Auth without a profile", async () => {
    await t.admin("insert into auth.users (id, email) values ($1, 'orphan@example.test')", [crypto.randomUUID()]);
    await expectDbError(t.rpc(founder, "assert_can_create_account", { p_target_role: "sales", p_email: "orphan@example.test" }), /Supabase Auth/);
  });

  it("keeps the role hierarchy and blocks non-managers", async () => {
    for (const role of ["manager", "founder"]) {
      await expectDbError(t.rpc(manager, "assert_can_create_account", { p_target_role: role, p_email: "x1@example.test" }), /cannot create or assign/);
    }
    for (const who of [sales, dev, client]) {
      await expectDbError(t.rpc(who, "assert_can_create_account", { p_target_role: "sales", p_email: "x2@example.test" }), /Only the founder or a manager/);
    }
    await expectDbError(t.rpc(founder, "assert_can_create_account", { p_target_role: "sales", p_email: "not-an-email" }), /valid email/);
  });
});

describe("resend invitation", () => {
  it("lets a manager resend to a developer who never signed in, and audits it", async () => {
    const id = await invited("developer", 120);
    const before = await profile(id);
    await t.rpc(manager, "assert_can_resend_invitation", { p_user_id: id });
    await t.rpc(manager, "record_invitation_resent", { p_user_id: id });
    const after = await profile(id);
    expect(new Date(after.last_invited_at!).getTime()).toBeGreaterThan(new Date(before.last_invited_at!).getTime());
    const [log] = await audits(id, "account.invitation_resent");
    expect(log.actor_id).toBe(manager);
    expect(log.metadata).toMatchObject({ role: "developer" });
  });

  it("enforces a short cooldown against repeated sends", async () => {
    const id = await invited("sales", 0);
    await expectDbError(t.rpc(founder, "assert_can_resend_invitation", { p_user_id: id }), /less than a minute/);
    await expectDbError(t.rpc(founder, "record_invitation_resent", { p_user_id: id }), /less than a minute/);
  });

  it("refuses accounts that already signed in, deactivated accounts and yourself", async () => {
    await expectDbError(t.rpc(manager, "assert_can_resend_invitation", { p_user_id: dev }), /already accepted/);
    const paused = await t.createStaff("sales", "Paused Sales", false);
    await expectDbError(t.rpc(manager, "assert_can_resend_invitation", { p_user_id: paused }), /deactivated/);
    await expectDbError(t.rpc(founder, "assert_can_resend_invitation", { p_user_id: founder }), /yourself/);
  });

  it("never lets a manager resend to founder or manager accounts, nor other roles resend at all", async () => {
    const pendingManager = await invited("manager", 120);
    const pendingFounder = await invited("founder", 120);
    await expectDbError(t.rpc(manager, "assert_can_resend_invitation", { p_user_id: pendingManager }), /cannot manage a manager/);
    await expectDbError(t.rpc(manager, "record_invitation_resent", { p_user_id: pendingFounder }), /cannot manage a founder/);
    await t.rpc(founder, "record_invitation_resent", { p_user_id: pendingManager });

    const target = await invited("client", 120);
    for (const who of [sales, dev, client]) {
      await expectDbError(t.rpc(who, "record_invitation_resent", { p_user_id: target }), /Only the founder or a manager/);
    }
  });
});

describe("revoke invitation", () => {
  it("allows a manager to revoke sales invitations only", async () => {
    const pendingSales = await invited("sales");
    const result = await t.rpc<{ role: string }>(manager, "revoke_account_invitation", { p_user_id: pendingSales });
    expect(result.role).toBe("sales");
    expect((await profile(pendingSales)).is_active).toBe(false);
    const pendingDeveloper = await invited("developer");
    await expectDbError(t.rpc(manager, "revoke_account_invitation", { p_user_id: pendingDeveloper }), /only the founder can revoke/i);
    expect((await profile(pendingDeveloper)).is_active).toBe(true);
  });

  it("deactivates a never-signed-in account, marks it revoked and audits it", async () => {
    const id = await invited("client");
    await expectDbError(t.rpc(manager, "revoke_account_invitation", { p_user_id: id }), /only the founder can revoke/i);
    const res = await t.rpc<{ email: string }>(founder, "revoke_account_invitation", { p_user_id: id });
    const row = await profile(id);
    expect(res.email).toBe(row.email);
    expect(row.is_active).toBe(false);
    expect(row.invite_revoked_at).not.toBeNull();
    expect(row.deactivated_at).not.toBeNull();
    const [log] = await audits(id, "account.invitation_revoked");
    expect(log.actor_id).toBe(founder);

    // A revoked account cannot be resent or revoked again…
    await expectDbError(t.rpc(founder, "assert_can_resend_invitation", { p_user_id: id }), /was revoked/);
    await expectDbError(t.rpc(founder, "revoke_account_invitation", { p_user_id: id }), /already deactivated/);
    // …until it is reactivated, which clears the revocation.
    await t.rpc(founder, "admin_update_staff", { p_user_id: id, p_role: "client", p_is_active: true, p_full_name: "Back Again", p_phone: "+91 98765 43210" });
    expect((await profile(id)).invite_revoked_at).toBeNull();
    await t.admin("update public.profiles set last_invited_at = now() - interval '2 hours' where id = $1", [id]);
    await t.rpc(founder, "assert_can_resend_invitation", { p_user_id: id });
  });

  it("refuses accounts that already accepted (deactivate them instead)", async () => {
    await expectDbError(t.rpc(founder, "revoke_account_invitation", { p_user_id: sales }), /already accepted/);
    expect((await profile(sales)).is_active).toBe(true);
  });

  it("lets the founder revoke a manager invite but never a manager revoking founder/manager invites", async () => {
    const pendingManager = await invited("manager");
    const pendingFounder = await invited("founder");
    await expectDbError(t.rpc(manager, "revoke_account_invitation", { p_user_id: pendingManager }), /cannot manage a manager/);
    await expectDbError(t.rpc(manager, "revoke_account_invitation", { p_user_id: pendingFounder }), /cannot manage a founder/);
    expect((await profile(pendingManager)).is_active).toBe(true);
    await t.rpc(founder, "revoke_account_invitation", { p_user_id: pendingManager });
    await t.rpc(founder, "revoke_account_invitation", { p_user_id: pendingFounder });
    expect((await profile(pendingFounder)).is_active).toBe(false);
  });

  it("keeps founder blocks: a founder's revoke is founder-only to undo, and managers cannot act on blocked accounts", async () => {
    const byFounder = await invited("developer");
    await t.rpc(founder, "revoke_account_invitation", { p_user_id: byFounder });
    const [row] = await t.admin<{ blocked_by_founder: boolean }>("select blocked_by_founder from public.profiles where id = $1", [byFounder]);
    expect(row.blocked_by_founder).toBe(true);
    await expectDbError(t.rpc(manager, "assert_can_resend_invitation", { p_user_id: byFounder }), /blocked by the founder/);

    const byManager = await invited("sales");
    await t.rpc(manager, "revoke_account_invitation", { p_user_id: byManager });
    const [m] = await t.admin<{ blocked_by_founder: boolean }>("select blocked_by_founder from public.profiles where id = $1", [byManager]);
    expect(m.blocked_by_founder).toBe(false);

    // An active but founder-blocked invite cannot be resent or revoked by a manager.
    const blocked = await invited("sales", 120);
    await t.admin("update public.profiles set blocked_by_founder = true where id = $1", [blocked]);
    await expectDbError(t.rpc(manager, "record_invitation_resent", { p_user_id: blocked }), /blocked by the founder/);
    await expectDbError(t.rpc(manager, "revoke_account_invitation", { p_user_id: blocked }), /blocked by the founder/);
    await t.rpc(founder, "record_invitation_resent", { p_user_id: blocked });
  });

  it("refuses non-managers and self-revocation", async () => {
    const target = await invited("developer");
    for (const who of [sales, dev, client]) {
      await expectDbError(t.rpc(who, "revoke_account_invitation", { p_user_id: target }), /Only the founder or a manager/);
    }
    await expectDbError(t.rpc(manager, "revoke_account_invitation", { p_user_id: manager }), /your own account/);
    expect((await profile(target)).is_active).toBe(true);
  });

  it("does not let signed-in users set the revoked flag directly", async () => {
    await expectDbError(t.query(dev, "update public.profiles set invite_revoked_at = now() where id = $1", [dev]), /permission denied/);
  });
});
