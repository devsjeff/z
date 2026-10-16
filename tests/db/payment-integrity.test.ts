import { beforeAll, describe, expect, it } from "vitest";
import { createTestDb, expectDbError, intakePayload, payProject, type TestDb } from "./harness";

let t: TestDb;
let founder: string, manager: string, sales: string, dev: string, client: string, otherClient: string;

beforeAll(async () => {
  t = await createTestDb();
  founder = await t.createStaff("founder");
  manager = await t.createStaff("manager");
  sales = await t.createStaff("sales");
  dev = await t.createStaff("developer");
  client = await t.createStaff("client" as never);
  otherClient = await t.createStaff("client" as never);
  await t.rpc(founder, "update_app_setting", { p_key: "developer_capacity", p_value: 20 });
});

/** A project at "ready for delivery" with a live URL. */
async function readyProject() {
  const id = await t.rpc<string>(sales, "save_project_draft", { p_project_id: null, ...intakePayload() });
  await t.rpc(sales, "submit_project", { p_project_id: id });
  await t.rpc(manager, "assign_project", { p_project_id: id, p_developer_id: dev });
  await t.rpc(dev, "transition_project", { p_project_id: id, p_to: "in_progress" });
  await t.rpc(dev, "set_project_links", { p_project_id: id, p_preview_url: null, p_live_url: "https://site.example.com" });
  await t.rpc(dev, "transition_project", { p_project_id: id, p_to: "internal_review" });
  await t.rpc(manager, "transition_project", { p_project_id: id, p_to: "ready_for_delivery" });
  return id;
}

describe("no delivery without payment through the official link", () => {
  it("blocks managers from delivering or completing unpaid work", async () => {
    const id = await readyProject();
    expect(await t.rpc(manager, "project_payment_clearance", { p_project_id: id })).toMatch(/No payment has been received/);
    await expectDbError(t.rpc(manager, "transition_project", { p_project_id: id, p_to: "delivered" }), /Only the founder can override/);
  });

  it("blocks delivery while a payment request is still open, even after an earlier payment", async () => {
    const id = await readyProject();
    await payProject(t, id, manager, founder, 300000);
    await t.rpc(manager, "request_payment", {
      p_project_id: id,
      p_kind: "final",
      p_amount: 200000,
      p_currency: "INR",
      p_description: "Balance",
      p_notify_customer: false,
    });
    await expectDbError(t.rpc(manager, "transition_project", { p_project_id: id, p_to: "delivered" }), /still unpaid/);
  });

  it("allows delivery once paid, and nobody can fake the payment", async () => {
    const id = await readyProject();
    // Staff cannot write payments directly.
    for (const who of [manager, sales, dev]) {
      await expectDbError(t.query(who, "update payments set status = 'paid', amount_paid = 1 where project_id = $1", [id]), /permission denied/);
      await expectDbError(
        t.rpc(who, "apply_payment_event", {
          p_event_id: "evt_fake",
          p_event_type: "payment_link.paid",
          p_link_id: "plink_fake",
          p_order_id: null,
          p_provider_payment_id: "pay_fake",
          p_reference: null,
          p_amount: 1,
          p_currency: "INR",
          p_refund_id: null,
          p_refund_amount: null,
          p_occurred_at: new Date().toISOString(),
          p_summary: {},
        }),
        /permission denied/,
      );
    }
    await payProject(t, id, manager, founder);
    expect(await t.rpc(manager, "project_payment_clearance", { p_project_id: id })).toBeNull();
    await t.rpc(manager, "transition_project", { p_project_id: id, p_to: "delivered" });
    await t.rpc(manager, "transition_project", { p_project_id: id, p_to: "completed" });
  });

  it("lets only the founder override, with a reason that is audited", async () => {
    const id = await readyProject();
    await expectDbError(t.rpc(founder, "transition_project", { p_project_id: id, p_to: "delivered" }), /add a note/);
    await t.rpc(founder, "transition_project", { p_project_id: id, p_to: "delivered", p_note: "Paid by cheque, deposited to company account" });
    const [log] = await t.admin<{ metadata: { reason: string } }>(
      "select metadata from audit_logs where action = 'project.payment_override' and entity_id = $1",
      [id],
    );
    expect(log.metadata.reason).toMatch(/cheque/);
    // Founder-only audit log; nobody else can read it.
    expect(await t.query(manager, "select id from audit_logs where action = 'project.payment_override'")).toEqual([]);
  });
});

describe("payment concerns go to the founder only", () => {
  it("lets a client report a concern that only the founder (and the reporter) can see", async () => {
    const ref = await t.rpc<string>(client, "report_payment_concern", { p_message: "Someone asked me to pay on a personal UPI ID" });
    expect(ref).toMatch(/^PC-/);
    expect(await t.query(founder, "select id from payment_concerns")).toHaveLength(1);
    expect(await t.query(client, "select id from payment_concerns")).toHaveLength(1);
    for (const who of [manager, sales, dev, otherClient]) {
      expect(await t.query(who, "select id from payment_concerns")).toEqual([]);
    }
    const told = await t.admin("select id from notifications where user_id = $1 and title = 'Payment concern reported'", [founder]);
    expect(told).toHaveLength(1);
    const managerTold = await t.admin("select id from notifications where user_id = $1 and title = 'Payment concern reported'", [manager]);
    expect(managerTold).toEqual([]);
  });

  it("validates input, limits spam and lets only the founder update status", async () => {
    await expectDbError(t.rpc(client, "report_payment_concern", { p_message: "short" }), /10 to 2000/);
    await expectDbError(t.query(client, "insert into payment_concerns (reported_by, message) values ($1, 'direct insert attempt')", [client]), /permission denied/);
    const [row] = await t.admin<{ id: string }>("select id from payment_concerns limit 1");
    await expectDbError(t.rpc(manager, "update_payment_concern", { p_id: row.id, p_status: "resolved" }), /permission|not allowed/i);
    await t.rpc(founder, "update_payment_concern", { p_id: row.id, p_status: "investigating", p_note: "Calling the client" });
    for (let i = 0; i < 4; i++) await t.rpc(sales, "report_payment_concern", { p_message: `Concern number ${i} about payments` });
    await t.rpc(sales, "report_payment_concern", { p_message: "Concern number 5 about payments" });
    await expectDbError(t.rpc(sales, "report_payment_concern", { p_message: "Concern number 6 about payments" }), /several reports/);
  });
});
