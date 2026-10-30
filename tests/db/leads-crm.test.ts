import { beforeAll, describe, expect, it } from "vitest";
import { LEAD_STATUSES, leadTransitionAllowed } from "@/lib/domain/leads";
import { createTestDb, expectDbError, type TestDb } from "./harness";

let t: TestDb;
let founder: string, manager: string, sales: string, otherSales: string, developer: string;
let salesCode: string;

const isoDate = async (days: number) => {
  const [{ date }] = await t.admin<{ date: string }>("select (current_date + $1::int)::text as date", [days]);
  return date;
};

const publicLead = (overrides: Record<string, unknown> = {}) => ({
  p_name: "Meera Shah",
  p_phone: "+91 99887 10000",
  p_email: "meera@example.com",
  p_business_name: "Meera Boutique",
  p_category: null,
  p_city: "Surat",
  p_service: "website",
  p_template_id: null,
  p_message: "",
  p_referral_code: null,
  p_ip_hash: null,
  ...overrides,
});

async function leadId(reference: string) {
  const [row] = await t.admin<{ id: string }>("select id from leads where reference = $1", [reference]);
  return row.id;
}

async function lead(id: string) {
  const [row] = await t.admin<Record<string, unknown>>(
    "select status, assigned_to, referred_by, created_by, source, request_type, follow_up_on::text, lost_reason, project_id from leads where id = $1",
    [id],
  );
  return row;
}

async function activities(id: string) {
  return t.admin<{ kind: string; actor_id: string | null; from_status: string | null; to_status: string | null; from_owner: string | null; to_owner: string | null; body: string }>(
    "select kind, actor_id, from_status, to_status, from_owner, to_owner, body from lead_activities where lead_id = $1 order by created_at, kind",
    [id],
  );
}

beforeAll(async () => {
  t = await createTestDb({ salesHandoffGate: false });
  founder = await t.createStaff("founder");
  manager = await t.createStaff("manager");
  sales = await t.createStaff("sales");
  otherSales = await t.createStaff("sales");
  developer = await t.createStaff("developer");
  const [row] = await t.admin<{ referral_code: string }>("select referral_code from profiles where id = $1", [sales]);
  salesCode = row.referral_code;
});

describe("pipeline rules", () => {
  it("agree between TypeScript and SQL for every pair of statuses", async () => {
    const rows = await t.admin<{ f: string; t: string; allowed: boolean }>(
      `select f, t, private.lead_transition_allowed(f, t) as allowed
       from unnest($1::text[]) f cross join unnest($1::text[]) t`,
      [[...LEAD_STATUSES]],
    );
    expect(rows.length).toBe(LEAD_STATUSES.length ** 2);
    expect(rows.filter((r) => r.allowed !== leadTransitionAllowed(r.f, r.t))).toEqual([]);
  });

  it("uses the same status list as the database constraint", async () => {
    const [row] = await t.admin<{ def: string }>(
      "select pg_get_constraintdef(oid) as def from pg_constraint where conname = 'leads_status_check'",
    );
    for (const s of LEAD_STATUSES) expect(row.def).toContain(`'${s}'`);
    expect(row.def).not.toContain("converted");
  });

  it("moves through the pipeline with history, and needs a reason to mark lost", async () => {
    const id = await leadId(await t.rpc<string>("service", "submit_public_lead", publicLead({ p_phone: "+91 99887 10001" })));
    await t.rpc(manager, "set_lead_status", { p_lead_id: id, p_status: "qualified", p_note: "Has budget" });
    await t.rpc(manager, "set_lead_status", { p_lead_id: id, p_status: "quote_sent", p_note: null });
    await expectDbError(t.rpc(manager, "set_lead_status", { p_lead_id: id, p_status: "new", p_note: null }), /cannot move from quote sent to new/);
    await expectDbError(t.rpc(manager, "set_lead_status", { p_lead_id: id, p_status: "lost", p_note: " " }), /reason/);
    await t.rpc(manager, "set_lead_follow_up", { p_lead_id: id, p_follow_up_on: await isoDate(3), p_note: null });
    await t.rpc(manager, "set_lead_status", { p_lead_id: id, p_status: "lost", p_note: "Chose a cheaper vendor" });
    expect(await lead(id)).toMatchObject({ status: "lost", lost_reason: "Chose a cheaper vendor", follow_up_on: null });
    // Lost enquiries can be reopened; won is final.
    await t.rpc(manager, "set_lead_status", { p_lead_id: id, p_status: "quote_sent", p_note: "Came back" });
    await t.rpc(manager, "set_lead_status", { p_lead_id: id, p_status: "won", p_note: null });
    await expectDbError(t.rpc(manager, "set_lead_status", { p_lead_id: id, p_status: "lost", p_note: "x" }), /cannot move/);

    const history = (await activities(id)).filter((a) => a.kind === "status_change").map((a) => [a.from_status, a.to_status]);
    expect(history).toEqual([
      ["new", "qualified"],
      ["qualified", "quote_sent"],
      ["quote_sent", "lost"],
      ["lost", "quote_sent"],
      ["quote_sent", "won"],
    ]);
  });

  it("starts every enquiry's history and blocks edits to it", async () => {
    const id = await leadId(await t.rpc<string>("service", "submit_public_lead", publicLead({ p_phone: "+91 99887 10002" })));
    expect((await activities(id)).map((a) => a.kind)).toEqual(["created"]);
    await expectDbError(t.admin("update lead_activities set body = 'x' where lead_id = $1", [id]), /append-only/);
    await expectDbError(t.admin("delete from lead_activities where lead_id = $1", [id]), /append-only/);
    await expectDbError(t.query(manager, "insert into lead_activities (lead_id, kind) values ($1, 'note')", [id]), /permission denied/);
  });
});

