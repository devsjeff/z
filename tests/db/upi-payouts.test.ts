import { beforeAll, describe, expect, it } from "vitest";
import { destinationVersion, createTestDb, expectDbError, intakePayload, makeLegacyProject, payProject, verifyUpi, type TestDb } from "./harness";

/**
 * 30 / 30 / 15 / 25 split, UPI payout destinations, held commissions and
 * automatic payouts. No provider is called: RazorpayX results are fed in
 * through the same service-role functions the server uses.
 */
let t: TestDb;
let founder: string, manager: string, sales: string, dev: string, otherSales: string, client: string;

beforeAll(async () => {
  t = await createTestDb({ salesHandoffGate: false, fixedPrices: false });
  founder = await t.createStaff("founder");
  manager = await t.createStaff("manager");
  sales = await t.createStaff("sales", "Asha Agent");
  otherSales = await t.createStaff("sales", "Other Agent");
  dev = await t.createStaff("developer");
  client = await t.createStaff("client" as never);
  await t.rpc(founder, "update_app_setting", { p_key: "developer_capacity", p_value: 20 });
  await t.rpc(founder, "update_app_setting", { p_key: "payout_hold_days", p_value: 0 });
  await t.rpc(founder, "update_app_setting", { p_key: "payout_upi_cooling_hours", p_value: 0 });
});

function event(over: Record<string, unknown>) {
  return {
    p_event_id: `evt_${crypto.randomUUID()}`, p_event_type: "payment_link.paid", p_link_id: null, p_order_id: null,
    p_provider_payment_id: null, p_reference: null, p_amount: null, p_currency: "INR", p_refund_id: null,
    p_refund_amount: null, p_occurred_at: new Date().toISOString(), p_summary: {}, ...over,
  };
}
const linkOf = async (paymentId: string) =>
  (await t.admin<{ l: string }>("select razorpay_payment_link_id as l from payments where id = $1", [paymentId]))[0].l;

async function newProject(quote = 1600000, by = sales) {
  const id = await t.rpc<string>(by, "save_project_draft", { p_project_id: null, ...intakePayload({ project: { quote_amount: quote } }) });
  await t.rpc(by, "submit_project", { p_project_id: id });
  return id;
}

/** Booking → assign → preview → final → delivered → completed. Returns [bookingId, finalId]. */
async function completeProject(id: string) {
  const booking = await payProject(t, id, manager, founder, "live");
  await t.rpc(manager, "assign_project_team", { p_project_id: id, p_developer_ids: `{${dev}}`, p_note: null });
  await t.rpc(dev, "transition_project", { p_project_id: id, p_to: "in_progress" });
  await t.rpc(dev, "set_project_links", { p_project_id: id, p_repo_url: "https://github.com/zep/upi", p_preview_url: "https://preview.example.com", p_live_url: null });
  await t.rpc(dev, "transition_project", { p_project_id: id, p_to: "internal_review" });
  await t.rpc(manager, "transition_project", { p_project_id: id, p_to: "ready_for_delivery" });
  const final = await payProject(t, id, manager, founder, "live");
  await t.rpc(manager, "set_project_links", { p_project_id: id, p_preview_url: "https://preview.example.com", p_live_url: "https://site.example.com" });
  await t.rpc(manager, "transition_project", { p_project_id: id, p_to: "delivered" });
  await t.rpc(manager, "transition_project", { p_project_id: id, p_to: "completed" });
  return [booking, final];
}

const allocations = async (projectId: string) =>
  Object.fromEntries(
    (await t.admin<{ role: string; amount: number }>(
      "select role, sum(amount)::int as amount from payment_allocations where project_id = $1 group by role",
      [projectId],
    )).map((r) => [r.role, r.amount]),
  );
const credited = async (projectId: string) =>
  Object.fromEntries(
    (await t.admin<{ kind: string; amount: number }>(
      "select kind, sum(amount)::int as amount from earnings_ledger where project_id = $1 group by kind",
      [projectId],
    )).map((r) => [r.kind, r.amount]),
  );
const balance = async (who: string) =>
  (await t.query<{ ready: number; hold_reason: string | null; destination_status: string }>(
    founder,
    "select ready::int, hold_reason, destination_status from get_payout_balances() where beneficiary_id = $1",
    [who],
  ))[0];

