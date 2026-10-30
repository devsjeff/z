import { beforeAll, describe, expect, it } from "vitest";
import { createTestDb, expectDbError, intakePayload, type TestDb } from "./harness";

let t: TestDb;
let founder: string, manager: string, sales: string, otherSales: string, client: string;
let salesCode: string;

const lead = (overrides: Record<string, unknown> = {}) => ({
  p_name: "Ravi Kumar",
  p_phone: "+91 98765 11111",
  p_email: "ravi@example.com",
  p_business_name: "Ravi Sweets",
  p_category: "restaurant",
  p_city: "Indore",
  p_service: "website",
  p_template_id: "cafe-casual",
  p_message: "Need a menu website",
  p_referral_code: null,
  p_ip_hash: null,
  ...overrides,
});

beforeAll(async () => {
  t = await createTestDb({ salesHandoffGate: false });
  founder = await t.createStaff("founder");
  manager = await t.createStaff("manager");
  sales = await t.createStaff("sales");
  otherSales = await t.createStaff("sales");
  client = await t.createStaff("client" as never);
  // Profiles created directly get a referral code from the trigger.
  const [row] = await t.admin<{ referral_code: string }>("select referral_code from profiles where id = $1", [sales]);
  salesCode = row.referral_code;
});

describe("public enquiries", () => {
  it("records direct enquiries and silently credits agent referral links", async () => {
    expect(salesCode).toMatch(/^[A-Z0-9]{8}$/);
    const direct = await t.rpc<string>("service", "submit_public_lead", lead());
    const referred = await t.rpc<string>("service", "submit_public_lead", lead({ p_phone: "+91 98765 22222", p_referral_code: salesCode }));
    const bogus = await t.rpc<string>("service", "submit_public_lead", lead({ p_phone: "+91 98765 33333", p_referral_code: "ZZZZZZZZ" }));
    const rows = await t.admin<{ reference: string; source: string; referred_by: string | null }>(
      "select reference, source, referred_by from leads where reference = any($1) order by created_at",
      [[direct, referred, bogus]],
    );
    expect(rows.map((r) => [r.source, r.referred_by])).toEqual([
      ["direct", null],
      ["agent_link", sales],
      ["direct", null],
    ]);
  });

  it("can only be submitted through the server (service role) and is rate limited", async () => {
    await expectDbError(t.rpc(founder, "submit_public_lead", lead({ p_phone: "+91 98765 44444" })), /permission denied/);
    await expectDbError(t.rpc("service", "submit_public_lead", lead({ p_phone: "+91 98765 44445", p_email: "" })), /valid client email is required/);
    for (let i = 0; i < 2; i++) await t.rpc("service", "submit_public_lead", lead({ p_phone: "+91 98765 55555" }));
    await t.rpc("service", "submit_public_lead", lead({ p_phone: "+91 98765 55555" }));
    await expectDbError(t.rpc("service", "submit_public_lead", lead({ p_phone: "+91 98765 55555" })), /already received/);
  });

  it("shows enquiries to managers, and to a sales agent only for their own referrals", async () => {
    expect((await t.query(manager, "select id from leads")).length).toBeGreaterThan(2);
    const mine = await t.query<{ referred_by: string }>(sales, "select referred_by from leads");
    expect(mine.length).toBe(1);
    expect(mine[0].referred_by).toBe(sales);
    expect(await t.query(otherSales, "select id from leads")).toEqual([]);
    expect(await t.query(client, "select id from leads")).toEqual([]);
    await expectDbError(t.query(manager, "update leads set status = 'lost'"), /permission denied/);
  });
});

