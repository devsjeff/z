import { beforeAll, describe, expect, it } from "vitest";
import { createTestDb, expectDbError, type TestDb } from "./harness";

let t: TestDb;
let founder: string, founder2: string, manager: string, sales: string, sales2: string, dev: string, client: string;

beforeAll(async () => {
  t = await createTestDb();
  founder = await t.createStaff("founder", "Fiona Founder");
  founder2 = await t.createStaff("founder", "Second Founder");
  manager = await t.createStaff("manager", "Manu Manager");
  sales = await t.createStaff("sales", "Sita Sales");
  sales2 = await t.createStaff("sales", "Other Sales");
  dev = await t.createStaff("developer", "Dev Dutta");
  client = await t.createStaff("client" as never, "Chandra Client");
});

describe("personal notes and to-dos", () => {
  it("are private and limited so nobody can flood them with junk", async () => {
    const id = await t.rpc<string>(dev, "add_my_note", { p_body: "  Ask manager   about logo  ", p_kind: "todo" });
    const [row] = await t.query<{ body: string }>(dev, "select body from staff_notes where id = $1", [id]);
    expect(row.body).toBe("Ask manager about logo");
    expect(await t.query(manager, "select id from staff_notes where id = $1", [id])).toEqual([]);
    expect(await t.query(founder, "select id from staff_notes where id = $1", [id])).toEqual([]);

    await expectDbError(t.rpc(dev, "add_my_note", { p_body: "ask manager about LOGO" }), /already have this note/);
    await expectDbError(t.rpc(dev, "add_my_note", { p_body: "x".repeat(301) }), /between 2 and 300/);
    await expectDbError(t.rpc(dev, "add_my_note", { p_body: "!!!!!!" }), /real note/);
    await expectDbError(t.rpc(dev, "add_my_note", { p_body: "aaaaaaaaaaaaaaa" }), /real note/);
    await expectDbError(t.rpc(client, "add_my_note", { p_body: "Hello there" }), /permission/);
    await expectDbError(t.rpc(sales, "set_my_note_done", { p_note_id: id, p_done: true }), /not found/);
    await expectDbError(t.rpc(sales, "delete_my_note", { p_note_id: id }), /not found/);

    await t.rpc(dev, "set_my_note_done", { p_note_id: id, p_done: true });
    const [done] = await t.query<{ done: boolean }>(dev, "select done_at is not null as done from staff_notes where id = $1", [id]);
    expect(done.done).toBe(true);
    await t.rpc(dev, "delete_my_note", { p_note_id: id });
    expect(await t.query(dev, "select id from staff_notes where id = $1", [id])).toEqual([]);
  });

  it("stops at 40 new notes a day", async () => {
    for (let i = 0; i < 39; i++) await t.rpc(sales2, "add_my_note", { p_body: `Gym call number ${i}` });
    await t.rpc(sales2, "add_my_note", { p_body: "Restaurant calls today" });
    await expectDbError(t.rpc(sales2, "add_my_note", { p_body: "One more call" }), /40 notes a day/);
  });
});

