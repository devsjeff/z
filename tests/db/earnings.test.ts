import { beforeAll, describe, expect, it } from "vitest";
import { createTestDb, expectDbError, intakePayload, makeLegacyProject, payProject, verifyUpi, type TestDb } from "./harness";

let t: TestDb;
let founder: string, manager: string, sales: string, otherSales: string, dev: string, dev2: string, client: string;

beforeAll(async () => {
  t = await createTestDb({ salesHandoffGate: false });
  founder = await t.createStaff("founder");
  manager = await t.createStaff("manager");
  sales = await t.createStaff("sales", "Agent Earner");
  otherSales = await t.createStaff("sales", "Agent Other");
  dev = await t.createStaff("developer");
  dev2 = await t.createStaff("developer");
  client = await t.createStaff("client" as never);
  await t.rpc(founder, "update_app_setting", { p_key: "developer_capacity", p_value: 20 });
});

interface Entry { kind: string; amount: number; rate_percent: string | null; base_amount: number; beneficiary_id: string; payment_id: string | null }
const entries = (projectId: string) =>
  t.admin<Entry>(
    "select kind, amount::int as amount, rate_percent::text, base_amount::int as base_amount, beneficiary_id, payment_id from earnings_ledger where project_id = $1 order by created_at, kind",
    [projectId],
  );
const total = async (projectId: string, who = sales) =>
  Number((await t.admin<{ s: number }>("select coalesce(sum(amount), 0)::int as s from earnings_ledger where project_id = $1 and beneficiary_id = $2", [projectId, who]))[0].s);

function event(over: Record<string, unknown>) {
  return {
    p_event_id: `evt_${crypto.randomUUID()}`,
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
    ...over,
  };
}
const linkOf = async (paymentId: string) =>
  (await t.admin<{ l: string }>("select razorpay_payment_link_id as l from payments where id = $1", [paymentId]))[0].l;

async function newProject(by = sales) {
  const id = await t.rpc<string>(by, "save_project_draft", { p_project_id: null, ...intakePayload() });
  await t.rpc(by, "submit_project", { p_project_id: id });
  return id;
}

/** Booking paid -> team assigned -> preview -> final paid -> delivered -> completed. */
async function completeProject(id: string, team: string[] = [dev]) {
  await payProject(t, id, manager, founder, "live");
  await t.rpc(manager, "assign_project_team", { p_project_id: id, p_developer_ids: `{${team.join(",")}}`, p_note: null });
  await t.rpc(dev, "transition_project", { p_project_id: id, p_to: "in_progress" });
  await t.rpc(dev, "set_project_links", {
    p_project_id: id, p_repo_url: "https://github.com/zep/earnings", p_preview_url: "https://preview.example.com", p_live_url: null,
  });
  await t.rpc(dev, "transition_project", { p_project_id: id, p_to: "internal_review" });
  await t.rpc(manager, "transition_project", { p_project_id: id, p_to: "ready_for_delivery" });
  const finalId = await payProject(t, id, manager, founder, "live");
  await t.rpc(manager, "set_project_links", { p_project_id: id, p_preview_url: "https://preview.example.com", p_live_url: "https://site.example.com" });
  await t.rpc(manager, "transition_project", { p_project_id: id, p_to: "delivered" });
  await t.rpc(manager, "transition_project", { p_project_id: id, p_to: "completed" });
  return finalId;
}

