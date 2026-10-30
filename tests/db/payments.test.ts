import { beforeAll, describe, expect, it } from "vitest";
import { createTestDb, expectDbError, intakePayload, type TestDb } from "./harness";

let t: TestDb;
let founder: string, manager: string, sales: string, dev: string;
let projectId: string;

beforeAll(async () => {
  t = await createTestDb({ salesHandoffGate: false, fixedPrices: false });
  founder = await t.createStaff("founder");
  manager = await t.createStaff("manager");
  sales = await t.createStaff("sales");
  dev = await t.createStaff("developer");
  projectId = await t.rpc<string>(sales, "save_project_draft", { p_project_id: null, ...intakePayload() });
  await t.rpc(sales, "submit_project", { p_project_id: projectId });
  // These tests cover the grandfathered one-request review flow; staged final
  // payment approval is exercised in payment-integrity.test.ts.
  await t.admin("update projects set payment_plan_version = 0, quote_amount = 10000000000 where id = $1", [projectId]);
  await t.rpc(manager, "assign_project", { p_project_id: projectId, p_developer_id: dev });
});

let eventSeq = 0;
function event(overrides: Partial<Record<string, unknown>> = {}) {
  eventSeq += 1;
  return {
    p_event_id: `evt_test_${eventSeq}`,
    p_event_type: "payment_link.paid",
    p_link_id: null,
    p_order_id: null,
    p_provider_payment_id: null,
    p_reference: null,
    p_amount: null,
    p_currency: "INR",
    p_refund_id: null,
    p_refund_amount: null,
    p_occurred_at: new Date().toISOString(),
    p_summary: {},
    ...overrides,
  };
}

/** Create a payment request, approve it and attach a (test-mode) link. */
async function linkedPayment(amount = 500000) {
  const id = await t.rpc<string>(manager, "request_payment", {
    p_project_id: projectId,
    p_kind: "advance",
    p_amount: amount,
    p_currency: "INR",
    p_description: "50% advance",
    p_notify_customer: false,
  });
  await t.rpc(founder, "review_payment_request", { p_payment_id: id, p_approve: true, p_note: null });
  const linkId = `plink_${crypto.randomUUID().slice(0, 12)}`;
  await t.rpc("service", "attach_payment_link", {
    p_payment_id: id,
    p_mode: "test",
    p_link_id: linkId,
    p_link_url: "https://rzp.io/i/test",
    p_expires_at: null,
    p_actor: founder,
  });
  return { id, linkId, amount };
}

async function payment(id: string) {
  const [row] = await t.admin<{ status: string; amount_paid: string; amount_refunded: string; razorpay_payment_id: string | null }>(
    "select status, amount_paid::text, amount_refunded::text, razorpay_payment_id from payments where id = $1",
    [id],
  );
  return row;
}