describe("commission split 30 / 30 / 15 / 25", () => {
  it.each([
    [400000, 120000, 100000, 60000, 120000],
    [500000, 150000, 125000, 75000, 150000],
    [900000, 270000, 225000, 135000, 270000],
    [1600000, 480000, 400000, 240000, 480000],
  ])("INR %i paid in two stages → Sales %i, developer %i, manager %i, founder %i (no double counting)", async (total, agent, developer, mgr, founderShare) => {
    const id = await newProject(total);
    const [booking, final] = await completeProject(id);

    // Each stage is split from the money actually received for it.
    const perPayment = await t.admin<{ payment_id: string; sum: number }>(
      "select payment_id, sum(amount)::int as sum from payment_allocations where project_id = $1 group by payment_id",
      [id],
    );
    const paid = await t.admin<{ id: string; amount_paid: number }>("select id, amount_paid::int from payments where project_id = $1", [id]);
    expect(perPayment.map((p) => [p.payment_id, p.sum]).sort()).toEqual(paid.map((p) => [p.id, p.amount_paid]).sort());
    expect(new Set(perPayment.map((p) => p.payment_id))).toEqual(new Set([booking, final]));

    expect(await allocations(id)).toEqual({ sales: agent, developer, manager: mgr, founder: founderShare });
    expect(await credited(id)).toEqual({ commission_earned: agent, commission_founder_earned: founderShare, developer_share: developer, manager_share: mgr });
    const shares = await t.admin<{ kind: string; beneficiary_id: string }>(
      "select kind, beneficiary_id from earnings_ledger where project_id = $1 and kind like '%_share'",
      [id],
    );
    expect(shares).toEqual(expect.arrayContaining([
      { kind: "developer_share", beneficiary_id: dev },
      { kind: "manager_share", beneficiary_id: manager },
    ]));
    const founderEntries = await t.admin<{ beneficiary_id: string; payment_id: string; project_id: string }>(
      "select beneficiary_id, payment_id, project_id from earnings_ledger where project_id = $1 and kind = 'commission_founder_earned'",
      [id],
    );
    expect(founderEntries).toHaveLength(2);
    expect(founderEntries.every((entry) => entry.beneficiary_id === founder && entry.payment_id && entry.project_id === id)).toBe(true);
  });

  it("credits the sales share at payment time but developer/manager shares only at completion", async () => {
    const id = await newProject(400000);
    await payProject(t, id, manager, founder, "live");
    expect(await allocations(id)).toEqual({ sales: 30000, developer: 25000, manager: 15000, founder: 30000 });
    expect(await credited(id)).toEqual({ commission_earned: 30000, commission_founder_earned: 30000 });
    await t.rpc(manager, "assign_project_team", { p_project_id: id, p_developer_ids: `{${dev}}`, p_note: null });
    const pending = await t.query<{ role: string; amount: number }>(dev, "select role, amount::int from get_my_pending_shares() where project_id = $1", [id]);
    expect(pending).toEqual([{ role: "developer", amount: 25000 }]);
    expect(await t.query(otherSales, "select * from get_my_pending_shares()")).toEqual([]);
  });

  it("keeps a direct client's Sales share in the company reserve and still credits the founder's 30%", async () => {
    const id = await newProject(500000);
    await t.rpc(founder, "set_project_acquisition", { p_project_id: id, p_acquisition: "direct", p_agent_id: null, p_reason: "Walk-in customer at the office" });
    await completeProject(id);
    expect(await allocations(id)).toEqual({ developer: 125000, manager: 75000, founder: 150000, company: 150000 });
    expect((await credited(id)).commission_earned).toBeUndefined();
    expect((await credited(id)).commission_founder_earned).toBe(150000);
  });

  it("decides the agent per payment, so a later attribution change never adds commission to money already split", async () => {
    const id = await newProject(1600000);
    await t.rpc(founder, "set_project_acquisition", { p_project_id: id, p_acquisition: "direct", p_agent_id: null, p_reason: "Ordered directly on the website" });
    const booking = await payProject(t, id, manager, founder, "live"); // INR 5,000, direct
    await t.rpc(founder, "set_project_acquisition", { p_project_id: id, p_acquisition: "agent", p_agent_id: otherSales, p_reason: "Agent proved they brought this client" });
    // A refund on the direct booking must not create a commission now that an agent is set.
    await t.rpc("service", "apply_payment_event", event({ p_event_type: "refund.processed", p_link_id: await linkOf(booking), p_refund_id: "rfnd_direct1", p_refund_amount: 100000 }));
    const rows = await t.admin<{ role: string; amount: number }>("select role, sum(amount)::int as amount from payment_allocations where payment_id = $1 group by role", [booking]);
    expect(rows.find((r) => r.role === "sales")).toBeUndefined();
    expect(await t.admin("select id from earnings_ledger where payment_id = $1 and kind = 'commission_earned'", [booking])).toEqual([]);
  });

  it("routes a client who orders and pays on the website straight to the founder / managers, never to sales", async () => {
    const slug = `direct-${Math.random().toString(36).slice(2, 8)}`;
    await t.rpc(founder, "save_service_package", {
      p_package_id: null,
      p_package: {
        slug, name: "Starter Website", description: "A simple website.", mode: "instant", base_price: 400000, included_pages: 3,
        features: ["Mobile friendly"], addons: [], extra_page_price: 0, max_extra_pages: 0, gst_mode: "none", gst_rate_bp: 0,
        delivery_days: 7, terms: "Booking payment first.", is_active: true, checkout_preapproved: true, sort_order: 1,
      },
    });
    const order = await t.rpc<{ project_id: string; payment_id: string }>("service", "create_instant_order", {
      p_package_slug: slug, p_extra_pages: 0, p_addons: "{}", p_expected_total: 400000,
      p_customer: { name: "Direct Client", phone: "+91 81234 56789", email: "direct@example.com", business_name: "Direct Gym", category: "gym_fitness", city: "Pune", message: "" },
      p_template: { template_id: "gym-power", template_version: 1, template_snapshot: { id: "gym-power", version: 1, name: "Power Gym", pages: ["Home", "Contact"] } },
      p_referral_code: null, p_ip_hash: null,
    });
    const [p] = await t.admin<{ acquisition: string; referral_agent_id: string | null; owner_role: string }>(
      "select p.acquisition, p.referral_agent_id, pr.role::text as owner_role from projects p join profiles pr on pr.id = p.sales_agent_id where p.id = $1",
      [order.project_id],
    );
    expect(p).toEqual({ acquisition: "direct", referral_agent_id: null, owner_role: "founder" });
    // No sales person sees the client or the project.
    expect(await t.query(sales, "select id from projects where id = $1", [order.project_id])).toEqual([]);
    expect(await t.query(otherSales, "select id from leads where project_id = $1", [order.project_id])).toEqual([]);

    // Booking paid through the provider: no Sales commission is created; the founder receives the unused Sales share.
    const linkId = `plink_${crypto.randomUUID().slice(0, 12)}`;
    await t.rpc("service", "attach_payment_link", { p_payment_id: order.payment_id, p_mode: "live", p_link_id: linkId, p_link_url: "https://rzp.io/i/d", p_expires_at: null, p_actor: founder });
    await t.rpc("service", "apply_payment_event", event({ p_link_id: linkId, p_amount: 100000 }));
    expect(await allocations(order.project_id)).toEqual({ developer: 25000, manager: 15000, founder: 60000 });
    expect((await credited(order.project_id)).commission_founder_earned).toBe(60000);
    // The founder / managers assign the developer.
    await expectDbError(t.rpc(sales, "assign_project_team", { p_project_id: order.project_id, p_developer_ids: `{${dev}}`, p_note: null }), /permission|not found/);
    await t.rpc(manager, "assign_project_team", { p_project_id: order.project_id, p_developer_ids: `{${dev}}`, p_note: null });
  });

  it("never re-allocates a replayed or duplicate provider event", async () => {
    const id = await newProject(900000);
    const booking = await payProject(t, id, manager, founder, "live");
    const before = await t.admin("select id from payment_allocations where payment_id = $1", [booking]);
    const replay = event({ p_link_id: await linkOf(booking), p_amount: 250000 });
    await t.rpc("service", "apply_payment_event", replay);
    await t.rpc("service", "apply_payment_event", replay);
    await t.rpc("service", "apply_payment_event", { ...replay, p_event_id: `evt_${crypto.randomUUID()}` });
    expect(await t.admin("select id from payment_allocations where payment_id = $1", [booking])).toHaveLength(before.length);
    expect((await credited(id)).commission_earned).toBe(75000);
  });

  it("writes auditable reversals for refunds and disputes, before and after completion", async () => {
    const id = await newProject(1600000);
    const [booking, final] = await completeProject(id);
    // Refund INR 1,000 of the final payment after completion.
    await t.rpc("service", "apply_payment_event", event({ p_event_type: "refund.processed", p_link_id: await linkOf(final), p_refund_id: "rfnd_split1", p_refund_amount: 100000 }));
    expect(await allocations(id)).toEqual({ sales: 450000, developer: 375000, manager: 225000, founder: 450000 });
    expect(await credited(id)).toEqual({ commission_earned: 480000, commission_reversed: -30000,
      commission_founder_earned: 480000, commission_founder_reversed: -30000, developer_share: 375000, manager_share: 225000 });
    // Dispute on the booking: everything from it is held, then reinstated.
    await t.rpc("service", "apply_payment_event", event({ p_event_type: "payment.dispute.created", p_link_id: await linkOf(booking) }));
    expect((await allocations(id)).developer).toBe(375000 - 125000);
    await t.rpc("service", "apply_payment_event", event({ p_event_type: "payment.dispute.won", p_link_id: await linkOf(booking) }));
    expect(await allocations(id)).toEqual({ sales: 450000, developer: 375000, manager: 225000, founder: 450000 });
    const reasons = await t.admin<{ reason: string }>("select distinct reason from payment_allocations where project_id = $1", [id]);
    expect(reasons.map((r) => r.reason).sort()).toEqual(["confirmed", "dispute", "refund", "reinstated"]);
    // History is never edited.
    await expectDbError(t.admin("delete from payment_allocations where project_id = $1", [id]), /append-only/);
  });

  it("keeps projects from before the split on their original rule", async () => {
    const id = await newProject(1600000);
    await makeLegacyProject(t, id);
    await completeProject(id);
    expect(await allocations(id)).toEqual({});
    expect(await credited(id)).toEqual({ commission_earned: 480000 });
    // The split itself cannot be changed by an ordinary update.
    const fresh = await newProject(400000);
    await expectDbError(t.admin("update projects set commission_split = null where id = $1", [fresh]), /cannot be changed/);
    await expectDbError(t.admin("update projects set commission_founder_id = $2 where id = $1", [fresh, manager]), /recipient of a project cannot be changed/);
  });
});

