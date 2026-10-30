import { beforeAll, describe, expect, it } from "vitest";
import { createTestDb, expectDbError, intakePayload, payProject, type TestDb } from "./harness";

let t: TestDb;
let founder: string, manager: string, sales: string, dev: string, client: string, otherClient: string;

beforeAll(async () => {
  t = await createTestDb({ salesHandoffGate: false });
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
  await payProject(t, id, manager, founder);
  await t.rpc(manager, "assign_project", { p_project_id: id, p_developer_id: dev });
  await t.rpc(dev, "transition_project", { p_project_id: id, p_to: "in_progress" });
  await t.rpc(dev, "set_project_links", {
    p_project_id: id,
    p_repo_url: "https://github.com/zep/payment-integrity",
    p_preview_url: "https://preview.example.com",
    p_live_url: null,
  });
  await t.rpc(dev, "transition_project", { p_project_id: id, p_to: "internal_review" });
  await t.rpc(manager, "transition_project", { p_project_id: id, p_to: "ready_for_delivery" });
  return id;
}

async function readyLegacyProject() {
  const id = await t.rpc<string>(sales, "save_project_draft", { p_project_id: null, ...intakePayload() });
  await t.admin("update projects set payment_plan_version = 0 where id = $1", [id]);
  await t.rpc(sales, "submit_project", { p_project_id: id });
  await t.rpc(manager, "assign_project", { p_project_id: id, p_developer_id: dev });
  await t.rpc(dev, "transition_project", { p_project_id: id, p_to: "in_progress" });
  await t.rpc(dev, "set_project_links", { p_preview_url: null, p_live_url: "https://site.example.com", p_project_id: id });
  await t.rpc(dev, "transition_project", { p_project_id: id, p_to: "internal_review" });
  await t.rpc(manager, "transition_project", { p_project_id: id, p_to: "ready_for_delivery" });
  return id;
}

describe("no delivery without payment through the official link", () => {
  it("blocks managers from delivering or completing unpaid work", async () => {
    const id = await readyProject();
    expect(await t.rpc(manager, "project_payment_clearance", { p_project_id: id })).toMatch(/final payment is still waiting/);
    await t.admin("update projects set live_url = 'https://site.example.com' where id = $1", [id]);
    await expectDbError(t.rpc(manager, "transition_project", { p_project_id: id, p_to: "delivered" }), /final payment is still waiting/);
  });

  it("creates one auto-approved final request and rejects duplicates", async () => {
    const id = await readyProject();
    const [final] = await t.admin<{ id: string; status: string; amount: number; approved_by: string | null }>(
      "select id, status, amount, approved_by from payments where project_id = $1 and kind = 'final'",
      [id],
    );
    expect(final).toMatchObject({ status: "approved", approved_by: null, amount: 1100000 }); // INR 16,000 − rounded booking payment (INR 5,000)
    const linkId = `plink_${crypto.randomUUID().slice(0, 12)}`;
    await t.rpc("service", "attach_payment_link", {
      p_payment_id: final.id,
      p_mode: "test",
      p_link_id: linkId,
      p_link_url: "https://rzp.io/i/final",
      p_expires_at: null,
      p_actor: manager,
    });
    const [linked] = await t.admin<{ status: string; razorpay_payment_link_id: string }>(
      "select status, razorpay_payment_link_id from payments where id = $1",
      [final.id],
    );
    expect(linked).toEqual({ status: "created", razorpay_payment_link_id: linkId });
    expect(await t.admin("select id from notifications where user_id = $1 and title = 'Final payment link sent' and link = $2", [founder, `/payments/${final.id}`])).toHaveLength(1);
    await expectDbError(t.rpc(manager, "request_payment", {
      p_project_id: id,
      p_kind: "final",
      p_amount: final.amount,
      p_currency: "INR",
      p_description: "Duplicate final",
      p_notify_customer: false,
    }), /already exists/);
    await expectDbError(t.rpc(sales, "request_payment", {
      p_project_id: id,
      p_kind: "final",
      p_amount: final.amount,
      p_currency: "INR",
      p_description: "Unauthorized",
      p_notify_customer: false,
    }), /permission/);
    await expectDbError(t.rpc(dev, "request_payment", {
      p_project_id: id,
      p_kind: "final",
      p_amount: final.amount,
      p_currency: "INR",
      p_description: "Unauthorized",
      p_notify_customer: false,
    }), /permission/);
    expect(await t.admin("select id from notifications where user_id = $1 and title = 'Payment request needs approval' and link = $2", [founder, `/payments/${final.id}`])).toEqual([]);
  });

  it("rejects final requests before preview approval and wrong balances", async () => {
    const id = await t.rpc<string>(sales, "save_project_draft", { p_project_id: null, ...intakePayload() });
    await t.rpc(sales, "submit_project", { p_project_id: id });
    await payProject(t, id, manager, founder);
    await t.rpc(manager, "assign_project", { p_project_id: id, p_developer_id: dev });
    await expectDbError(t.rpc(manager, "request_payment", {
      p_project_id: id, p_kind: "final", p_amount: 1100000, p_currency: "INR", p_description: "Too early", p_notify_customer: false,
    }), /after the manager approves the preview/);
    await expectDbError(t.rpc(manager, "request_payment", {
      p_project_id: id, p_kind: "advance", p_amount: 400000, p_currency: "INR", p_description: "Wrong amount", p_notify_customer: false,
    }), /booking payment is INR/);
  });

  it("requires founder approval for the final balance after a confirmed booking refund", async () => {
    const id = await t.rpc<string>(sales, "save_project_draft", { p_project_id: null, ...intakePayload() });
    await t.rpc(sales, "submit_project", { p_project_id: id });
    const advanceId = await payProject(t, id, manager, founder);
    await t.rpc(manager, "assign_project", { p_project_id: id, p_developer_id: dev });
    await t.rpc(dev, "transition_project", { p_project_id: id, p_to: "in_progress" });
    await t.rpc(dev, "set_project_links", {
      p_project_id: id,
      p_repo_url: "https://github.com/zep/refunded-project",
      p_preview_url: "https://preview.example.com/refunded-project",
      p_live_url: null,
    });

    const refundId = await t.rpc<string>(manager, "request_refund", {
      p_payment_id: advanceId,
      p_amount: 100000,
      p_reason: "Client approved partial refund",
    });
    await t.rpc(founder, "review_refund_request", { p_refund_id: refundId, p_approve: true, p_note: "Approved" });
    await t.rpc("service", "begin_refund_processing", { p_refund_id: refundId, p_actor: founder });
    await t.rpc("service", "record_refund_submission", {
      p_refund_id: refundId,
      p_razorpay_refund_id: "rfnd_final_review",
      p_actor: founder,
    });
    const [advance] = await t.admin<{ razorpay_payment_link_id: string; razorpay_payment_id: string }>(
      "select razorpay_payment_link_id, razorpay_payment_id from payments where id = $1",
      [advanceId],
    );
    await t.rpc("service", "apply_payment_event", {
      p_event_id: `evt_refund_${crypto.randomUUID()}`,
      p_event_type: "refund.processed",
      p_link_id: advance.razorpay_payment_link_id,
      p_order_id: null,
      p_provider_payment_id: advance.razorpay_payment_id,
      p_reference: null,
      p_amount: null,
      p_currency: "INR",
      p_refund_id: "rfnd_final_review",
      p_refund_amount: 100000,
      p_occurred_at: new Date().toISOString(),
      p_summary: {},
    });

    await t.rpc(dev, "transition_project", { p_project_id: id, p_to: "internal_review" });
    await t.rpc(manager, "transition_project", { p_project_id: id, p_to: "ready_for_delivery" });

    const [final] = await t.admin<{ id: string; status: string; approved_by: string | null; amount: number }>(
      "select id, status, approved_by, amount from payments where project_id = $1 and kind = 'final'",
      [id],
    );
    expect(final).toMatchObject({ status: "awaiting_approval", approved_by: null, amount: 1200000 }); // INR 16,000 − (INR 5,000 − INR 1,000 refunded)
    await expectDbError(t.rpc(manager, "review_payment_request", {
      p_payment_id: final.id,
      p_approve: true,
      p_note: null,
    }), /permission/);
    await t.rpc(founder, "review_payment_request", { p_payment_id: final.id, p_approve: true, p_note: "Reviewed after refund" });
    const [approved] = await t.admin<{ status: string; approved_by: string }>(
      "select status, approved_by from payments where id = $1",
      [final.id],
    );
    expect(approved).toEqual({ status: "approved", approved_by: founder });
  });

  it("blocks delivery while the final payment is unpaid", async () => {
    const id = await readyProject();
    await t.admin("update projects set live_url = 'https://site.example.com' where id = $1", [id]);
    await expectDbError(t.rpc(manager, "transition_project", { p_project_id: id, p_to: "delivered" }), /final payment is still waiting/);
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
    await t.rpc(manager, "set_project_links", { p_project_id: id, p_preview_url: "https://preview.example.com", p_live_url: "https://site.example.com" });
    expect(await t.rpc(manager, "project_payment_clearance", { p_project_id: id })).toBeNull();
    await t.rpc(manager, "transition_project", { p_project_id: id, p_to: "delivered" });
    await t.rpc(manager, "transition_project", { p_project_id: id, p_to: "completed" });
  });

  it("lets only the founder override, with a reason that is audited", async () => {
    const id = await readyLegacyProject();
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
