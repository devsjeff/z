import { beforeAll, describe, expect, it } from "vitest";
import { createTestDb, expectDbError, type TestDb } from "./harness";

let t: TestDb;
beforeAll(async () => {
  t = await createTestDb();
});

describe("public team counts", () => {
  it("returns only active staff counts to anonymous visitors", async () => {
    await t.createStaff("founder");
    await t.createStaff("manager");
    await t.createStaff("sales");
    await t.createStaff("sales", "Inactive sales", false);
    await t.createStaff("developer");
    await t.createStaff("client");

    const counts = await t.rpc<Record<string, number>>("anon", "get_public_team_counts");
    expect(counts).toEqual({ sales: 1, developers: 1, managers: 1, lead: 1, total: 4 });
    await expectDbError(t.query("anon", "select email from public.profiles"), /permission denied/);
  });
});
