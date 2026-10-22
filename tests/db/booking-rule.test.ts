import { beforeAll, describe, expect, it } from "vitest";
import { createTestDb, expectDbError, intakePayload, type TestDb } from "./harness";

let t: TestDb;
let manager: string, sales: string, client: string;

beforeAll(async () => {
  t = await createTestDb();
  await t.createStaff("founder");
  manager = await t.createStaff("manager");
  sales = await t.createStaff("sales");
  client = await t.createStaff("client" as never);
});

async function project(quote: number) {
  const id = await t.rpc<string>(sales, "save_project_draft", { p_project_id: null, ...intakePayload({ project: { quote_amount: quote } }) });
  await t.rpc(sales, "submit_project", { p_project_id: id });
  return id;
}
const amount = async (id: string) => Number(await t.rpc(manager, "project_booking_amount", { p_project_id: id }));

describe("booking (advance) payment rule", () => {
  it("is exactly 30% of the agreed total for new agreements, rounded to the paisa", async () => {
    const a = await project(1600000); // INR 16,000
    const [{ booking_rule }] = await t.admin<{ booking_rule: number }>("select booking_rule from projects where id = $1", [a]);
    expect(booking_rule).toBe(2);
    expect(await amount(a)).toBe(480000); // INR 4,800 (not rounded to INR 5,000)
    expect(await amount(await project(999999))).toBe(300000); // 299,999.7 paise -> 300,000
    expect(await amount(await project(333333))).toBe(100000); // 99,999.9 -> 100,000
    expect(await amount(await project(50000))).toBe(15000); // INR 150 — no INR 1,000 minimum
  });

  it("keeps the original rounded rule for projects agreed before the change", async () => {
    const legacy = await project(1600000);
    await t.admin("update projects set booking_rule = 1 where id = $1", [legacy]);
    expect(await amount(legacy)).toBe(500000); // 30% rounded to the nearest INR 1,000
    await expectDbError(
      t.rpc(manager, "request_payment", {
        p_project_id: legacy, p_kind: "advance", p_amount: 480000, p_currency: "INR", p_description: "Booking", p_notify_customer: false,
      }),
      /booking payment is INR 5000\.00/,
    );
  });

  it("refuses a wrong booking amount and hides the rule from outsiders", async () => {
    const id = await project(1600000);
    await expectDbError(
      t.rpc(manager, "request_payment", { p_project_id: id, p_kind: "advance", p_amount: 500000, p_currency: "INR", p_description: "Booking", p_notify_customer: false }),
      /booking payment is INR 4800\.00/,
    );
    await t.rpc(manager, "request_payment", { p_project_id: id, p_kind: "advance", p_amount: 480000, p_currency: "INR", p_description: "Booking", p_notify_customer: false });
    await expectDbError(t.rpc(client, "project_booking_amount", { p_project_id: id }), /not found/);
    await expectDbError(t.query(sales, "select private.exact_booking_amount(100)"), /permission denied/);
  });
});
