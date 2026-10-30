import { beforeAll, describe, expect, it } from "vitest";
import { createTestDb, expectDbError, intakePayload, payProject, type TestDb } from "./harness";

let t: TestDb;
let founder: string, manager: string, sales: string, otherSales: string, dev: string, otherDev: string, client: string;

beforeAll(async () => {
  t = await createTestDb({ salesHandoffGate: false });
  founder = await t.createStaff("founder");
  manager = await t.createStaff("manager");
  sales = await t.createStaff("sales");
  otherSales = await t.createStaff("sales");
  dev = await t.createStaff("developer", "Dev One");
  otherDev = await t.createStaff("developer");
  client = await t.createStaff("client" as never, "Client One");
  // These tests reuse one developer across many unfinished projects.
  await t.rpc(founder, "update_app_setting", { p_key: "developer_capacity", p_value: 20 });
});

async function newSubmittedProject(owner = sales) {
  const id = await t.rpc<string>(owner, "save_project_draft", { p_project_id: null, ...intakePayload() });
  await t.rpc(owner, "submit_project", { p_project_id: id });
  await payProject(t, id, manager, founder);
  return id;
}

describe("end-to-end project workflow (database level)", () => {
  it("sales submits → manager reviews and assigns → developer delivers → sales sees live URL", async () => {
    // 1. Sales agent creates a draft and submits it.
    const id = await t.rpc<string>(sales, "save_project_draft", { p_project_id: null, ...intakePayload() });
    const pages = await t.query<{ name: string; slug: string; sort_order: number }>(
      sales,
      "select name, slug, sort_order from project_pages where project_id = $1 order by sort_order",
      [id],
    );
    expect(pages.map((p) => p.slug)).toEqual(["home", "about", "contact"]);

    await t.rpc(sales, "submit_project", { p_project_id: id });
    await payProject(t, id, manager, founder);
    const [submitted] = await t.query<{ status: string; original_submission: { pages: string[] } }>(
      sales,
      "select status, original_submission from projects where id = $1",
      [id],
    );
    expect(submitted.status).toBe("submitted");
    expect(submitted.original_submission.pages).toEqual(["Home", "About", "Contact"]);

    // Managers are notified.
    const notes = await t.query(manager, "select title from notifications where user_id = $1", [manager]);
    expect(notes.length).toBeGreaterThan(0);

    // 2. Manager reviews, approves and assigns.
    await t.rpc(manager, "transition_project", { p_project_id: id, p_to: "manager_review" });
    await t.rpc(manager, "transition_project", { p_project_id: id, p_to: "awaiting_assignment" });
    await t.rpc(manager, "assign_project", { p_project_id: id, p_developer_id: dev });
    await t.rpc(manager, "grant_client_project_access", { p_user_id: client, p_project_id: id });

    // Assigned developers can work on the project but cannot destroy records.
    for (const table of ["projects", "project_assets", "payments"] as const) {
      await expectDbError(t.query(dev, `delete from public.${table} where ${table === "projects" ? "id" : "project_id"} = $1`, [id]), /permission denied/);
    }
    await expectDbError(t.rpc(dev, "remove_project_asset", { p_asset_id: crypto.randomUUID() }), /role|permission|not allowed/i);

    // 3. Developer works, shares links and sends for review.
    await t.rpc(dev, "transition_project", { p_project_id: id, p_to: "in_progress" });
    await t.rpc(dev, "set_project_progress", { p_project_id: id, p_percent: 60, p_note: "Home and About done" });
    await expectDbError(
      t.rpc(dev, "transition_project", { p_project_id: id, p_to: "internal_review" }),
      /company GitHub repo link/,
    );
    await expectDbError(
      t.rpc(dev, "set_project_links", { p_project_id: id, p_preview_url: "javascript:alert(1)", p_live_url: null }),
      /https/,
    );
    await t.rpc(dev, "set_project_links", {
      p_project_id: id,
      p_preview_url: "https://preview.example.com",
      p_live_url: null,
    });
    await expectDbError(t.rpc(dev, "transition_project", { p_project_id: id, p_to: "internal_review" }), /company GitHub repo link/);
    await t.rpc(dev, "set_project_links", {
      p_project_id: id,
      p_preview_url: "https://preview.example.com",
      p_live_url: null,
      p_repo_url: "https://github.com/zep/iron-temple",
    });
    await expectDbError(t.rpc(dev, "set_project_links", {
      p_project_id: id,
      p_preview_url: "https://preview.example.com",
      p_live_url: null,
      p_repo_url: "https://github.com.evil.example/zep/iron-temple",
    }), /private company GitHub repository/);
    const portal = await t.rpc<Record<string, unknown>[]>(client, "get_client_projects");
    expect(portal[0]).not.toHaveProperty("repo_url");
    await t.rpc(dev, "transition_project", { p_project_id: id, p_to: "internal_review" });

    // 4. Manager asks for revisions (note required), developer fixes, manager approves.
    await expectDbError(
      t.rpc(manager, "transition_project", { p_project_id: id, p_to: "revision_requested" }),
      /note/,
    );
    await t.rpc(manager, "transition_project", { p_project_id: id, p_to: "revision_requested", p_note: "Use the brand colours" });
    await t.rpc(dev, "transition_project", { p_project_id: id, p_to: "in_progress" });
    await t.rpc(dev, "set_project_links", {
      p_project_id: id,
      p_preview_url: "https://preview.example.com",
      p_live_url: null,
      p_repo_url: "https://github.com/zep/iron-temple",
    });
    await t.rpc(dev, "transition_project", { p_project_id: id, p_to: "internal_review" });
    await t.rpc(manager, "transition_project", { p_project_id: id, p_to: "ready_for_delivery" });
    // Nothing is handed over until the client has paid through the official link.
    const [final] = await t.admin<{ status: string; approved_by: string | null; amount: number }>(
      "select status, approved_by, amount from payments where project_id = $1 and kind = 'final'",
      [id],
    );
    expect(final).toMatchObject({ status: "approved", approved_by: null });
    await expectDbError(t.rpc(manager, "set_project_links", { p_project_id: id, p_preview_url: "https://preview.example.com", p_live_url: "https://irontemple.example.com" }), /full balance is confirmed/);
    await t.admin("update projects set live_url = 'https://irontemple.example.com' where id = $1", [id]);
    await expectDbError(t.rpc(manager, "transition_project", { p_project_id: id, p_to: "delivered" }), /final payment is still waiting/);
    await payProject(t, id, manager, founder);
    await t.rpc(manager, "set_project_links", { p_project_id: id, p_preview_url: "https://preview.example.com", p_live_url: "https://irontemple.example.com" });
    await t.rpc(manager, "transition_project", { p_project_id: id, p_to: "delivered" });

    // 5. Sales agent sees the project, developer and live URL.
    const [visible] = await t.query<{ live_url: string; status: string; developer_id: string }>(
      sales,
      "select live_url, status, developer_id from projects where id = $1",
      [id],
    );
    expect(visible).toEqual({ live_url: "https://irontemple.example.com", status: "delivered", developer_id: dev });

    const history = await t.query<{ to_status: string }>(
      manager,
      "select to_status from project_status_history where project_id = $1 order by created_at, id",
      [id],
    );
    expect(history.map((h) => h.to_status)).toContain("revision_requested");
    expect(history.length).toBeGreaterThanOrEqual(10);

    await t.rpc(manager, "transition_project", { p_project_id: id, p_to: "completed" });
    const [done] = await t.query<{ progress_percent: number; completed_at: string }>(
      sales,
      "select progress_percent, completed_at from projects where id = $1",
      [id],
    );
    expect(done.progress_percent).toBe(100);
    expect(done.completed_at).toBeTruthy();
  });

  it("rejects submission with missing required details", async () => {
    const id = await t.rpc<string>(sales, "save_project_draft", {
      p_project_id: null,
      ...intakePayload({ client: { phone: "" }, pages: [] }),
    });
    await expectDbError(t.rpc(sales, "submit_project", { p_project_id: id }), /phone/);
  });

  it("does not let sales edit a project after submission", async () => {
    const id = await newSubmittedProject();
    await expectDbError(
      t.rpc(sales, "save_project_draft", { p_project_id: id, ...intakePayload() }),
      /Only draft projects/,
    );
  });

  it("records manager corrections with before/after and keeps the original submission", async () => {
    const id = await newSubmittedProject();
    const payload = intakePayload({ client: { business_name: "Iron Temple Fitness" }, project: { package_name: "Custom" }, pages: [{ name: "Home", is_default: true }] });
    await expectDbError(
      t.rpc(manager, "update_project_requirements", { p_project_id: id, ...payload, p_reason: "" }),
      /Explain why/,
    );
    await t.rpc(manager, "update_project_requirements", { p_project_id: id, ...payload, p_reason: "Client renamed the business" });
    const [change] = await t.query<{ before: { client: { business_name: string } }; after: { client: { business_name: string } } }>(
      sales,
      "select before, after from project_requirement_changes where project_id = $1",
      [id],
    );
    expect(change.before.client.business_name).toBe("Iron Temple Gym");
    expect(change.after.client.business_name).toBe("Iron Temple Fitness");
    const [p] = await t.query<{ original_submission: { client: { business_name: string } } }>(
      sales,
      "select original_submission from projects where id = $1",
      [id],
    );
    expect(p.original_submission.client.business_name).toBe("Iron Temple Gym");
  });

  it("supports hold and resume only to the previous stage", async () => {
    const id = await newSubmittedProject();
    await t.rpc(manager, "assign_project", { p_project_id: id, p_developer_id: dev });
    await t.rpc(manager, "transition_project", { p_project_id: id, p_to: "on_hold", p_note: "Client travelling" });
    await expectDbError(
      t.rpc(manager, "transition_project", { p_project_id: id, p_to: "in_progress" }),
      /previous stage/,
    );
    await t.rpc(manager, "transition_project", { p_project_id: id, p_to: "assigned" });
    const [p] = await t.query<{ status: string }>(manager, "select status from projects where id = $1", [id]);
    expect(p.status).toBe("assigned");
  });

  it("stops a developer from moving work to delivery stages", async () => {
    const id = await newSubmittedProject();
    await t.rpc(manager, "assign_project", { p_project_id: id, p_developer_id: dev });
    await expectDbError(
      t.rpc(dev, "transition_project", { p_project_id: id, p_to: "ready_for_delivery" }),
      /cannot move/,
    );
  });
});