describe("tasks", () => {
  it("can be given by the founder to anyone and by managers to anyone except a founder", async () => {
    await expectDbError(
      t.rpc(sales, "create_task", { p_title: "Call gyms", p_details: "", p_audience: "sales", p_assignee_id: null, p_due_on: null, p_priority: "normal" }),
      /permission/,
    );
    await expectDbError(
      t.rpc(manager, "create_task", { p_title: "Approve payouts", p_details: "", p_audience: "person", p_assignee_id: founder, p_due_on: null, p_priority: "normal" }),
      /cannot give tasks to the founder/,
    );
    const forFounder = await t.rpc<string>(founder2, "create_task", {
      p_title: "Check GST filing", p_details: "", p_audience: "person", p_assignee_id: founder, p_due_on: null, p_priority: "high",
    });
    expect(await t.query(founder, "select id from get_my_tasks() where id = $1", [forFounder])).toHaveLength(1);
    await expectDbError(
      t.rpc(manager, "create_task", { p_title: "Old task", p_details: "", p_audience: "all_staff", p_assignee_id: null, p_due_on: "2020-01-01", p_priority: "normal" }),
      /due date/,
    );
  });

  it("reach the right people, who tick their own copy", async () => {
    const [{ today }] = await t.admin<{ today: string }>("select current_date::text as today");
    const id = await t.rpc<string>(manager, "create_task", {
      p_title: "Call 10 gyms today", p_details: "Use the new gym designs.", p_audience: "sales", p_assignee_id: null,
      p_due_on: today, p_priority: "high",
    });
    expect(await t.query(sales, "select id from get_my_tasks() where id = $1", [id])).toHaveLength(1);
    expect(await t.query(dev, "select id from get_my_tasks() where id = $1", [id])).toEqual([]);
    expect(await t.query(dev, "select id from tasks where id = $1", [id])).toEqual([]);
    expect(await t.admin("select id from notifications where user_id = $1 and title like 'Urgent task:%'", [sales])).toHaveLength(1);

    await expectDbError(t.rpc(dev, "set_task_done", { p_task_id: id, p_done: true }), /not found/);
    await t.rpc(sales, "set_task_done", { p_task_id: id, p_done: true });
    await t.rpc(sales, "set_task_done", { p_task_id: id, p_done: true }); // double tap is harmless
    const [team] = await t.query<{ targets: number; done: number }>(manager, "select targets, done from get_team_tasks() where id = $1", [id]);
    expect(team).toEqual({ targets: 2, done: 1 });
    expect(await t.admin("select id from notifications where user_id = $1 and title = 'Task done'", [manager])).toHaveLength(1);

    // Group tasks for all staff never include founders.
    const all = await t.rpc<string>(founder, "create_task", { p_title: "Update your phone number", p_details: "", p_audience: "all_staff", p_assignee_id: null, p_due_on: null, p_priority: "normal" });
    expect(await t.query(founder2, "select id from get_my_tasks() where id = $1", [all])).toEqual([]);
    expect(await t.query(dev, "select id from get_my_tasks() where id = $1", [all])).toHaveLength(1);

    await expectDbError(t.rpc(manager, "cancel_task", { p_task_id: all }), /Only the person who created/);
    await t.rpc(founder, "cancel_task", { p_task_id: all });
    expect(await t.query(dev, "select id from get_my_tasks() where id = $1", [all])).toEqual([]);
  });
});