describe("commission and direct-customer discount", () => {
  it("converts a direct enquiry with the discount and a referred one with the agent's commission", async () => {
    const [direct] = await t.admin<{ id: string }>("select id from leads where source = 'direct' order by created_at limit 1");
    const [referred] = await t.admin<{ id: string }>("select id from leads where source = 'agent_link' limit 1");
    await expectDbError(t.rpc(otherSales, "convert_lead_to_project", { p_lead_id: referred.id }), /not found/);

    const p1 = await t.rpc<string>(manager, "convert_lead_to_project", { p_lead_id: direct.id });
    const p2 = await t.rpc<string>(sales, "convert_lead_to_project", { p_lead_id: referred.id });
    const rows = await t.admin<{ id: string; acquisition: string; referral_agent_id: string | null; sales_agent_id: string; commission_percent: string | null; discount_percent: string | null; status: string }>(
      "select id, acquisition, referral_agent_id, sales_agent_id, commission_percent::text, discount_percent::text, status from projects where id = any($1)",
      [[p1, p2]],
    );
    const a = rows.find((r) => r.id === p1)!;
    const b = rows.find((r) => r.id === p2)!;
    expect(a).toMatchObject({ acquisition: "direct", referral_agent_id: null, sales_agent_id: manager, commission_percent: null, discount_percent: "10.00", status: "draft" });
    expect(b).toMatchObject({ acquisition: "agent_referral", referral_agent_id: sales, sales_agent_id: sales, commission_percent: "30.00", discount_percent: null });
    // Converting twice returns the same project.
    expect(await t.rpc(manager, "convert_lead_to_project", { p_lead_id: direct.id })).toBe(p1);
  });

  it("credits projects filed by a sales agent, and treats manager-created projects as direct", async () => {
    const bySales = await t.rpc<string>(sales, "save_project_draft", { p_project_id: null, ...intakePayload() });
    const byManager = await t.rpc<string>(manager, "save_project_draft", { p_project_id: null, ...intakePayload() });
    const rows = await t.admin<{ id: string; acquisition: string; commission_percent: string | null; discount_percent: string | null }>(
      "select id, acquisition, commission_percent::text, discount_percent::text from projects where id = any($1)",
      [[bySales, byManager]],
    );
    expect(rows.find((r) => r.id === bySales)).toMatchObject({ acquisition: "agent", commission_percent: "30.00", discount_percent: null });
    expect(rows.find((r) => r.id === byManager)).toMatchObject({ acquisition: "direct", commission_percent: null, discount_percent: "10.00" });

    await expectDbError(t.rpc(sales, "set_project_acquisition", { p_project_id: bySales, p_acquisition: "direct", p_agent_id: null, p_reason: "Customer came to the office directly" }), /permission/);
    await t.rpc(manager, "set_project_acquisition", { p_project_id: byManager, p_acquisition: "agent", p_agent_id: otherSales, p_reason: "Agent brought this customer to the office" });
    const [fixed] = await t.admin<{ acquisition: string; referral_agent_id: string }>("select acquisition, referral_agent_id from projects where id = $1", [byManager]);
    expect(fixed).toEqual({ acquisition: "agent", referral_agent_id: otherSales });
  });

  it("never shows commission or discount to clients", async () => {
    const id = await t.rpc<string>(sales, "save_project_draft", { p_project_id: null, ...intakePayload() });
    await t.rpc(sales, "submit_project", { p_project_id: id });
    await t.rpc(manager, "grant_client_project_access", { p_user_id: client, p_project_id: id });
    const text = JSON.stringify(await t.rpc(client, "get_client_project", { p_project_id: id }));
    expect(text).not.toMatch(/commission|discount|acquisition|referral/);
  });

  it("lets only the founder change percentages, within limits", async () => {
    await expectDbError(t.rpc(manager, "update_app_setting", { p_key: "direct_discount_percent", p_value: 15 }), /permission/);
    await expectDbError(t.rpc(founder, "update_app_setting", { p_key: "direct_discount_percent", p_value: 80 }), /between 0 and 50/);
    await t.rpc(founder, "update_app_setting", { p_key: "direct_discount_percent", p_value: 12.5 });
  });
});

describe("internal rates stay internal", () => {
  it("hides commission and discount settings from client accounts", async () => {
    const forClient = await t.query<{ key: string }>(client, "select key from app_settings order by key");
    expect(forClient.map((r) => r.key)).not.toContain("agent_commission_percent");
    expect(forClient.map((r) => r.key)).not.toContain("direct_discount_percent");
    expect(forClient.map((r) => r.key)).toContain("agency_name");
    const forSales = await t.query<{ key: string }>(sales, "select key from app_settings");
    expect(forSales.map((r) => r.key)).toContain("agent_commission_percent");
  });

  it("lets only the founder change the rates, within 0-50%", async () => {
    await t.rpc(founder, "update_app_setting", { p_key: "agent_commission_percent", p_value: 12.5 });
    await expectDbError(t.rpc(founder, "update_app_setting", { p_key: "direct_discount_percent", p_value: 75 }), /between 0 and 50/);
    await expectDbError(t.rpc(manager, "update_app_setting", { p_key: "direct_discount_percent", p_value: 5 }), /permission|not allowed|founder/i);
    await t.rpc(founder, "update_app_setting", { p_key: "agent_commission_percent", p_value: 10 });
  });
});