describe("commission ledger", () => {
  it("earns the frozen 30% exactly once per provider-confirmed payment", async () => {
    const id = await newProject();
    const advanceId = await payProject(t, id, manager, founder, "live");
    let rows = await entries(id);
    expect(rows).toHaveLength(2);
    expect(rows.filter((r) => r.kind === "commission_earned")).toEqual([
      { kind: "commission_earned", amount: 150000, rate_percent: "30.00", base_amount: 500000, beneficiary_id: sales, payment_id: advanceId },
    ]);
    expect(rows.filter((r) => r.kind === "commission_founder_earned")).toEqual([
      { kind: "commission_founder_earned", amount: 150000, rate_percent: "30.00", base_amount: 500000, beneficiary_id: founder, payment_id: advanceId },
    ]);

    // The same provider event delivered again, and a second "paid" event, change nothing.
    const replay = event({ p_link_id: await linkOf(advanceId), p_amount: 500000 });
    await t.rpc("service", "apply_payment_event", replay);
    await t.rpc("service", "apply_payment_event", { ...replay, p_event_id: `evt_${crypto.randomUUID()}` });
    expect(await entries(id)).toHaveLength(2);

    // A later change to the default rate does not change this project's commission.
    await t.rpc(founder, "update_app_setting", { p_key: "agent_commission_percent", p_value: 10 });
    await t.rpc(manager, "assign_project_team", { p_project_id: id, p_developer_ids: `{${dev}}`, p_note: null });
    await t.rpc(dev, "transition_project", { p_project_id: id, p_to: "in_progress" });
    await t.rpc(dev, "set_project_links", { p_project_id: id, p_repo_url: "https://github.com/zep/e1", p_preview_url: "https://preview.example.com", p_live_url: null });
    await t.rpc(dev, "transition_project", { p_project_id: id, p_to: "internal_review" });
    await t.rpc(manager, "transition_project", { p_project_id: id, p_to: "ready_for_delivery" });
    await payProject(t, id, manager, founder, "live");
    await t.rpc(founder, "update_app_setting", { p_key: "agent_commission_percent", p_value: 30 });
    rows = await entries(id);
    expect(rows.filter((r) => r.kind === "commission_earned").map((r) => [r.kind, r.amount, r.rate_percent])).toEqual([
      ["commission_earned", 150000, "30.00"],
      ["commission_earned", 330000, "30.00"],
    ]);
    expect(rows.filter((r) => r.kind === "commission_founder_earned").map((r) => [r.kind, r.amount, r.rate_percent])).toEqual([
      ["commission_founder_earned", 150000, "30.00"],
      ["commission_founder_earned", 330000, "30.00"],
    ]);
    expect(await total(id)).toBe(480000); // 30% of INR 16,000
  });

  it("earns nothing for unpaid, failed or partial payments, or direct customers", async () => {
    const id = await newProject();
    const paymentId = await t.rpc<string>(manager, "request_payment", {
      p_project_id: id, p_kind: "advance", p_amount: 500000, p_currency: "INR", p_description: "Booking", p_notify_customer: false,
    });
    await t.rpc(founder, "review_payment_request", { p_payment_id: paymentId, p_approve: true, p_note: null });
    const linkId = `plink_${crypto.randomUUID().slice(0, 12)}`;
    await t.rpc("service", "attach_payment_link", {
      p_payment_id: paymentId, p_mode: "test", p_link_id: linkId, p_link_url: "https://rzp.io/i/x", p_expires_at: null, p_actor: founder,
    });
    await t.rpc("service", "apply_payment_event", event({ p_event_type: "payment.failed", p_link_id: linkId }));
    await t.rpc("service", "apply_payment_event", event({ p_event_type: "payment_link.partially_paid", p_link_id: linkId, p_amount: 100000 }));
    await t.rpc("service", "apply_payment_event", event({ p_link_id: linkId, p_amount: 1 })); // amount mismatch
    expect(await entries(id)).toEqual([]);

    const direct = await newProject(manager);
    await payProject(t, direct, manager, founder, "live");
    expect((await entries(direct)).filter((r) => r.kind === "commission_founder_earned")).toMatchObject([
      { amount: 300000, rate_percent: "60.00", base_amount: 500000, beneficiary_id: founder },
    ]);
    expect((await entries(direct)).filter((r) => r.kind === "commission_earned")).toEqual([]);
    expect(await t.admin("select role, sum(amount)::int as amount from payment_allocations where project_id = $1 group by role order by role", [direct])).toEqual([
      { role: "developer", amount: 125000 },
      { role: "founder", amount: 300000 },
      { role: "manager", amount: 75000 },
    ]);
  });

  it("reverses commission on refunds and holds it during disputes", async () => {
    const id = await newProject();
    const paymentId = await payProject(t, id, manager, founder, "live");
    const linkId = await linkOf(paymentId);

    // Partial refund of INR 1,000 confirmed by the provider: reverse 30% of it.
    const refund = event({ p_event_type: "refund.processed", p_link_id: linkId, p_refund_id: "rfnd_e1", p_refund_amount: 100000 });
    await t.rpc("service", "apply_payment_event", refund);
    await t.rpc("service", "apply_payment_event", refund); // duplicate delivery
    expect(await total(id)).toBe(150000 - 30000);

    // Dispute: everything left is held, then reinstated when the dispute is won.
    await t.rpc("service", "apply_payment_event", event({ p_event_type: "payment.dispute.created", p_link_id: linkId }));
    expect(await total(id)).toBe(0);
    await t.rpc("service", "apply_payment_event", event({ p_event_type: "payment.dispute.won", p_link_id: linkId }));
    expect(await total(id)).toBe(120000);

    // Full refund of the rest: commission goes to zero.
    await t.rpc("service", "apply_payment_event", event({ p_event_type: "refund.processed", p_link_id: linkId, p_refund_id: "rfnd_e2", p_refund_amount: 400000 }));
    expect(await total(id)).toBe(0);
    const allEntries = await entries(id);
    expect(allEntries.filter((r) => r.kind === "commission_earned" || r.kind === "commission_reversed" || r.kind === "commission_reinstated").map((r) => [r.kind, r.amount])).toEqual([
      ["commission_earned", 150000],
      ["commission_reversed", -30000],
      ["commission_reversed", -120000],
      ["commission_reinstated", 120000],
      ["commission_reversed", -120000],
    ]);
    expect(allEntries.filter((r) => r.kind.startsWith("commission_founder_")).map((r) => [r.kind, r.amount])).toEqual([
      ["commission_founder_earned", 150000],
      ["commission_founder_reversed", -30000],
      ["commission_founder_reversed", -120000],
      ["commission_founder_reinstated", 120000],
      ["commission_founder_reversed", -120000],
    ]);
  });

  it("is append-only and visible only to its owner, managers and the founder", async () => {
    const id = await newProject();
    await payProject(t, id, manager, founder, "live");
    await expectDbError(t.admin("update earnings_ledger set amount = 1 where project_id = $1", [id]), /append-only/);
    await expectDbError(t.admin("delete from earnings_ledger where project_id = $1", [id]), /append-only/);
    await expectDbError(
      t.query(sales, "insert into earnings_ledger (beneficiary_id, beneficiary_role, kind, project_id, amount, note) values ($1, 'sales', 'adjustment', $2, 100, 'x')", [sales, id]),
      /permission denied/,
    );
    expect((await t.query(sales, "select id from earnings_ledger where project_id = $1", [id])).length).toBe(1);
    expect(await t.query(otherSales, "select id from earnings_ledger where project_id = $1", [id])).toEqual([]);
    expect(await t.query(dev, "select id from earnings_ledger where project_id = $1", [id])).toEqual([]);
    expect(await t.query(client, "select id from earnings_ledger")).toEqual([]);
    expect((await t.query(manager, "select id from earnings_ledger where project_id = $1", [id])).length).toBe(2);
  });

  it("lets only the founder add adjustments, with a reason", async () => {
    const id = await newProject();
    await expectDbError(
      t.rpc(manager, "add_earnings_adjustment", { p_beneficiary_id: sales, p_project_id: id, p_amount: 5000, p_reason: "Bonus for referral" }),
      /permission/,
    );
    await expectDbError(
      t.rpc(founder, "add_earnings_adjustment", { p_beneficiary_id: sales, p_project_id: id, p_amount: 5000, p_reason: "bonus" }),
      /at least 10/,
    );
    await t.rpc(founder, "add_earnings_adjustment", { p_beneficiary_id: sales, p_project_id: id, p_amount: -5000, p_reason: "Commission moved to another agent" });
    expect((await entries(id)).map((r) => [r.kind, r.amount])).toEqual([["adjustment", -5000]]);
    const audit = await t.admin("select id from audit_logs where action = 'earnings.adjusted' and actor_id = $1", [founder]);
    expect(audit.length).toBeGreaterThan(0);
  });
});