describe("announcements", () => {
  it("founder can announce to everyone; a manager to everyone except founders", async () => {
    const fromManager = await t.rpc<string>(manager, "create_announcement", {
      p_title: "Office closed on Friday", p_body: "Work from home.", p_audience: "everyone", p_person_id: null, p_important: true, p_show_days: 3,
    });
    for (const who of [sales, dev]) expect(await t.query(who, "select id from get_my_announcements() where id = $1", [fromManager])).toHaveLength(1);
    expect(await t.query(founder, "select id from get_my_announcements() where id = $1", [fromManager])).toEqual([]);
    expect(await t.query(founder, "select id from announcements where id = $1", [fromManager])).toHaveLength(1); // oversight
    expect(await t.query(client, "select id from get_my_announcements() where id = $1", [fromManager])).toEqual([]);
    await expectDbError(
      t.rpc(manager, "create_announcement", { p_title: "Please approve", p_body: "", p_audience: "person", p_person_id: founder, p_important: false, p_show_days: 3 }),
      /cannot send announcements to the founder/,
    );
    await expectDbError(
      t.rpc(sales, "create_announcement", { p_title: "Party tonight", p_body: "", p_audience: "everyone", p_person_id: null, p_important: false, p_show_days: 3 }),
      /permission/,
    );

    const fromFounder = await t.rpc<string>(founder, "create_announcement", {
      p_title: "New price list", p_body: "From Monday.", p_audience: "everyone", p_person_id: null, p_important: false, p_show_days: 7,
    });
    for (const who of [founder2, manager, sales, dev]) expect(await t.query(who, "select id from get_my_announcements() where id = $1", [fromFounder])).toHaveLength(1);

    const forClients = await t.rpc<string>(founder, "create_announcement", {
      p_title: "Holiday support hours", p_body: "", p_audience: "clients", p_person_id: null, p_important: false, p_show_days: 7,
    });
    expect(await t.query(client, "select id from get_my_announcements() where id = $1", [forClients])).toHaveLength(1);
    expect(await t.query(sales, "select id from get_my_announcements() where id = $1", [forClients])).toEqual([]);
  });

  it("can be marked read, and taken down by the poster or the founder only", async () => {
    const id = await t.rpc<string>(manager, "create_announcement", {
      p_title: "Developers: new repo rule", p_body: "Push daily.", p_audience: "developers", p_person_id: null, p_important: false, p_show_days: 5,
    });
    const badge = async (who: string) => (await t.rpc<{ announcements: number }>(who, "get_my_badges")).announcements;
    const before = await badge(dev);
    await t.rpc(dev, "mark_announcement_read", { p_announcement_id: id });
    expect(await badge(dev)).toBe(before - 1);
    await expectDbError(t.rpc(sales, "mark_announcement_read", { p_announcement_id: id }), /not found/);
    const other = await t.createStaff("manager", "Another Manager");
    await expectDbError(t.rpc(other, "withdraw_announcement", { p_announcement_id: id }), /Only the person who posted/);
    await t.rpc(founder, "withdraw_announcement", { p_announcement_id: id });
    expect(await t.query(dev, "select id from get_my_announcements() where id = $1", [id])).toEqual([]);
  });
});

describe("sales call outcomes", () => {
  async function lead(owner: string, phone: string) {
    const id = await t.rpc<string>(owner, "create_lead", {
      p_lead: { name: "Gym Owner", phone, email: "gym@example.com", business_name: "Power Gym", category: "gym_fitness", city: "Pune", service: "website", message: "", owner_id: "", follow_up_on: "" },
    });
    return id;
  }
  const row = async (id: string) =>
    (await t.admin<{ status: string; follow_up_on: string | null; callback: boolean; last_outcome: string; call_attempts: number; lost_reason: string }>(
      "select status, follow_up_on::text, callback_at is not null as callback, last_outcome, call_attempts, lost_reason from leads where id = $1",
      [id],
    ))[0];

  it("moves the enquiry along with one tap and schedules call-backs", async () => {
    const id = await lead(sales, "+91 98765 11001");
    expect(await t.rpc(sales, "record_lead_call", { p_lead_id: id, p_outcome: "no_answer" })).toBe("contacted");
    const [{ tomorrow }] = await t.admin<{ tomorrow: string }>("select (current_date + 1)::text as tomorrow");
    expect(await row(id)).toMatchObject({ status: "contacted", last_outcome: "no_answer", call_attempts: 1, callback: false, follow_up_on: tomorrow });

    await expectDbError(t.rpc(sales, "record_lead_call", { p_lead_id: id, p_outcome: "call_back", p_callback_at: null }), /call-back time/);
    const at = new Date(Date.now() + 2 * 86400_000);
    at.setUTCHours(6, 30, 0, 0); // 12:00 IST
    await t.rpc(sales, "record_lead_call", { p_lead_id: id, p_outcome: "call_back", p_note: "Call after lunch", p_callback_at: at.toISOString() });
    expect(await row(id)).toMatchObject({ follow_up_on: at.toISOString().slice(0, 10), callback: true, call_attempts: 2 });

    expect(await t.rpc(sales, "record_lead_call", { p_lead_id: id, p_outcome: "interested", p_note: "Wants 5 pages" })).toBe("qualified");
    const history = await t.query<{ kind: string; outcome: string | null; body: string }>(
      sales, "select kind, outcome, body from lead_activities where lead_id = $1 and kind = 'call' order by created_at", [id],
    );
    expect(history.map((h) => h.outcome)).toEqual(["no_answer", "call_back", "interested"]);
    expect(history[2].body).toBe("Interested: Wants 5 pages");
  });

  it("closes the enquiry on 'not interested' or a wrong number, and only the owner can record calls", async () => {
    const id = await lead(sales, "+91 98765 11002");
    await expectDbError(t.rpc(sales2, "record_lead_call", { p_lead_id: id, p_outcome: "busy" }), /not found/);
    await expectDbError(t.rpc(dev, "record_lead_call", { p_lead_id: id, p_outcome: "busy" }), /permission/);
    await expectDbError(t.rpc(sales, "record_lead_call", { p_lead_id: id, p_outcome: "maybe" }), /what happened/);
    expect(await t.rpc(sales, "record_lead_call", { p_lead_id: id, p_outcome: "not_interested", p_note: "Already has a website" })).toBe("lost");
    expect(await row(id)).toMatchObject({ status: "lost", follow_up_on: null, callback: false, lost_reason: "Already has a website" });
    // A lost client who later shows interest is reopened.
    expect(await t.rpc(sales, "record_lead_call", { p_lead_id: id, p_outcome: "interested" })).toBe("qualified");
    const badges = await t.rpc<{ calls_due: number }>(sales, "get_my_badges");
    expect(typeof badges.calls_due).toBe("number");
  });
});

