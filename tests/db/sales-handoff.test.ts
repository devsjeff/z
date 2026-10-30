import { beforeAll, describe, expect, it } from "vitest";
import { createTestDb, expectDbError, intakePayload, type TestDb } from "./harness";
import { SITE_TEMPLATES } from "@/lib/site-templates/catalog";

// Runs with the real rules: nothing is switched off here.
let t: TestDb;
let founder: string, manager: string, sales: string;

beforeAll(async () => {
  t = await createTestDb();
  founder = await t.createStaff("founder");
  manager = await t.createStaff("manager");
  sales = await t.createStaff("sales");
});

describe("sales project before the booking is paid", () => {
  it("stays with sales: it cannot be submitted, and managers cannot open it", async () => {
    const id = await t.rpc<string>(sales, "save_project_draft", { p_project_id: null, ...intakePayload() });
    await expectDbError(t.rpc(sales, "submit_project", { p_project_id: id }), /only after the booking payment is confirmed/);
    expect(await t.query(manager, "select id from projects where id = $1", [id])).toEqual([]);
    expect(await t.query(founder, "select id from projects where id = $1", [id])).toHaveLength(1);
  });

  it("uses the fixed package price, whatever the browser sends", async () => {
    const id = await t.rpc<string>(sales, "save_project_draft", { p_project_id: null, ...intakePayload({ project: { quote_amount: 100 } }) });
    const [row] = await t.admin<{ quote_amount: number }>("select quote_amount::int from projects where id = $1", [id]);
    expect(row.quote_amount).toBe(1600000);
  });
});

describe("catalog prices", () => {
  it("has a database price for every design a client can choose", async () => {
    const rows = await t.admin<{ template_id: string }>("select template_id from private.site_template_packages");
    const priced = new Set(rows.map((r) => r.template_id));
    expect(SITE_TEMPLATES.map((d) => d.id).filter((id) => !priced.has(id))).toEqual([]);
  });
});
