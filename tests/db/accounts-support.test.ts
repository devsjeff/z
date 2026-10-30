import { beforeAll, describe, expect, it } from "vitest";
import { createTestDb, expectDbError, intakePayload, payProject, type TestDb } from "./harness";

let t: TestDb;
let founder: string, manager: string, otherManager: string, sales: string, dev: string, otherDev: string, client: string, otherClient: string;
let projectId: string, otherProjectId: string;

beforeAll(async () => {
  t = await createTestDb({ salesHandoffGate: false });
  founder = await t.createStaff("founder");
  manager = await t.createStaff("manager");
  otherManager = await t.createStaff("manager");
  sales = await t.createStaff("sales");
  dev = await t.createStaff("developer");
  otherDev = await t.createStaff("developer");
  client = await t.createStaff("client" as never, "Client One");
  otherClient = await t.createStaff("client" as never, "Client Two");

  projectId = await t.rpc<string>(sales, "save_project_draft", { p_project_id: null, ...intakePayload({ project: { budget_estimate: 9999900 } }) });
  await t.rpc(sales, "submit_project", { p_project_id: projectId });
  await payProject(t, projectId, manager, founder);
  await t.rpc(manager, "assign_project", { p_project_id: projectId, p_developer_id: dev });
  otherProjectId = await t.rpc<string>(sales, "save_project_draft", { p_project_id: null, ...intakePayload() });
  await t.rpc(sales, "submit_project", { p_project_id: otherProjectId });
});

describe("account hierarchy", () => {
  it("lets the founder manage every role and a manager only developer, sales and client accounts", async () => {
    for (const role of ["founder", "manager", "sales", "developer", "client"]) {
      await t.rpc(founder, "assert_can_manage_account", { p_target_role: role, p_user_id: null });
    }
    for (const role of ["sales", "developer", "client"]) {
      await t.rpc(manager, "assert_can_manage_account", { p_target_role: role, p_user_id: null });
    }
    for (const role of ["manager", "founder"]) {
      await expectDbError(t.rpc(manager, "assert_can_manage_account", { p_target_role: role, p_user_id: null }), /cannot create or assign/);
    }
    await expectDbError(t.rpc(manager, "assert_can_manage_account", { p_target_role: null, p_user_id: founder }), /cannot manage a founder/);
    await expectDbError(t.rpc(manager, "assert_can_manage_account", { p_target_role: null, p_user_id: otherManager }), /cannot manage a manager/);
    const ok = await t.rpc<{ target_role: string }>(manager, "assert_can_manage_account", { p_target_role: null, p_user_id: dev });
    expect(ok.target_role).toBe("developer");
    for (const who of [sales, dev, client]) {
      await expectDbError(t.rpc(who, "assert_can_manage_account", { p_target_role: "sales", p_user_id: null }), /Only the founder or a manager/);
    }
  });

  it("lets a manager edit developer accounts but not promote them or touch managers", async () => {
    await t.rpc(manager, "admin_update_staff", { p_user_id: otherDev, p_role: "sales", p_is_active: true, p_full_name: "Moved To Sales", p_phone: "+91 98765 00001", p_city: "Indore", p_district: "Indore" });
    await t.rpc(manager, "admin_update_staff", { p_user_id: otherDev, p_role: "developer", p_is_active: true, p_full_name: "Back To Dev", p_phone: null });
    await expectDbError(
      t.rpc(manager, "admin_update_staff", { p_user_id: otherDev, p_role: "manager", p_is_active: true, p_full_name: "x", p_phone: null }),
      /cannot manage this account/,
    );
    await expectDbError(
      t.rpc(manager, "admin_update_staff", { p_user_id: otherManager, p_role: "manager", p_is_active: false, p_full_name: "x", p_phone: null }),
      /cannot manage this account/,
    );
    await expectDbError(
      t.rpc(manager, "admin_update_staff", { p_user_id: otherDev, p_role: "developer", p_is_active: false, p_full_name: "Back To Dev", p_phone: null }),
      /only the founder can revoke or restore/i,
    );
    await t.rpc(manager, "admin_update_staff", { p_user_id: sales, p_role: "sales", p_is_active: false, p_full_name: "Sales Agent", p_phone: "+91 98765 43210" });
    await expectDbError(
      t.rpc(manager, "admin_update_staff", { p_user_id: sales, p_role: "sales", p_is_active: true, p_full_name: "Sales Agent", p_phone: "+91 98765 43210", p_city: "Agra", p_district: "Agra" }),
      /only the founder can revoke or restore/i,
    );
    await t.rpc(founder, "admin_update_staff", { p_user_id: sales, p_role: "sales", p_is_active: true, p_full_name: "Sales Agent", p_phone: "+91 98765 43210", p_city: "Agra", p_district: "Agra" });
    // The founder can do it.
    await t.rpc(founder, "admin_update_staff", { p_user_id: otherManager, p_role: "manager", p_is_active: false, p_full_name: "Paused", p_phone: null });
    await t.rpc(founder, "admin_update_staff", { p_user_id: otherManager, p_role: "manager", p_is_active: true, p_full_name: "Back", p_phone: "+91 98765 00002" });
    await t.rpc(founder, "admin_update_staff", { p_user_id: dev, p_role: "developer", p_is_active: false, p_full_name: "Developer", p_phone: "+91 98765 00003", p_city: "Agra", p_district: "Agra" });
    await t.rpc(founder, "admin_update_staff", { p_user_id: dev, p_role: "developer", p_is_active: true, p_full_name: "Developer", p_phone: "+91 98765 00003", p_city: "Agra", p_district: "Agra" });
  });

  it("never turns client accounts into staff accounts", async () => {
    await expectDbError(
      t.rpc(founder, "admin_update_staff", { p_user_id: otherClient, p_role: "developer", p_is_active: true, p_full_name: "x", p_phone: null }),
      /cannot be converted/,
    );
  });

  it("audits password changes without storing the password", async () => {
    await t.rpc(manager, "log_account_action", { p_user_id: dev, p_action: "account.password_set", p_metadata: { password: "secret123456" } });
    const [row] = await t.admin<{ metadata: Record<string, unknown> }>(
      "select metadata from audit_logs where entity_id = $1 and action = 'account.password_set'",
      [dev],
    );
    expect(row.metadata).not.toHaveProperty("password");
    await expectDbError(t.rpc(manager, "log_account_action", { p_user_id: founder, p_action: "account.password_set" }), /cannot manage/);
    await expectDbError(t.rpc(sales, "log_account_action", { p_user_id: dev, p_action: "account.password_set" }), /Only the founder or a manager/);
  });
});