describe("UPI payout destinations", () => {
  it("requires explicit confirmation of the wrong-UPI warning and a valid format", async () => {
    await expectDbError(
      t.rpc(sales, "set_my_payout_upi", { p_upi_id: "asha@okhdfc", p_account_name: "Asha Rao", p_confirmed: false }),
      /confirm that the UPI ID is correct/,
    );
    for (const bad of ["asha", "@okhdfc", "asha@", "as ha@okhdfc", "asha@1bank", "a@okhdfc"]) {
      await expectDbError(t.rpc(sales, "set_my_payout_upi", { p_upi_id: bad, p_account_name: "Asha Rao", p_confirmed: true }), /name@bank/);
    }
    await expectDbError(t.rpc(client, "set_my_payout_upi", { p_upi_id: "asha@okhdfc", p_account_name: "Asha Rao", p_confirmed: true }), /permission/);
  });

  it("holds commission while the UPI ID is missing or unverified, without moving it to anyone", async () => {
    const id = await newProject(400000);
    await payProject(t, id, manager, founder, "live");
    expect(await balance(sales)).toMatchObject({ hold_reason: "No UPI ID added", destination_status: "missing" });
    await expectDbError(t.rpc(founder, "create_payout", { p_beneficiary_id: sales }), /Payout held: No UPI ID added/);

    await t.rpc(sales, "set_my_payout_upi", { p_upi_id: " Asha.Rao@OKHDFC ", p_account_name: "Asha Rao", p_confirmed: true });
    const [row] = await t.query<{ upi_id: string; status: string }>(sales, "select upi_id, status from payout_accounts");
    expect(row).toEqual({ upi_id: "asha.rao@okhdfc", status: "unverified" });
    expect(await balance(sales)).toMatchObject({ hold_reason: "UPI ID not verified yet", destination_status: "unverified" });
    await expectDbError(t.rpc(founder, "create_payout", { p_beneficiary_id: sales }), /Payout held: UPI ID not verified/);

    // Rejected → still held. The agent's money is still theirs.
    await t.rpc(founder, "review_payout_destination", { p_version: await destinationVersion(t,sales), p_profile_id: sales, p_approve: false, p_note: "Name in UPI app does not match" });
    expect((await balance(sales)).hold_reason).toMatch(/rejected/);
    const [{ total }] = await t.admin<{ total: number }>("select sum(amount)::int as total from earnings_ledger where beneficiary_id = $1", [sales]);
    expect(total).toBeGreaterThan(0);
    expect(await t.admin("select id from payouts where beneficiary_id = $1", [sales])).toEqual([]);
  });

  it("re-verifies, cools off and audits (masked) every change of UPI ID", async () => {
    await verifyUpi(t, otherSales, founder, { fundAccountId: "fa_OTHER000001" });
    await t.rpc(founder, "update_app_setting", { p_key: "payout_upi_cooling_hours", p_value: 48 });
    await t.rpc(otherSales, "set_my_payout_upi", { p_upi_id: "new.handle@okaxis", p_account_name: "Other Agent", p_confirmed: true });
    await t.rpc(founder, "update_app_setting", { p_key: "payout_upi_cooling_hours", p_value: 0 });
    const [acc] = await t.admin<{ status: string; razorpayx_fund_account_id: string | null; verified_by: string | null; cooling: boolean }>(
      "select status, razorpayx_fund_account_id, verified_by, cooling_off_until > now() + interval '47 hours' as cooling from payout_accounts where profile_id = $1",
      [otherSales],
    );
    expect(acc).toEqual({ status: "unverified", razorpayx_fund_account_id: null, verified_by: null, cooling: true });

    const audit = await t.admin<{ metadata: Record<string, string> }>(
      "select metadata from audit_logs where action = 'payout_destination.changed' and entity_id = $1",
      [otherSales],
    );
    expect(audit).toHaveLength(1);
    expect(JSON.stringify(audit[0].metadata)).not.toContain("new.handle");
    expect(audit[0].metadata.to).toBe("ne********@okaxis");
    const told = await t.admin("select id from notifications where user_id = $1 and title = 'Payout UPI ID changed'", [otherSales]);
    expect(told).toHaveLength(1);

    // Verified again, but the cooling-off still holds payouts.
    await t.rpc(founder, "review_payout_destination", { p_version: await destinationVersion(t,otherSales), p_profile_id: otherSales, p_approve: true, p_note: "Confirmed new UPI by phone call" });
    const [reason] = await t.admin<{ r: string }>("select private.payout_hold_reason($1) as r", [otherSales]);
    expect(reason.r).toMatch(/changed recently/);
    await t.admin("update payout_accounts set cooling_off_until = now() - interval '1 minute' where profile_id = $1", [otherSales]);
  });

  it("keeps private payout details private and prevents self-verification", async () => {
    await verifyUpi(t, manager, founder);
    expect(await t.query(manager, "select profile_id from payout_accounts where profile_id <> $1", [manager])).toEqual([]);
    expect(await t.query(dev, "select * from payout_accounts")).toEqual([]);
    expect((await t.query(founder, "select profile_id from payout_accounts")).length).toBeGreaterThan(1);

    await t.rpc(founder, "set_my_payout_upi", { p_upi_id: "founder@okicici", p_account_name: "The Founder", p_confirmed: true });
    await expectDbError(
      t.rpc(founder, "review_payout_destination", { p_version: await destinationVersion(t,founder), p_profile_id: founder, p_approve: true, p_note: "It is my own account" }),
      /cannot verify your own/,
    );
    await expectDbError(
      t.rpc(manager, "review_payout_destination", { p_version: await destinationVersion(t,sales), p_profile_id: sales, p_approve: true, p_note: "Looks fine to me" }),
      /permission/,
    );
    for (const fn of ["record_upi_validation", "prepare_automatic_payouts", "flag_payout_reconciliation"]) {
      const [row] = await t.admin<{ allowed: boolean }>(
        "select has_function_privilege('authenticated', p.oid, 'execute') as allowed from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = $1",
        [fn],
      );
      expect(row.allowed, fn).toBe(false);
    }
    await expectDbError(t.rpc(manager, "get_commission_summary"), /permission/);
    expect(await t.query(manager, "select id from payment_allocations")).toEqual([]);
    expect(await t.query(sales, "select id from payment_allocations")).toEqual([]);
  });
});