describe("payment requests and approval", () => {
  it("only founders approve; managers and developers cannot", async () => {
    const id = await t.rpc<string>(manager, "request_payment", {
      p_project_id: projectId, p_kind: "final", p_amount: 100000, p_currency: "INR", p_description: "", p_notify_customer: false,
    });
    await expectDbError(t.rpc(manager, "review_payment_request", { p_payment_id: id, p_approve: true }), /permission/);
    await expectDbError(t.rpc(dev, "review_payment_request", { p_payment_id: id, p_approve: true }), /permission/);
    await expectDbError(t.rpc(founder, "review_payment_request", { p_payment_id: id, p_approve: false }), /reason/);
    await t.rpc(founder, "review_payment_request", { p_payment_id: id, p_approve: false, p_note: "Wrong amount" });
    expect((await payment(id)).status).toBe("rejected");
    await expectDbError(t.rpc(founder, "review_payment_request", { p_payment_id: id, p_approve: true }), /already been reviewed/);
  });

  it("does not let developers or sales request payments", async () => {
    for (const who of [dev, sales]) {
      await expectDbError(
        t.rpc(who, "request_payment", {
          p_project_id: projectId, p_kind: "final", p_amount: 100, p_currency: "INR", p_description: "", p_notify_customer: false,
        }),
        /permission/,
      );
    }
  });

  it("never lets staff mark a payment paid by editing the table", async () => {
    const { id } = await linkedPayment();
    for (const who of [founder, manager, dev]) {
      await expectDbError(t.query(who, "update payments set status = 'paid' where id = $1", [id]), /permission denied/);
    }
    expect((await payment(id)).status).toBe("created");
  });

  it("keeps full payment rows private and returns a minimal summary only for assigned staff", async () => {
    const { id } = await linkedPayment();
    for (const who of [sales, dev]) {
      expect(await t.query(who, "select id from payments where project_id = $1", [projectId])).toEqual([]);
    }
    expect(await t.query(manager, "select id from payments where id = $1", [id])).toHaveLength(1);
    const summary = await t.rpc<Record<string, unknown>[]>(dev, "get_project_payment_summaries", { p_project_id: projectId });
    expect(summary).toContainEqual(expect.objectContaining({ id, kind: "advance", status: "created" }));
    expect(summary[0]).not.toHaveProperty("amount");
    expect(summary[0]).toHaveProperty("payment_link_url", null);
    const salesSummary = await t.rpc<Record<string, unknown>[]>(sales, "get_project_payment_summaries", { p_project_id: projectId });
    const salesPayment = salesSummary.find((row) => row.id === id);
    expect(salesPayment).toMatchObject({ payment_link_url: "https://rzp.io/i/test", amount: 500000, currency: "INR" });
    await expectDbError(t.rpc(dev, "get_project_payment_summaries", { p_project_id: "00000000-0000-0000-0000-000000000000" }), /Project not found/);
    expect(await t.query(sales, "select id from payment_webhook_events")).toEqual([]);
    expect(await t.query(sales, "select id from refund_requests")).toEqual([]);
  });
});