describe("client accounts", () => {
  it("see nothing until a manager grants access to a submitted project", async () => {
    expect(await t.query(client, "select id from projects")).toEqual([]);
    expect(await t.query(client, "select id from clients")).toEqual([]);
    expect(await t.rpc(client, "get_client_projects")).toEqual([]);
    await expectDbError(t.rpc(sales, "grant_client_project_access", { p_user_id: client, p_project_id: projectId }), /permission/);
    const draft = await t.rpc<string>(sales, "save_project_draft", { p_project_id: null, ...intakePayload() });
    await expectDbError(t.rpc(manager, "grant_client_project_access", { p_user_id: client, p_project_id: draft }), /submitted, active/);
    await expectDbError(t.rpc(manager, "grant_client_project_access", { p_user_id: dev, p_project_id: projectId }), /client account/);
    await t.rpc(manager, "grant_client_project_access", { p_user_id: client, p_project_id: projectId });
  });

  it("only receive customer-safe project fields", async () => {
    const list = await t.rpc<Record<string, unknown>[]>(client, "get_client_projects");
    expect(list).toHaveLength(1);
    const detail = await t.rpc<Record<string, unknown>>(client, "get_client_project", { p_project_id: projectId });
    const text = JSON.stringify(detail);
    expect(detail).toMatchObject({ id: projectId, status: "assigned" });
    expect(Array.isArray(detail.pages)).toBe(true);
    for (const secret of ["budget", "9999900", "sales_agent", "developer_id", "requirements", "original_submission", sales, dev]) {
      expect(text).not.toContain(secret);
    }
    // Still no direct table access, and no access to other projects.
    expect(await t.query(client, "select id from projects where id = $1", [projectId])).toEqual([]);
    await expectDbError(t.rpc(client, "get_client_project", { p_project_id: otherProjectId }), /not found/);
    await expectDbError(t.rpc(otherClient, "get_client_project", { p_project_id: projectId }), /not found/);
  });

  it("see only their own profile, never the staff directory", async () => {
    const rows = await t.query<{ id: string }>(client, "select id from profiles");
    expect(rows.map((r) => r.id)).toEqual([client]);
  });

  it("cannot use staff operations", async () => {
    await expectDbError(t.rpc(client, "add_project_update", { p_project_id: projectId, p_kind: "comment", p_body: "hi" }), /permission|not found/);
    await expectDbError(t.rpc(client, "save_project_draft", { p_project_id: null, ...intakePayload() }), /permission/);
  });
});

