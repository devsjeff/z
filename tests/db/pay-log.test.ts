import { beforeAll, describe, expect, it } from "vitest";
import { createTestDb, destinationVersion, expectDbError, intakePayload, payProject, verifyUpi, type TestDb } from "./harness";

let t: TestDb, founder: string, manager: string;
beforeAll(async () => {
  t = await createTestDb({ salesHandoffGate: false, fixedPrices: false });
  founder = await t.createStaff("founder");
  manager = await t.createStaff("manager");
  await t.rpc(founder, "update_app_setting", { p_key: "payout_hold_days", p_value: 0 });
  await t.rpc(founder, "update_app_setting", { p_key: "payout_upi_cooling_hours", p_value: 0 });
});

async function earn(mode: "live" | "test" | "simulated" = "live") {
  const person = await t.createStaff("sales");
  const project = await t.rpc<string>(person, "save_project_draft", { p_project_id: null, ...intakePayload() });
  await t.rpc(person, "submit_project", { p_project_id: project });
  await payProject(t, project, manager, founder, mode);
  return person;
}

const review = (person: string, version: string) =>
  t.rpc(founder, "review_payout_destination", {
    p_profile_id: person,
    p_version: version,
    p_approve: true,
    p_note: "Name verified using a test transfer",
  });
const prepare = (person: string) => t.rpc<string>(manager, "create_payout", { p_beneficiary_id: person });
const approve = (id: string) => t.rpc(manager, "review_payout", { p_payout_id: id, p_approve: true });
const manual = (id: string, date = new Date().toISOString().slice(0, 10)) =>
  t.rpc(founder, "record_manual_payout", {
    p_payout_id: id,
    p_external_reference: "UTR" + id,
    p_paid_on: date,
  });
const log = (user: string, earnings = false) =>
  t.rpc<{ id: string; payout_id: string; destination_label: string; status: string }[]>(user, "get_staff_pay_log", {
    p_earnings: earnings,
  });