describe("access", () => {
  let referred: string, unrelated: string;

  beforeAll(async () => {
    referred = await leadId(await t.rpc<string>("service", "submit_public_lead", publicLead({ p_phone: "+91 99887 20001", p_referral_code: salesCode })));
    unrelated = await leadId(await t.rpc<string>("service", "submit_public_lead", publicLead({ p_phone: "+91 99887 20002" })));
    await t.rpc(sales, "log_lead_activity", { p_lead_id: referred, p_kind: "call", p_body: "Spoke to Meera", p_follow_up_on: null });
  });

  it("shows sales agents only their own or assigned enquiries and their history", async () => {
    const visible = (await t.query<{ id: string }>(sales, "select id from leads")).map((r) => r.id);
    expect(visible).toContain(referred);
    expect(visible).not.toContain(unrelated);
    expect(await t.query(otherSales, "select id from lead_activities where lead_id = $1", [referred])).toEqual([]);
    expect((await t.query(sales, "select id from lead_activities where lead_id = $1", [referred])).length).toBeGreaterThan(1);
    expect(await t.query(sales, "select id from lead_activities where lead_id = $1", [unrelated])).toEqual([]);
    expect((await t.query(manager, "select id from lead_activities where lead_id = $1", [unrelated])).length).toBe(1);
    expect((await t.query(founder, "select id from leads")).length).toBeGreaterThan(2);
    expect(await t.query(developer, "select id from leads")).toEqual([]);
    expect(await t.query(developer, "select id from lead_activities")).toEqual([]);
  });

  it("lets only the owner (or a manager) work an enquiry", async () => {
    await expectDbError(t.rpc(otherSales, "log_lead_activity", { p_lead_id: referred, p_kind: "note", p_body: "hi", p_follow_up_on: null }), /not found/);
    await expectDbError(t.rpc(otherSales, "set_lead_status", { p_lead_id: unrelated, p_status: "contacted", p_note: null }), /not found/);
    await expectDbError(t.rpc(developer, "set_lead_follow_up", { p_lead_id: unrelated, p_follow_up_on: await isoDate(1), p_note: null }), /permission/);
    await expectDbError(t.rpc(sales, "assign_lead", { p_lead_id: referred, p_owner: otherSales, p_note: null }), /permission/);
    await expectDbError(t.rpc(manager, "assign_lead", { p_lead_id: referred, p_owner: developer, p_note: null }), /only by active sales/);
    // Contacting a new enquiry marked it contacted.
    expect((await lead(referred)).status).toBe("contacted");
  });

  it("validates activities and follow-up dates", async () => {
    await expectDbError(t.rpc(sales, "log_lead_activity", { p_lead_id: referred, p_kind: "note", p_body: "  ", p_follow_up_on: null }), /write the note/);
    await expectDbError(t.rpc(sales, "log_lead_activity", { p_lead_id: referred, p_kind: "status_change", p_body: "x", p_follow_up_on: null }), /Choose note/);
    await expectDbError(t.rpc(sales, "set_lead_follow_up", { p_lead_id: referred, p_follow_up_on: await isoDate(-2), p_note: null }), /today or a later/);
    await expectDbError(t.rpc(sales, "set_lead_follow_up", { p_lead_id: referred, p_follow_up_on: await isoDate(400), p_note: null }), /next year/);
  });
});