describe("verified provider events", () => {
  it("marks a payment paid when amount and currency match", async () => {
    const { id, linkId, amount } = await linkedPayment();
    const result = await t.rpc<{ result: string }>(
      "service",
      "apply_payment_event",
      event({ p_link_id: linkId, p_amount: amount, p_provider_payment_id: "pay_ok_1" }),
    );
    expect(result.result).toBe("processed");
    const p = await payment(id);
    expect(p.status).toBe("paid");
    expect(p.amount_paid).toBe(String(amount));
    expect(p.razorpay_payment_id).toBe("pay_ok_1");
  });

  it("ignores duplicate events (same event id) without repeating side effects", async () => {
    const { id, linkId, amount } = await linkedPayment();
    const e = event({ p_link_id: linkId, p_amount: amount, p_provider_payment_id: "pay_dup_1" });
    await t.rpc("service", "apply_payment_event", e);
    const second = await t.rpc<{ result: string }>("service", "apply_payment_event", e);
    expect(second.result).toBe("duplicate");
    const [{ n }] = await t.admin<{ n: number }>(
      "select count(*)::int as n from payment_webhook_events where provider_event_id = $1",
      [e.p_event_id],
    );
    expect(n).toBe(1);
    const [{ notes }] = await t.admin<{ notes: number }>(
      "select count(*)::int as notes from audit_logs where entity_id = $1 and action = 'payment.event_applied'",
      [id],
    );
    expect(notes).toBe(1);
  });

  it("does not regress status when events arrive out of order", async () => {
    const { id, linkId, amount } = await linkedPayment();
    await t.rpc("service", "apply_payment_event", event({ p_link_id: linkId, p_amount: amount, p_provider_payment_id: "pay_ooo" }));
    // A late "failed" or "authorized" event must not undo the payment.
    await t.rpc("service", "apply_payment_event", event({ p_event_type: "payment.failed", p_provider_payment_id: "pay_ooo" }));
    await t.rpc("service", "apply_payment_event", event({ p_event_type: "payment.authorized", p_provider_payment_id: "pay_ooo" }));
    await t.rpc("service", "apply_payment_event", event({ p_event_type: "payment_link.expired", p_link_id: linkId }));
    expect((await payment(id)).status).toBe("paid");
  });

  it("refuses to mark paid on an amount mismatch and opens an issue", async () => {
    const { id, linkId, amount } = await linkedPayment();
    const r = await t.rpc<{ outcome: string }>("service", "apply_payment_event", event({ p_link_id: linkId, p_amount: amount - 1 }));
    expect(r.outcome).toMatch(/mismatch/);
    expect((await payment(id)).status).toBe("created");
    const issues = await t.admin<{ title: string; priority: string }>("select title, priority from payment_issues where payment_id = $1", [id]);
    expect(issues).toEqual([{ title: "Payment amount mismatch", priority: "urgent" }]);
  });

  it("refuses to mark paid on a currency mismatch", async () => {
    const { id, linkId, amount } = await linkedPayment();
    await t.rpc("service", "apply_payment_event", event({ p_link_id: linkId, p_amount: amount, p_currency: "USD" }));
    expect((await payment(id)).status).toBe("created");
  });

  it("records failed attempts and opens a single de-duplicated issue", async () => {
    const { id, linkId } = await linkedPayment();
    await t.rpc("service", "apply_payment_event", event({ p_event_type: "payment.failed", p_link_id: linkId, p_summary: { error_description: "Card declined" } }));
    await t.rpc("service", "apply_payment_event", event({ p_event_type: "payment.failed", p_link_id: linkId }));
    expect((await payment(id)).status).toBe("failed");
    const issues = await t.admin("select id from payment_issues where payment_id = $1", [id]);
    expect(issues).toHaveLength(1);
  });

  it("ignores events that match no payment", async () => {
    const r = await t.rpc<{ result: string }>("service", "apply_payment_event", event({ p_link_id: "plink_unknown" }));
    expect(r.result).toBe("ignored");
  });

  it("lets a failed event id be retried", async () => {
    const { id, linkId, amount } = await linkedPayment();
    const e = event({ p_link_id: linkId, p_amount: amount });
    await t.rpc("service", "record_webhook_failure", { p_event_id: e.p_event_id, p_event_type: e.p_event_type, p_error: "timeout" });
    const r = await t.rpc<{ result: string }>("service", "apply_payment_event", e);
    expect(r.result).toBe("processed");
    expect((await payment(id)).status).toBe("paid");
  });
});