describe("staff pay and commission history", () => {
  it("denies a legacy client session access to role-protected data", async () => {
    const user = await t.createStaff("client");
    const [record] = await t.as(user, async () => {
      await t.db.query("select set_config('request.jwt.claims',$1,false)", [
        JSON.stringify({ sub: user, app_metadata: { must_change_password: true } }),
      ]);
      return (await t.db.query<{ allowed: boolean }>("select private.is_client() as allowed")).rows;
    });
    expect(record.allowed).toBe(false);
  });

  it("restricts both log views to active managers and founders", async () => {
    for (const actor of [
      "anon",
      await t.createStaff("client"),
      await t.createStaff("sales"),
      await t.createStaff("developer"),
      await t.createStaff("manager", "Inactive", false),
    ]) {
      for (const earnings of [false, true]) await expectDbError(log(actor, earnings), /permission|inactive/);
    }
  });
  it("keeps the original masked destination after changes, and joins each ledger credit once", async () => {
    const person = await earn();
    const upi = await verifyUpi(t, person, founder);
    const id = await prepare(person);
    await approve(id);
    await manual(id);
    await t.rpc(person, "set_my_payout_upi", { p_upi_id: "changed@bank", p_account_name: "Test Person", p_confirmed: true });
    for (const actor of [manager, founder]) {
      const activity = await log(actor);
      const row = activity.find((p) => p.id === id);
      expect(row?.status).toBe("paid");
      expect(row?.destination_label).toBe(upi.slice(0, 2) + "******@okbank");
      expect(JSON.stringify(row)).not.toContain(upi);
      expect((await log(actor, true)).filter((l) => l.payout_id === id)).toHaveLength(1);
    }
    await t.admin("update profiles set is_active=false where id=$1", [person]);
    for (const table of ["payouts", "payout_items", "payout_accounts", "earnings_ledger", "get_payout_balances()"]) {
      expect(await t.query(person, "select * from " + table)).toEqual([]);
    }
  });
  it("uses the manual payment date, including the 30th calendar day in India", async () => {
    for (const days of [29, 30]) {
      const person = await earn();
      await verifyUpi(t, person, founder);
      const id = await prepare(person);
      await approve(id);
      const [row] = await t.admin<{ d: string }>("select ((now() at time zone 'Asia/Kolkata')::date - $1::int)::text d", [days]);
      await manual(id, row.d);
      expect((await log(manager)).some((p) => p.id === id)).toBe(days === 29);
    }
  });
  it.each(["test", "simulated"] as const)("excludes %s credits from payouts", async (mode) => {
    const summary = () => t.rpc<{ collected: number; staff_earned: number; allocated: Record<string, number>; collected_non_live: number }>(founder, "get_commission_summary");
    const before = await summary();
    const person = await earn(mode);
    const after = await summary();
    expect(after.collected).toBe(before.collected);
    expect(after.staff_earned).toBe(before.staff_earned);
    expect(after.allocated).toEqual(before.allocated);
    expect(after.collected_non_live).toBeGreaterThan(before.collected_non_live);
    await verifyUpi(t, person, founder);
    await expectDbError(prepare(person), /Nothing is ready/);
  });
  it("stops reviews of stale details and transfers after a name change", async () => {
    const person = await earn();
    const upi = await verifyUpi(t, person, founder);
    const version = await destinationVersion(t, person);
    const id = await prepare(person);
    await approve(id);
    await t.rpc(person, "set_my_payout_upi", { p_upi_id: upi, p_account_name: "A different name", p_confirmed: true });
    await expectDbError(review(person, version), /changed/);
    await review(person, await destinationVersion(t, person));
    await expectDbError(manual(id), /Cancel and prepare/);
  });
  it("cannot approve incomplete validation or let a delayed check undo a rejection", async () => {
    const person = await t.createStaff("sales");
    const upi = "checking@bank";
    await t.rpc(person, "set_my_payout_upi", { p_upi_id: upi, p_account_name: "Checking Name", p_confirmed: true });
    const version = await destinationVersion(t, person);
    const params = {
      p_profile_id: person,
      p_version: version,
      p_upi_id: upi,
      p_contact_id: "cont_TEST123",
      p_fund_account_id: "fa_SAMPLE001",
      p_validation_id: "fav_SAMPLE001",
      p_account_status: null,
      p_registered_name: null,
    };
    await t.rpc("service", "record_upi_validation", params);
    await expectDbError(review(person, version), /Wait for/);
    await t.rpc(founder, "review_payout_destination", {
      p_profile_id: person,
      p_version: version,
      p_approve: false,
      p_note: "Different name on record",
    });
    expect(
      await t.rpc("service", "record_upi_validation", { ...params, p_account_status: "active", p_registered_name: "Name" }),
    ).toBe("ignored");
  });
  it("does not release or credit mismatched transfers and rechecks failed destinations", async () => {
    const person = await earn();
    await verifyUpi(t, person, founder, { fundAccountId: "fa_MATCH001" });
    const id = await prepare(person);
    await approve(id);
    const job = await t.rpc<{ amount: number; reference: string }>("service", "queue_provider_payout", {
      p_payout_id: id,
      p_actor: founder,
    });
    const fields = {
      p_reference: job.reference,
      p_provider_payout_id: "pout_MATCH001",
      p_provider_status: "processed",
      p_amount: job.amount,
      p_currency: "INR",
      p_fund_account_id: "fa_MATCH001",
    };
    for (const diff of [
      { p_currency: "USD" },
      { p_amount: 1 },
      { p_fund_account_id: "fa_OTHER001" },
      { p_provider_payout_id: null },
    ]) {
      expect(await t.rpc("service", "apply_payout_event", { ...fields, ...diff })).toBe("mismatch");
      expect((await log(manager)).find((p) => p.id === id)).toMatchObject({ status: "queued", needs_reconciliation: true });
    }
    await t.rpc("service", "apply_payout_event", { ...fields, p_utr: "BANK12345" });
    expect((await log(manager)).find((p) => p.id === id)).toMatchObject({ status: "paid", transfer_ref: "BANK12345" });
    await t.rpc("service", "apply_payout_event", { ...fields, p_provider_status: "reversed" });
    await expectDbError(prepare(person), /held/);
    expect(await t.query(person, "select ready::int,paid::int from get_payout_balances()")).toEqual([
      { ready: job.amount, paid: 0 },
    ]);
  });
});