describe("owner and attribution", () => {
  it("keeps the referrer and source when a manager reassigns the enquiry", async () => {
    const id = await leadId(await t.rpc<string>("service", "submit_public_lead", publicLead({ p_phone: "+91 99887 30001", p_referral_code: salesCode })));
    expect(await lead(id)).toMatchObject({ source: "agent_link", referred_by: sales, assigned_to: sales });

    await t.rpc(manager, "assign_lead", { p_lead_id: id, p_owner: otherSales, p_note: "Sales A is on leave" });
    expect(await lead(id)).toMatchObject({ source: "agent_link", referred_by: sales, assigned_to: otherSales });
    const [assignment] = (await activities(id)).filter((a) => a.kind === "assignment");
    expect(assignment).toMatchObject({ actor_id: manager, from_owner: sales, to_owner: otherSales, body: "Sales A is on leave" });
    const [note] = await t.admin<{ title: string }>("select title from notifications where user_id = $1 and link = $2", [otherSales, `/leads/${id}`]);
    expect(note.title).toBe("Enquiry assigned to you");

    // The new owner works it; the referrer can still see it but no longer edit it.
    await t.rpc(otherSales, "set_lead_status", { p_lead_id: id, p_status: "qualified", p_note: null });
    expect((await t.query(sales, "select id from leads where id = $1", [id])).length).toBe(1);
    await expectDbError(t.rpc(sales, "set_lead_status", { p_lead_id: id, p_status: "quote_sent", p_note: null }), /Another team member owns/);

    // Converting credits the original referrer, not the current owner.
    const projectId = await t.rpc<string>(otherSales, "convert_lead_to_project", { p_lead_id: id });
    const [project] = await t.admin<{ acquisition: string; referral_agent_id: string; sales_agent_id: string }>(
      "select acquisition, referral_agent_id, sales_agent_id from projects where id = $1",
      [projectId],
    );
    expect(project).toEqual({ acquisition: "agent_referral", referral_agent_id: sales, sales_agent_id: sales });
    expect(await lead(id)).toMatchObject({ status: "won", project_id: projectId, referred_by: sales });
    expect((await activities(id)).at(-1)).toMatchObject({ kind: "converted", from_status: "qualified", to_status: "won" });
  });

  it("never lets attribution change, even for the service role", async () => {
    const [row] = await t.admin<{ id: string }>("select id from leads where referred_by = $1 limit 1", [sales]);
    await expectDbError(t.admin("update leads set referred_by = $1 where id = $2", [otherSales, row.id]), /cannot be changed/);
    await expectDbError(t.admin("update leads set source = 'direct' where id = $1", [row.id]), /cannot be changed/);
    await expectDbError(t.query("service", "update leads set created_by = $1 where id = $2", [manager, row.id]), /cannot be changed/);
  });

  it("records who typed in a staff enquiry and credits a sales agent for it", async () => {
    const bySales = await t.rpc<string>(sales, "create_lead", {
      p_lead: { name: "Walk-in Ravi", phone: "98111 22233", email: "ravi@example.com", service: "ecommerce", follow_up_on: await isoDate(2), owner_id: manager },
    });
    // Sales cannot pick another owner.
    expect(await lead(bySales)).toMatchObject({ source: "staff_entry", created_by: sales, referred_by: sales, assigned_to: sales, follow_up_on: await isoDate(2) });

    const byManager = await t.rpc<string>(manager, "create_lead", { p_lead: { name: "Phone enquiry", phone: "98111 22244", email: "phone@example.com", service: "website", owner_id: otherSales } });
    expect(await lead(byManager)).toMatchObject({ source: "staff_entry", created_by: manager, referred_by: null, assigned_to: otherSales });
    expect((await t.query(otherSales, "select id from leads where id = $1", [byManager])).length).toBe(1);
    expect((await activities(byManager))[0]).toMatchObject({ kind: "created", actor_id: manager, to_owner: otherSales });

    await t.rpc(manager, "assign_lead", { p_lead_id: bySales, p_owner: otherSales, p_note: null });
    expect(await lead(bySales)).toMatchObject({ created_by: sales, referred_by: sales, assigned_to: otherSales });
    const projectId = await t.rpc<string>(otherSales, "convert_lead_to_project", { p_lead_id: bySales });
    const [project] = await t.admin<{ acquisition: string; referral_agent_id: string }>("select acquisition, referral_agent_id from projects where id = $1", [projectId]);
    expect(project).toEqual({ acquisition: "agent", referral_agent_id: sales });

    await expectDbError(t.rpc(developer, "create_lead", { p_lead: { name: "X", phone: "98111 22255", service: "website" } }), /permission/);
    await expectDbError(t.rpc(manager, "create_lead", { p_lead: { name: "X", phone: "98111 22255", service: "logo" } }), /service/);
  });

  it("routes call requests to management and preserves the sales referral on conversion", async () => {
    const callback = await t.rpc<string>(sales, "create_lead", {
      p_lead: {
        name: "Asha Patel",
        phone: "98111 22331",
        service: "other",
        request_type: "discussion",
        message: "Please call after 4 PM",
      },
    });
    expect(await lead(callback)).toMatchObject({ request_type: "discussion", referred_by: sales, created_by: sales, assigned_to: sales });
    const managerNotice = await t.admin<{ title: string; link: string }>(
      "select title, link from notifications where user_id = $1 and link = $2",
      [manager, `/leads/${callback}`],
    );
    const founderNotice = await t.admin<{ title: string; link: string }>(
      "select title, link from notifications where user_id = $1 and link = $2",
      [founder, `/leads/${callback}`],
    );
    expect(managerNotice).toEqual([{ title: "Client wants to discuss", link: `/leads/${callback}` }]);
    expect(founderNotice).toEqual([{ title: "Client wants to discuss", link: `/leads/${callback}` }]);

    await expectDbError(t.rpc(sales, "convert_lead_to_project", { p_lead_id: callback }), /manager or founder must handle/);
    await expectDbError(t.query("service", "update leads set request_type = 'project' where id = $1", [callback]), /request type can only change/);

    const projectId = await t.rpc<string>(manager, "convert_lead_to_project", { p_lead_id: callback });
    const [project] = await t.admin<{ acquisition: string; referral_agent_id: string; sales_agent_id: string }>(
      "select acquisition, referral_agent_id, sales_agent_id from projects where id = $1",
      [projectId],
    );
    expect(project).toEqual({ acquisition: "agent", referral_agent_id: sales, sales_agent_id: sales });
    expect(await lead(callback)).toMatchObject({ request_type: "discussion", status: "won", project_id: projectId, referred_by: sales });
  });
});

