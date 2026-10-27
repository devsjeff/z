import { beforeAll, describe, expect, it } from "vitest";
import { createTestDb, expectDbError, intakePayload, type TestDb } from "./harness";

let t: TestDb;
let founder: string, manager: string, sales: string, sales2: string, dev: string;

const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());

async function saveLead(actor: string, name: string) {
  return t.rpc<string>(actor, "create_lead", {
    p_lead: {
      name,
      phone: `+91 9${Math.floor(100000000 + Math.random() * 899999999)}`,
      email: "customer@example.com",
      business_name: `${name} Gym`,
      category: "gym_fitness",
      city: "Indore",
      service: "website",
      message: "",
      owner_id: "",
      follow_up_on: "",
      request_type: "project",
    },
  });
}

type Numbers = { calls: number; interested: number; new_leads: number; payouts_to_review?: number; sales: { id: string; calls: number; new_leads: number }[] };

beforeAll(async () => {
  t = await createTestDb();
  founder = await t.createStaff("founder", "Fiona Founder");
  manager = await t.createStaff("manager", "Manu Manager");
  sales = await t.createStaff("sales", "Sita Sales");
  sales2 = await t.createStaff("sales", "Sunil Sales");
  dev = await t.createStaff("developer", "Dev Dutta");
});

describe("daily check", () => {
  it("is for the founder and managers only, and payouts/refunds are founder-only", async () => {
    const mine = await t.rpc<{ today: Numbers; yesterday: Numbers }>(founder, "get_daily_check");
    expect(mine.today).toHaveProperty("payouts_to_review");
    expect(mine.yesterday).toHaveProperty("calls");
    const managers = await t.rpc<{ today: Numbers }>(manager, "get_daily_check");
    expect(managers.today).not.toHaveProperty("payouts_to_review");
    expect(managers.today).not.toHaveProperty("refunds_to_decide");
    await expectDbError(t.rpc(sales, "get_daily_check"), /permission/i);
    await expectDbError(t.rpc(dev, "get_daily_check"), /permission/i);
  });

  it("counts today's calls, new clients and interested per sales person", async () => {
    const before = (await t.rpc<{ today: Numbers }>(founder, "get_daily_check")).today;
    const lead = await saveLead(sales, "Ravi");
    await saveLead(sales, "Mohan");
    await t.rpc(sales, "record_lead_call", { p_lead_id: lead, p_outcome: "interested", p_note: null, p_callback_at: null });
    const now = (await t.rpc<{ today: Numbers }>(founder, "get_daily_check")).today;
    expect(now.calls - before.calls).toBe(1);
    expect(now.interested - before.interested).toBe(1);
    expect(now.new_leads - before.new_leads).toBe(2);
    const sita = now.sales.find((s) => s.id === sales)!;
    expect(sita).toMatchObject({ calls: 1, new_leads: 2 });
    // The busiest sales person is listed first; someone with no calls is still listed.
    expect(now.sales[0].id).toBe(sales);
    expect(now.sales.some((s) => s.id === sales2 && s.calls === 0)).toBe(true);
  });
});

describe("morning summary", () => {
  it("can only be sent by the server", async () => {
    await expectDbError(t.rpc(founder, "send_daily_digest", { p_today: today() }), /permission denied/);
    await expectDbError(t.rpc("anon", "send_daily_digest", { p_today: today() }), /permission denied/);
  });

  it("reaches founder, managers and sales once a day — never developers", async () => {
    const sent = await t.rpc<number>("service", "send_daily_digest", { p_today: today() });
    expect(sent).toBe(4);
    expect(await t.rpc<number>("service", "send_daily_digest", { p_today: today() })).toBe(0);

    const rows = await t.admin<{ user_id: string; title: string; body: string; link: string }>(
      "select user_id, title, body, link from notifications where title like 'Good morning%'",
    );
    expect(rows.find((r) => r.user_id === dev)).toBeUndefined();
    const forFounder = rows.find((r) => r.user_id === founder)!;
    expect(forFounder.link).toBe("/dashboard");
    expect(forFounder.body).toMatch(/Yesterday: \d+ calls/);
    // Sita has saved clients due for a call; Sunil has none and is sent to Find clients.
    expect(rows.find((r) => r.user_id === sales)).toMatchObject({ link: "/calls" });
    expect(rows.find((r) => r.user_id === sales2)).toMatchObject({ link: "/find-clients", title: "Good morning — find new clients today" });
  });
});

describe("morning reminders for sales and payouts", () => {
  it("tells sales their call level and reminds anyone with earnings to add a UPI ID", async () => {
    const tomorrow = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date(Date.now() + 86400_000));
    const projectId = await t.rpc<string>(sales2, "save_project_draft", { p_project_id: null, ...intakePayload() });
    await t.rpc(founder, "add_earnings_adjustment", { p_beneficiary_id: dev, p_project_id: projectId, p_amount: 50000, p_reason: "Test credit for reminder" });
    await t.rpc("service", "send_daily_digest", { p_today: tomorrow });
    const upi = await t.admin<{ user_id: string }>("select user_id from notifications where title = 'Add your UPI ID to get paid'");
    expect(upi.map((r) => r.user_id)).toEqual([dev]);
    const [sita] = await t.admin<{ body: string }>(
      "select body from notifications where user_id = $1 and title like 'Good morning%' order by created_at desc limit 1",
      [sales],
    );
    expect(sita.body).toMatch(/too few\. Aim for 80/);
    // Developers still get no sales summary.
    expect(await t.admin("select id from notifications where user_id = $1 and title like 'Good morning%'", [dev])).toEqual([]);
  });
});