describe("automatic payouts", () => {
  let payoutRef: string;

  it("queue only verified, eligible people — and only when switched on and not paused", async () => {
    // A fresh agent with earnings and a RazorpayX-validated, founder-approved UPI ID.
    const agent = await t.createStaff("sales", "Auto Agent");
    const id = await t.rpc<string>(agent, "save_project_draft", { p_project_id: null, ...intakePayload({ project: { quote_amount: 500000 } }) });
    await t.rpc(agent, "submit_project", { p_project_id: id });
    await payProject(t, id, manager, founder, "live");

    expect(await t.rpc<string[]>("service", "prepare_automatic_payouts")).toEqual([]); // off by default
    await t.rpc(founder, "update_app_setting", { p_key: "payouts_automatic", p_value: true });
    await t.rpc<string[]>("service", "prepare_automatic_payouts");
    expect(await t.admin("select id from payouts where beneficiary_id = $1", [agent])).toEqual([]); // no UPI: held

    await verifyUpi(t, agent, founder, { fundAccountId: "fa_AUTO00000001" });
    await t.rpc(founder, "update_app_setting", { p_key: "payouts_paused", p_value: true });
    expect(await t.rpc<string[]>("service", "prepare_automatic_payouts")).toEqual([]);
    await t.rpc(founder, "update_app_setting", { p_key: "payouts_paused", p_value: false });

    const ids = await t.rpc<string[]>("service", "prepare_automatic_payouts");
    const [p] = await t.admin<{ id: string; status: string; automatic: boolean; amount: number; requested_by: string | null; reference: string }>(
      "select id, status, automatic, amount::int, requested_by, reference from payouts where beneficiary_id = $1",
      [agent],
    );
    expect(ids).toContain(p.id);
    expect(p).toMatchObject({ status: "pending_review", automatic: true, amount: 45000, requested_by: null }); // 30% of the INR 1,500 booking
    payoutRef = p.reference;

    await t.rpc(manager, "review_payout", { p_payout_id: p.id, p_approve: true });
    await t.rpc(founder, "set_payout_founder_hold", { p_payout_id: p.id, p_hold: true, p_reason: "Check payout first" });
    await expectDbError(t.rpc("service", "queue_provider_payout", { p_payout_id: p.id, p_actor: null }), /held by the founder/);
    await t.rpc(founder, "set_payout_founder_hold", { p_payout_id: p.id, p_hold: false });

    // Running the job again creates nothing new.
    const again = await t.rpc<string[]>("service", "prepare_automatic_payouts");
    expect(again).not.toContain(p.id);
    expect(await t.admin("select id from payouts where beneficiary_id = $1", [agent])).toHaveLength(1);

    // Paused: nothing is handed to RazorpayX.
    await t.rpc(founder, "update_app_setting", { p_key: "payouts_paused", p_value: true });
    await expectDbError(t.rpc("service", "queue_provider_payout", { p_payout_id: p.id, p_actor: null }), /paused/);
    await t.rpc(founder, "update_app_setting", { p_key: "payouts_paused", p_value: false });

    const job = await t.rpc<{ reference: string; fund_account_id: string; amount: number }>("service", "queue_provider_payout", { p_payout_id: p.id, p_actor: null });
    expect(job).toMatchObject({ reference: p.reference, fund_account_id: "fa_AUTO00000001", amount: 45000 });
    await expectDbError(t.rpc("service", "queue_provider_payout", { p_payout_id: p.id, p_actor: null }), /not been sent/);
  });

  it("never marks a payout paid until RazorpayX says processed, and flags unknown outcomes", async () => {
    const status = async () =>
      (await t.admin<{ status: string; needs_reconciliation: boolean }>("select status, needs_reconciliation from payouts where reference = $1", [payoutRef]))[0];
    // Request accepted but outcome unknown (timeout): flagged, not paid.
    await t.rpc("service", "flag_payout_reconciliation", { p_reference: payoutRef, p_note: "Timeout from RazorpayX" });
    expect(await status()).toEqual({ status: "queued", needs_reconciliation: true });
    // An unknown provider status changes nothing but keeps the flag.
    expect(await t.rpc("service", "apply_payout_event", { p_reference: payoutRef, p_amount:45000, p_currency:"INR", p_fund_account_id:"fa_AUTO00000001", p_provider_payout_id: "pout_AUTO000001", p_provider_status: "on_hold_weird" })).toBe("unknown");
    expect(await status()).toEqual({ status: "queued", needs_reconciliation: true });
    // Reconciled: pending → processing → processed.
    expect(await t.rpc("service", "apply_payout_event", { p_reference: payoutRef, p_amount:45000, p_currency:"INR", p_fund_account_id:"fa_AUTO00000001", p_provider_payout_id: "pout_AUTO000001", p_provider_status: "pending" })).toBe("processing");
    expect(await status()).toEqual({ status: "processing", needs_reconciliation: false });
    expect(await t.rpc("service", "apply_payout_event", { p_reference: payoutRef, p_amount:45000, p_currency:"INR", p_fund_account_id:"fa_AUTO00000001", p_provider_payout_id: "pout_AUTO000001", p_provider_status: "processed" })).toBe("paid");
    // Duplicate webhook: no change.
    expect(await t.rpc("service", "apply_payout_event", { p_reference: payoutRef, p_amount:45000, p_currency:"INR", p_fund_account_id:"fa_AUTO00000001", p_provider_payout_id: "pout_AUTO000001", p_provider_status: "processed" })).toBe("no_change");
    // Reversed later by the bank: the money is owed again, not lost.
    expect(await t.rpc("service", "apply_payout_event", { p_reference: payoutRef, p_amount:45000, p_currency:"INR", p_fund_account_id:"fa_AUTO00000001", p_provider_payout_id: "pout_AUTO000001", p_provider_status: "reversed", p_failure: "Beneficiary bank returned it" })).toBe("reversed");
    const [{ beneficiary_id }] = await t.admin<{ beneficiary_id: string }>("select beneficiary_id from payouts where reference = $1", [payoutRef]);
    expect((await balance(beneficiary_id)).ready).toBe(45000);
    const told = await t.admin("select title from notifications where user_id = $1 and title in ('Payout on its way', 'Payout sent', 'Payout reversed')", [beneficiary_id]);
    expect(told).toHaveLength(3);
  });
});