describe("developer compensation", () => {
  it("stays off until configured, then uses the rule snapshotted at assignment", async () => {
    // The optional developer rule applies to projects from before the 30/25/15/30 split.
    const before = await newProject();
    await makeLegacyProject(t, before);
    await completeProject(before);
    expect((await entries(before)).filter((r) => r.kind === "developer_earned")).toEqual([]);

    await expectDbError(
      t.rpc(manager, "update_app_setting", { p_key: "developer_compensation", p_value: { mode: "percent", percent: 10 } }),
      /permission/,
    );
    await t.rpc(founder, "update_app_setting", { p_key: "developer_compensation", p_value: { mode: "percent", percent: 10 } });
    const shared = await newProject();
    await makeLegacyProject(t, shared);
    await completeProject(shared, [dev, dev2]);
    // A rule change after assignment does not affect the agreed rule.
    await t.rpc(founder, "update_app_setting", { p_key: "developer_compensation", p_value: { mode: "fixed", amount: 99900 } });
    const devRows = (await entries(shared)).filter((r) => r.kind === "developer_earned");
    expect(devRows.map((r) => [r.beneficiary_id, r.amount, r.rate_percent]).sort()).toEqual(
      [[dev, 80000, "10.00"], [dev2, 80000, "10.00"]].sort(),
    );
    await t.rpc(founder, "update_app_setting", { p_key: "developer_compensation", p_value: { mode: "off" } });
  });
});