describe("access control between staff", () => {
  it("hides a sales agent's projects from other sales agents", async () => {
    const id = await newSubmittedProject(sales);
    const rows = await t.query(otherSales, "select id from projects where id = $1", [id]);
    expect(rows).toEqual([]);
    const clients = await t.query(otherSales, "select c.id from clients c join projects p on p.client_id = c.id where p.id = $1", [id]);
    expect(clients).toEqual([]);
    await expectDbError(
      t.rpc(otherSales, "add_project_update", { p_project_id: id, p_kind: "comment", p_body: "hi" }),
      /not found/,
    );
  });

  it("limits developers to projects assigned to them, and removes access on reassignment", async () => {
    const id = await newSubmittedProject();
    expect(await t.query(dev, "select id from projects where id = $1", [id])).toEqual([]);
    await t.rpc(manager, "assign_project", { p_project_id: id, p_developer_id: dev });
    expect(await t.query(dev, "select id from projects where id = $1", [id])).toHaveLength(1);
    expect(await t.query(otherDev, "select id from projects where id = $1", [id])).toEqual([]);
    await expectDbError(
      t.rpc(otherDev, "set_project_links", { p_project_id: id, p_preview_url: "https://x.example.com", p_live_url: null }),
      /not found/,
    );
    await t.rpc(manager, "assign_project", { p_project_id: id, p_developer_id: otherDev });
    expect(await t.query(dev, "select id from projects where id = $1", [id])).toEqual([]);
  });

  it("hides internal discussion from sales agents", async () => {
    const id = await newSubmittedProject();
    await t.rpc(manager, "add_project_update", {
      p_project_id: id,
      p_kind: "review_note",
      p_body: "Internal margin discussion",
      p_visibility: "internal",
    });
    const updates = await t.query<{ body: string }>(sales, "select body from project_updates where project_id = $1", [id]);
    expect(updates.map((u) => u.body)).not.toContain("Internal margin discussion");
    const managerView = await t.query<{ body: string }>(manager, "select body from project_updates where project_id = $1", [id]);
    expect(managerView.map((u) => u.body)).toContain("Internal margin discussion");
  });

  it("blocks direct table writes even for the record owner", async () => {
    const id = await newSubmittedProject();
    await expectDbError(t.query(sales, "update projects set status = 'completed' where id = $1", [id]), /permission denied/);
    await expectDbError(t.query(sales, "delete from projects where id = $1", [id]), /permission denied/);
    await expectDbError(
      t.query(dev, "insert into project_updates (project_id, kind, body) values ($1, 'comment', 'x')", [id]),
      /permission denied/,
    );
  });

  it("prevents privilege escalation through the profile table", async () => {
    await expectDbError(t.query(sales, "update profiles set role = 'founder' where id = $1", [sales]), /permission denied/);
    await expectDbError(t.query(sales, "update profiles set is_active = true where id = $1", [sales]), /permission denied/);
    // Allowed columns still work.
    await t.query(sales, "update profiles set full_name = 'Renamed' where id = $1", [sales]);
    // Cannot edit someone else's name either.
    await t.query(sales, "update profiles set full_name = 'Hacked' where id = $1", [manager]);
    const [m] = await t.admin<{ full_name: string }>("select full_name from profiles where id = $1", [manager]);
    expect(m.full_name).not.toBe("Hacked");
    await expectDbError(
      t.rpc(manager, "admin_update_staff", {
        p_user_id: manager,
        p_role: "founder",
        p_is_active: true,
        p_full_name: "Manager",
        p_phone: null,
      }),
      /cannot manage this account or assign that role/,
    );
  });

  it("blocks deactivated staff completely", async () => {
    const id = await newSubmittedProject();
    await t.admin("update profiles set is_active = false where id = $1", [manager]);
    try {
      expect(await t.query(manager, "select id from projects where id = $1", [id])).toEqual([]);
      await expectDbError(
        t.rpc(manager, "transition_project", { p_project_id: id, p_to: "manager_review" }),
        /inactive/,
      );
    } finally {
      await t.admin("update profiles set is_active = true where id = $1", [manager]);
    }
  });

  it("restricts audit logs to founders", async () => {
    expect((await t.query(founder, "select id from audit_logs")).length).toBeGreaterThan(0);
    expect(await t.query(manager, "select id from audit_logs")).toEqual([]);
  });

  it("keeps audit logs append-only, even for the service role", async () => {
    await expectDbError(t.query("service", "delete from audit_logs"), /append-only/);
    await expectDbError(t.query("service", "update audit_logs set action = 'x'"), /append-only/);
  });

  it("refuses to call service-only functions as a signed-in user", async () => {
    await expectDbError(
      t.rpc(founder, "run_cleanup", { p_dry_run: true, p_draft_retention_days: 30, p_notification_retention_days: 90, p_triggered_by: "x" }),
      /permission denied/,
    );
    await expectDbError(
      t.rpc(sales, "create_staff_profile", {
        p_user_id: sales, p_email: "x@example.com", p_full_name: "x", p_role: "founder", p_phone: null, p_created_by: null,
      }),
      /permission denied/,
    );
  });
});

describe("staff administration", () => {
  it("lets the founder change roles but never removes the last founder", async () => {
    await expectDbError(
      t.rpc(founder, "admin_update_staff", { p_user_id: founder, p_role: "manager", p_is_active: true, p_full_name: "F", p_phone: null }),
      /your own role/,
    );
    const temp = await t.createStaff("sales");
    await t.rpc(founder, "admin_update_staff", { p_user_id: temp, p_role: "developer", p_is_active: false, p_full_name: "Temp", p_phone: "+91 90000 00000" });
    const [p] = await t.admin<{ role: string; is_active: boolean; deactivated_at: string }>(
      "select role, is_active, deactivated_at from profiles where id = $1",
      [temp],
    );
    expect(p.role).toBe("developer");
    expect(p.is_active).toBe(false);
    expect(p.deactivated_at).toBeTruthy();
  });

  it("allows founder bootstrap only once", async () => {
    const id = crypto.randomUUID();
    await t.admin("insert into auth.users (id, email) values ($1, 'second@example.test')", [id]);
    await expectDbError(
      t.rpc("service", "bootstrap_founder", { p_user_id: id, p_email: "second@example.test", p_full_name: "Second" }),
      /already exists/,
    );
  });
});