describe("follow-ups and duplicates", () => {
  it("clears a due follow-up when the customer is contacted, unless a new date is set", async () => {
    const id = await t.rpc<string>(manager, "create_lead", { p_lead: { name: "Due today", phone: "97000 00001", email: "today@example.com", service: "website", follow_up_on: await isoDate(0) } });
    await t.rpc(manager, "log_lead_activity", { p_lead_id: id, p_kind: "whatsapp", p_body: "Sent brochure", p_follow_up_on: await isoDate(5) });
    expect((await lead(id)).follow_up_on).toBe(await isoDate(5));
    await t.rpc(manager, "log_lead_activity", { p_lead_id: id, p_kind: "note", p_body: "Wants Diwali offer", p_follow_up_on: null });
    expect((await lead(id)).follow_up_on).toBe(await isoDate(5));
    // A future follow-up stays when someone calls early.
    await t.rpc(manager, "log_lead_activity", { p_lead_id: id, p_kind: "call", p_body: "", p_follow_up_on: null });
    expect((await lead(id)).follow_up_on).toBe(await isoDate(5));
    // A due one is cleared by the contact.
    await t.admin("update leads set follow_up_on = current_date - 1 where id = $1", [id]);
    await t.rpc(manager, "log_lead_activity", { p_lead_id: id, p_kind: "call", p_body: "Done", p_follow_up_on: null });
    expect((await lead(id)).follow_up_on).toBeNull();
    await t.rpc(manager, "set_lead_status", { p_lead_id: id, p_status: "lost", p_note: "No budget" });
    await expectDbError(t.rpc(manager, "set_lead_follow_up", { p_lead_id: id, p_follow_up_on: await isoDate(1), p_note: null }), /Reopen/);
  });

  it("sends each owner one reminder a day for due and overdue follow-ups", async () => {
    const overdue = await t.rpc<string>(sales, "create_lead", { p_lead: { name: "Overdue lead", phone: "97000 00002", email: "overdue@example.com", service: "website", follow_up_on: await isoDate(0) } });
    await t.admin("update leads set follow_up_on = current_date - 2 where id = $1", [overdue]);
    const later = await t.rpc<string>(sales, "create_lead", { p_lead: { name: "Later lead", phone: "97000 00003", email: "later@example.com", service: "website", follow_up_on: await isoDate(4) } });
    await expectDbError(t.rpc(manager, "send_lead_follow_up_reminders", { p_today: await isoDate(0) }), /permission denied/);

    await t.rpc("service", "send_lead_follow_up_reminders", { p_today: await isoDate(0) });
    await t.rpc("service", "send_lead_follow_up_reminders", { p_today: await isoDate(0) });
    const notes = await t.admin<{ title: string; link: string }>("select title, link from notifications where user_id = $1 and link = any($2)", [
      sales,
      [`/leads/${overdue}`, `/leads/${later}`],
    ]);
    expect(notes).toEqual([{ title: "Overdue follow-up", link: `/leads/${overdue}` }]);
  });

  it("finds enquiries with the same phone without leaking other agents' details", async () => {
    const original = await t.rpc<string>(otherSales, "create_lead", { p_lead: { name: "Anil Traders", phone: "+91 96000 12345", email: "anil@example.com", service: "website" } });
    const dup = await t.rpc<string>(sales, "create_lead", { p_lead: { name: "Anil T", phone: "096000 12345", email: "anil@example.com", service: "website" } });
    const [created] = await activities(dup);
    expect(created.body).toMatch(/possible duplicate/);

    const managerRows = await t.query<{ id: string; name: string; visible: boolean }>(manager, "select * from find_lead_duplicates($1, $2)", ["96000 12345", dup]);
    expect(managerRows).toMatchObject([{ id: original, name: "Anil Traders", visible: true }]);

    const salesRows = await t.query<{ id: string | null; name: string | null; visible: boolean }>(sales, "select * from find_lead_duplicates($1, $2)", ["96000 12345", dup]);
    expect(salesRows).toMatchObject([{ id: null, name: null, visible: false }]);
    expect(await t.query(sales, "select * from find_lead_duplicates($1, null)", ["123"])).toEqual([]);
    await expectDbError(t.query(developer, "select * from find_lead_duplicates($1, null)", ["9600012345"]), /permission/);
  });
});