describe("payouts", () => {
  let earned: string;
  beforeAll(async () => {
    earned = await newProject(otherSales);
    await payProject(t, earned, manager, founder, "live"); // INR 1,440 commission for otherSales
  });

  it("waits for the refund hold, and only managers or the founder prepare payouts", async () => {
    await expectDbError(t.rpc(manager, "create_payout", { p_beneficiary_id: otherSales }), /Payout held: No UPI ID added/);
    await verifyUpi(t, otherSales, founder);
    await verifyUpi(t, sales, founder, { fundAccountId: "fa_SALES0000001" });
    await expectDbError(t.rpc(manager, "create_payout", { p_beneficiary_id: otherSales }), /Nothing is ready to pay yet/);
    await t.rpc(founder, "update_app_setting", { p_key: "payout_hold_days", p_value: 0 });
    await expectDbError(t.rpc(otherSales, "create_payout", { p_beneficiary_id: otherSales }), /permission/);
    await expectDbError(t.rpc(dev, "create_payout", { p_beneficiary_id: otherSales }), /permission/);
    const balances = await t.query<{ beneficiary_id: string; ready: number }>(otherSales, "select beneficiary_id, ready::int from get_payout_balances()");
    expect(balances).toEqual([{ beneficiary_id: otherSales, ready: 150000 }]);
  });

  it("allows manager review, keeps transfer authority with the founder, and never pays an entry twice", async () => {
    const payoutId = await t.rpc<string>(manager, "create_payout", { p_beneficiary_id: otherSales, p_note: "October" });
    const [p] = await t.admin<{ amount: number; status: string }>("select amount::int, status from payouts where id = $1", [payoutId]);
    expect(p).toEqual({ amount: 150000, status: "pending_review" });
    await expectDbError(t.rpc(manager, "create_payout", { p_beneficiary_id: otherSales }), /already has a payout in progress/);

    await expectDbError(t.rpc(manager, "review_payout", { p_payout_id: payoutId, p_approve: false }), /reason/);
    await expectDbError(t.rpc(otherSales, "review_payout", { p_payout_id: payoutId, p_approve: true }), /permission/);
    await expectDbError(
      t.rpc(founder, "record_manual_payout", { p_payout_id: payoutId, p_external_reference: "UTR12345", p_paid_on: new Date().toISOString().slice(0, 10) }),
      /approved manual payout/,
    );
    await t.rpc(manager, "review_payout", { p_payout_id: payoutId, p_approve: true });
    await expectDbError(
      t.rpc(manager, "record_manual_payout", { p_payout_id: payoutId, p_external_reference: "UTR12345", p_paid_on: new Date().toISOString().slice(0, 10) }),
      /permission/,
    );
    await t.rpc(founder, "record_manual_payout", { p_payout_id: payoutId, p_external_reference: "utr 12345", p_paid_on: new Date().toISOString().slice(0, 10) });
    const [paid] = await t.admin<{ status: string; external_reference: string }>("select status, external_reference from payouts where id = $1", [payoutId]);
    expect(paid).toEqual({ status: "paid", external_reference: "UTR12345" });

    // Already-paid earnings cannot be paid again.
    await expectDbError(t.rpc(manager, "create_payout", { p_beneficiary_id: otherSales }), /Nothing is ready/);

    // The staff member sees their own payout; another agent does not.
    expect((await t.query(otherSales, "select id from payouts")).length).toBe(1);
    expect(await t.query(sales, "select id from payouts where id = $1", [payoutId])).toEqual([]);

    // A refund after payout claws back on the next payout (negative balance → nothing to pay).
    const pay = (await t.admin<{ id: string }>("select id from payments where project_id = $1", [earned]))[0].id;
    await t.rpc("service", "apply_payment_event", event({ p_event_type: "refund.processed", p_link_id: await linkOf(pay), p_refund_id: "rfnd_po", p_refund_amount: 100000 }));
    const [bal] = await t.query<{ ready: number; paid: number }>(founder, "select ready::int, paid::int from get_payout_balances() where beneficiary_id = $1", [otherSales]);
    expect(bal).toEqual({ ready: -30000, paid: 150000 });
    await expectDbError(t.rpc(manager, "create_payout", { p_beneficiary_id: otherSales }), /Nothing is ready/);
  });

  it("enforces founder-only holds that a manager cannot release or approve through", async () => {
    const projectId = await newProject();
    await payProject(t, projectId, manager, founder, "live");
    const payoutId = await t.rpc<string>(manager, "create_payout", { p_beneficiary_id: sales, p_note: "Hold test" });
    await t.rpc(founder, "set_payout_founder_hold", { p_payout_id: payoutId, p_hold: true, p_reason: "Check payment records" });
    await expectDbError(t.rpc(manager, "review_payout", { p_payout_id: payoutId, p_approve: true }), /founder.*release/);
    await expectDbError(t.rpc(manager, "set_payout_founder_hold", { p_payout_id: payoutId, p_hold: false }), /permission/);
    await expectDbError(t.rpc(founder, "record_manual_payout", { p_payout_id: payoutId, p_external_reference: "UTR12345", p_paid_on: new Date().toISOString().slice(0, 10) }), /held by the founder/);
    await t.rpc(founder, "set_payout_founder_hold", { p_payout_id: payoutId, p_hold: false });
    await t.rpc(manager, "review_payout", { p_payout_id: payoutId, p_approve: true });
    await t.rpc(founder, "record_manual_payout", { p_payout_id: payoutId, p_external_reference: "UTRHOLD01", p_paid_on: new Date().toISOString().slice(0, 10) });
  });

  it("releases earnings when a payout is rejected, cancelled or reversed, and refuses reused references", async () => {
    const id = await newProject();
    await payProject(t, id, manager, founder, "live");
    const first = await t.rpc<string>(founder, "create_payout", { p_beneficiary_id: sales });
    await expectDbError(t.rpc(founder, "review_payout", { p_payout_id: first, p_approve: false }), /reason/);
    await t.rpc(founder, "review_payout", { p_payout_id: first, p_approve: false, p_reason: "Wait for month end" });

    const second = await t.rpc<string>(founder, "create_payout", { p_beneficiary_id: sales });
    await t.rpc(founder, "review_payout", { p_payout_id: second, p_approve: true });
    await expectDbError(
      t.rpc(founder, "record_manual_payout", { p_payout_id: second, p_external_reference: "UTR12345", p_paid_on: new Date().toISOString().slice(0, 10) }),
      /already recorded/,
    );
    await t.rpc(founder, "record_manual_payout", { p_payout_id: second, p_external_reference: "UTR99999", p_paid_on: new Date().toISOString().slice(0, 10) });
    await expectDbError(t.rpc(founder, "close_payout", { p_payout_id: second, p_status: "cancelled", p_reason: "Too late" }), /cannot be marked/);
    await t.rpc(founder, "close_payout", { p_payout_id: second, p_status: "reversed", p_reason: "Bank returned the transfer" });
    await verifyUpi(t, sales, founder, { fundAccountId: "fa_SALES0000001" });
    const third = await t.rpc<string>(founder, "create_payout", { p_beneficiary_id: sales });
    const [p] = await t.admin<{ amount: number }>("select amount::int from payouts where id = $1", [third]);
    expect(p.amount).toBeGreaterThan(0);
    await t.rpc(founder, "close_payout", { p_payout_id: third, p_status: "cancelled", p_reason: "Testing cancel" });
    const audit = await t.admin<{ action: string }>("select action from audit_logs where entity_id = any($1::uuid[]) order by created_at", [`{${first},${second},${third}}`]);
    expect(audit.map((a) => a.action)).toEqual(expect.arrayContaining(["payout.rejected", "payout.approved", "payout.paid", "payout.reversed", "payout.cancelled"]));
  });

  it("only moves through RazorpayX with a stored fund account and provider-reported results", async () => {
    const id = await newProject();
    await payProject(t, id, manager, founder, "live");
    const payoutId = await t.rpc<string>(founder, "create_payout", { p_beneficiary_id: sales });
    await t.rpc(founder, "review_payout", { p_payout_id: payoutId, p_approve: true });

    await expectDbError(t.rpc(founder, "queue_provider_payout", { p_payout_id: payoutId, p_actor: founder }), /permission denied/);
    await expectDbError(t.rpc(founder, "apply_payout_event", { p_reference: "x", p_amount: 1, p_currency:"INR", p_fund_account_id:"fa_TEST001", p_provider_payout_id: "pout_SAMPLE01", p_provider_status: "processed" }), /permission denied/);
    await expectDbError(t.rpc("service", "queue_provider_payout", { p_payout_id: payoutId, p_actor: manager }), /Only the founder/);
    // Staff see only their own destination; managers see none.
    expect((await t.query<{ profile_id: string }>(sales, "select profile_id from payout_accounts")).map((r) => r.profile_id)).toEqual([sales]);
    expect(await t.query(manager, "select * from payout_accounts")).toEqual([]);

    const queued = await t.rpc<{ amount: number; reference: string; fund_account_id: string }>("service", "queue_provider_payout", { p_payout_id: payoutId, p_actor: founder });
    expect(queued.fund_account_id).toBe("fa_SALES0000001");
    // The manual path is closed once the provider owns the payout.
    await expectDbError(
      t.rpc(founder, "record_manual_payout", { p_payout_id: payoutId, p_external_reference: "UTR55555", p_paid_on: new Date().toISOString().slice(0, 10) }),
      /approved manual payout/,
    );
    expect(await t.rpc("service", "apply_payout_event", { p_reference: queued.reference, p_amount: queued.amount, p_currency:"INR", p_fund_account_id:queued.fund_account_id, p_provider_payout_id: "pout_SAMPLE01", p_provider_status: "processing" })).toBe("processing");
    expect(await t.rpc("service", "apply_payout_event", { p_reference: queued.reference, p_amount: queued.amount, p_currency:"INR", p_fund_account_id:queued.fund_account_id, p_provider_payout_id: "pout_SAMPLE02", p_provider_status: "processed" })).toBe("ignored");
    expect(await t.rpc("service", "apply_payout_event", { p_reference: queued.reference, p_amount: queued.amount, p_currency:"INR", p_fund_account_id:queued.fund_account_id, p_provider_payout_id: "pout_SAMPLE01", p_provider_status: "failed", p_failure: "Beneficiary bank down" })).toBe("failed");
    expect(await t.rpc("service", "apply_payout_event", { p_reference: queued.reference, p_amount: queued.amount, p_currency:"INR", p_fund_account_id:queued.fund_account_id, p_provider_payout_id: "pout_SAMPLE01", p_provider_status: "processed" })).toBe("no_change");
    // Failed payouts release the earnings for a new attempt.
    await expectDbError(t.rpc(founder, "create_payout", {p_beneficiary_id:sales}), /held/);
    await verifyUpi(t, sales, founder, { fundAccountId: "fa_SALES0000001" });
    const retry = await t.rpc<string>(founder, "create_payout", { p_beneficiary_id: sales });
    expect(retry).toBeTruthy();
  });
});