describe("support requests", () => {
  let ticketId: string;

  it("a client can raise a request on their project and the developer is assigned", async () => {
    await expectDbError(
      t.rpc(client, "create_support_ticket", { p_project_id: otherProjectId, p_kind: "bug", p_title: "Broken", p_description: "", p_priority: "normal", p_preferred_time: null }),
      /not found/,
    );
    ticketId = await t.rpc<string>(client, "create_support_ticket", {
      p_project_id: projectId, p_kind: "bug", p_title: "Contact form not sending", p_description: "Nothing happens on submit", p_priority: "high", p_preferred_time: null,
    });
    const [ticket] = await t.query<{ assigned_to: string; status: string }>(manager, "select assigned_to, status from support_tickets where id = $1", [ticketId]);
    expect(ticket).toEqual({ assigned_to: dev, status: "open" });
    expect(await t.query(dev, "select id from support_tickets where id = $1", [ticketId])).toHaveLength(1);
    expect(await t.query(sales, "select id from support_tickets where id = $1", [ticketId])).toHaveLength(1);
    expect(await t.query(otherDev, "select id from support_tickets where id = $1", [ticketId])).toEqual([]);
    expect(await t.query(otherClient, "select id from support_tickets where id = $1", [ticketId])).toEqual([]);
  });

  it("hides internal notes from the client", async () => {
    await t.rpc(dev, "add_ticket_message", { p_ticket_id: ticketId, p_body: "SMTP credentials expired — internal", p_internal: true });
    await t.rpc(dev, "add_ticket_message", { p_ticket_id: ticketId, p_body: "We are fixing it today.", p_internal: false });
    const seen = await t.query<{ body: string }>(client, "select body from support_ticket_messages where ticket_id = $1", [ticketId]);
    expect(seen.map((m) => m.body)).toEqual(["We are fixing it today."]);
    await expectDbError(t.rpc(client, "add_ticket_message", { p_ticket_id: ticketId, p_body: "x", p_internal: true }), /internal/);
  });

  it("lets staff move the request and the client reopen or close it", async () => {
    await expectDbError(t.rpc(client, "update_support_ticket", { p_ticket_id: ticketId, p_status: "in_progress" }), /close your request/);
    await expectDbError(t.rpc(dev, "update_support_ticket", { p_ticket_id: ticketId, p_status: "closed" }), /Only managers/);
    await t.rpc(dev, "update_support_ticket", { p_ticket_id: ticketId, p_status: "resolved" });
    await t.rpc(client, "add_ticket_message", { p_ticket_id: ticketId, p_body: "Still not working on mobile", p_internal: false });
    let [row] = await t.admin<{ status: string }>("select status from support_tickets where id = $1", [ticketId]);
    expect(row.status).toBe("open");
    await t.rpc(manager, "update_support_ticket", { p_ticket_id: ticketId, p_status: "resolved", p_priority: "urgent" });
    await t.rpc(client, "update_support_ticket", { p_ticket_id: ticketId, p_status: "closed" });
    [row] = await t.admin<{ status: string }>("select status from support_tickets where id = $1", [ticketId]);
    expect(row.status).toBe("closed");
    await expectDbError(t.rpc(client, "add_ticket_message", { p_ticket_id: ticketId, p_body: "again", p_internal: false }), /closed/);
  });

  it("blocks direct writes to support tables", async () => {
    await expectDbError(t.query(client, "update support_tickets set status = 'resolved'"), /permission denied/);
    await expectDbError(t.query(manager, "insert into client_project_access (project_id, user_id) values ($1, $2)", [otherProjectId, client]), /permission denied/);
  });
});