describe("team activity", () => {
  it("shows who has gone quiet, without showing founders to managers", async () => {
    await t.rpc(sales, "touch_last_seen");
    await t.admin("insert into staff_presence (user_id, last_seen_at) values ($1, now() - interval '4 days') on conflict (user_id) do update set last_seen_at = excluded.last_seen_at", [dev]);
    await t.admin("update profiles set created_at = now() - interval '10 days' where id = $1", [dev]);
    // The developer's notes/actions above happened "now" in this test, so push their audit trail back too.
    await t.admin("alter table audit_logs disable trigger audit_logs_immutable");
    await t.admin("update audit_logs set created_at = now() - interval '4 days' where actor_id = $1", [dev]);
    await t.admin("alter table audit_logs enable trigger audit_logs_immutable");

    const rows = await t.query<{ id: string; idle_days: number; role: string }>(manager, "select id, idle_days, role from get_team_activity()");
    expect(rows.find((r) => r.id === dev)?.idle_days).toBeGreaterThanOrEqual(3);
    expect(rows.find((r) => r.id === sales)?.idle_days).toBe(0);
    expect(rows.some((r) => r.role === "founder")).toBe(false);
    expect((await t.query<{ role: string }>(founder, "select role from get_team_activity()")).some((r) => r.role === "founder")).toBe(true);
    expect(await t.query(sales, "select * from get_team_activity()")).toEqual([]);
    const badges = await t.rpc<{ quiet_staff: number }>(manager, "get_my_badges");
    expect(badges.quiet_staff).toBeGreaterThanOrEqual(1);
  });

  it("gives each role only its own counts", async () => {
    expect(Object.keys(await t.rpc<Record<string, number>>(client, "get_my_badges")).sort()).toEqual(["announcements", "notifications"]);
    expect(await t.rpc<Record<string, number>>(sales, "get_my_badges")).toHaveProperty("calls_due");
    expect(await t.rpc<Record<string, number>>(dev, "get_my_badges")).toHaveProperty("changes");
    const f = await t.rpc<Record<string, number>>(founder, "get_my_badges");
    expect(f).toHaveProperty("payments_approve");
    expect(await t.rpc<Record<string, number>>(manager, "get_my_badges")).not.toHaveProperty("payments_approve");
  });
});