describe("dashboards", () => {
  it("founder totals and staff balances match the ledger and allocations", async () => {
    const s = await t.rpc<{
      collected: number;
      allocated: Record<string, number>;
      staff_earned: number;
    }>(founder, "get_commission_summary");
    const [alloc] = await t.admin<{ total: number }>("select coalesce(sum(amount), 0)::int as total from payment_allocations where payment_mode is distinct from 'simulated'");
    const [legacy] = await t.admin<{ total: number }>(
      "select coalesce(sum(greatest(0, pay.amount_paid - pay.amount_refunded)), 0)::int as total from payments pay join projects p on p.id = pay.project_id where p.commission_split is null and pay.status in ('paid','refund_pending','partially_refunded','refunded')",
    );
    expect(Number(s.collected)).toBe(alloc.total + legacy.total);
    const [byRole] = await t.admin<{ sales: number; founder: number }>(
      "select coalesce(sum(amount) filter (where role = 'sales'), 0)::int as sales, coalesce(sum(amount) filter (where role = 'founder'), 0)::int as founder from payment_allocations",
    );
    expect(Number(s.allocated.sales)).toBe(byRole.sales);
    expect(Number(s.allocated.founder)).toBe(byRole.founder);
    const [ledger] = await t.admin<{ total: number }>("select coalesce(sum(amount), 0)::int as total from earnings_ledger");
    expect(Number(s.staff_earned)).toBe(ledger.total);
    const balances = await t.query<{ total: number }>(
      founder,
      "select coalesce(sum(ready + on_hold + in_payout + paid), 0)::int as total from get_payout_balances()",
    );
    const [unpaidItems] = await t.admin<{ total: number }>(
      "select coalesce(sum(i.amount), 0)::int as total from payout_items i join payouts p on p.id = i.payout_id where i.released_at is null and p.status not in ('pending_review','approved','queued','processing','disputed','paid')",
    );
    expect(balances[0].total + unpaidItems.total).toBe(ledger.total);
  });
});