describe("refunds", () => {
  async function paidPayment() {
    const p = await linkedPayment(300000);
    await t.rpc("service", "apply_payment_event", event({ p_link_id: p.linkId, p_amount: p.amount, p_provider_payment_id: `pay_${p.linkId}` }));
    return p;
  }

  it("requires founder approval, then provider confirmation before counting as refunded", async () => {
    const { id } = await paidPayment();
    await expectDbError(
      t.rpc(dev, "request_refund", { p_payment_id: id, p_amount: 1000, p_reason: "Client cancelled" }),
      /permission/,
    );
    const refundId = await t.rpc<string>(manager, "request_refund", { p_payment_id: id, p_amount: 100000, p_reason: "Client cancelled scope" });

    // Duplicate open request blocked.
    await expectDbError(
      t.rpc(manager, "request_refund", { p_payment_id: id, p_amount: 1000, p_reason: "Again please" }),
      /already an open refund/,
    );
    // Cannot be submitted before approval; managers cannot approve.
    await expectDbError(t.rpc("service", "begin_refund_processing", { p_refund_id: refundId, p_actor: founder }), /approved/);
    await expectDbError(t.rpc(manager, "review_refund_request", { p_refund_id: refundId, p_approve: true }), /permission/);

    await t.rpc(founder, "review_refund_request", { p_refund_id: refundId, p_approve: true, p_note: "OK" });
    await t.rpc("service", "begin_refund_processing", { p_refund_id: refundId, p_actor: founder });
    // A second submission attempt must fail (no double refund).
    await expectDbError(t.rpc("service", "begin_refund_processing", { p_refund_id: refundId, p_actor: founder }), /approved/);
    await t.rpc("service", "record_refund_submission", { p_refund_id: refundId, p_razorpay_refund_id: "rfnd_1", p_actor: founder });

    let p = await payment(id);
    expect(p.status).toBe("refund_pending");
    expect(p.amount_refunded).toBe("0");

    const processed = event({ p_event_type: "refund.processed", p_provider_payment_id: `pay_${(await t.admin<{ l: string }>("select razorpay_payment_link_id as l from payments where id = $1", [id]))[0].l}`, p_refund_id: "rfnd_1", p_refund_amount: 100000 });
    await t.rpc("service", "apply_payment_event", processed);
    await t.rpc("service", "apply_payment_event", { ...processed }); // duplicate delivery
    p = await payment(id);
    expect(p.status).toBe("partially_refunded");
    expect(p.amount_refunded).toBe("100000");
  });

  it("rejects refunds larger than the refundable balance", async () => {
    const { id } = await paidPayment();
    await expectDbError(
      t.rpc(manager, "request_refund", { p_payment_id: id, p_amount: 300001, p_reason: "Too much" }),
      /refundable balance/,
    );
  });

  it("records provider-side refund failures and opens an issue", async () => {
    const { id } = await paidPayment();
    const refundId = await t.rpc<string>(founder, "request_refund", { p_payment_id: id, p_amount: 300000, p_reason: "Full refund" });
    await t.rpc(founder, "review_refund_request", { p_refund_id: refundId, p_approve: true });
    await t.rpc("service", "begin_refund_processing", { p_refund_id: refundId, p_actor: founder });
    await t.rpc("service", "record_refund_failure", { p_refund_id: refundId, p_reason: "Gateway error", p_actor: founder });
    const p = await payment(id);
    expect(p.status).toBe("paid");
    const issues = await t.admin<{ title: string }>("select title from payment_issues where payment_id = $1", [id]);
    expect(issues.map((i) => i.title)).toContain("Refund failed");
  });
});

describe("payment issues", () => {
  it("lets the assigned developer investigate but not resolve or reassign", async () => {
    const { id } = await linkedPayment();
    const issueId = await t.rpc<string>(manager, "create_payment_issue", {
      p_project_id: projectId, p_payment_id: id, p_title: "Customer charged twice?", p_description: "Check logs",
      p_priority: "high", p_assigned_to: dev,
    });
    await t.rpc(dev, "update_payment_issue", { p_issue_id: issueId, p_status: "investigating" });
    await t.rpc(dev, "add_payment_issue_note", { p_issue_id: issueId, p_body: "Webhook retried; no double charge.", p_technical_resolution: true });
    await expectDbError(
      t.rpc(dev, "update_payment_issue", { p_issue_id: issueId, p_status: "resolved", p_resolution_summary: "done" }),
      /Managers handle/,
    );
    await expectDbError(t.rpc(manager, "update_payment_issue", { p_issue_id: issueId, p_status: "resolved" }), /resolution summary/);
    await t.rpc(manager, "update_payment_issue", { p_issue_id: issueId, p_status: "resolved", p_resolution_summary: "No duplicate charge." });
    const [issue] = await t.admin<{ status: string; technical_resolved_by: string; resolved_at: string }>(
      "select status, technical_resolved_by, resolved_at from payment_issues where id = $1",
      [issueId],
    );
    expect(issue.status).toBe("resolved");
    expect(issue.technical_resolved_by).toBe(dev);
    expect(issue.resolved_at).toBeTruthy();
    // Sales agents do not see payment issues.
    expect(await t.query(sales, "select id from payment_issues where id = $1", [issueId])).toEqual([]);
  });
});
