import { beforeAll, describe, expect, it } from "vitest";
import { createTestDb, expectDbError, intakePayload, type TestDb } from "./harness";

let t: TestDb;
let sales: string;
let otherSales: string;

beforeAll(async () => {
  t = await createTestDb();
  await t.createStaff("founder");
  sales = await t.createStaff("sales");
  otherSales = await t.createStaff("sales");
});

async function createProject(email: string) {
  return t.rpc<string>(sales, "save_project_draft", {
    p_project_id: null,
    ...intakePayload({ client: { email }, project: { design_mode: "custom" } }),
  });
}

describe("sales client onboarding", () => {
  it("only grants the matching client access after the secure payment link exists", async () => {
    const projectId = await createProject("asha@example.com");
    const beforeInvite = await t.rpc<Record<string, unknown>>(sales, "get_sales_client_setup", { p_project_id: projectId });
    expect(beforeInvite).toMatchObject({ email: "asha@example.com", full_name: "Asha Rao", existing_user_id: null });

    const clientId = await t.createStaff("client" as never, "Asha Rao");
    await t.admin("update profiles set email = 'asha@example.com' where id = $1", [clientId]);
    const existingAccount = await t.rpc<Record<string, unknown>>(sales, "get_sales_client_setup", { p_project_id: projectId });
    expect(existingAccount.existing_user_id).toBe(clientId);
    expect(await t.rpc(clientId, "get_client_projects")).toEqual([]);

    const paymentId = await t.rpc<string>(sales, "request_sales_booking_payment", { p_project_id: projectId });
    await t.rpc("service", "attach_payment_link", {
      p_payment_id: paymentId,
      p_mode: "simulated",
      p_link_id: "sim_onboarding_link",
      p_link_url: "https://app.example.test/pay/link/onboarding",
      p_expires_at: null,
      p_actor: sales,
    });
    const salesSummary = await t.rpc<Record<string, unknown>[]>(sales, "get_project_payment_summaries", { p_project_id: projectId });
    expect(salesSummary).toContainEqual(expect.objectContaining({
      id: paymentId,
      payment_link_url: "https://app.example.test/pay/link/onboarding",
      amount: 500000,
      currency: "INR",
    }));
    await t.rpc(sales, "grant_sales_client_project_access", { p_project_id: projectId, p_user_id: clientId });

    const clientProjects = await t.rpc<Record<string, unknown>[]>(clientId, "get_client_projects");
    expect(clientProjects).toHaveLength(1);
    expect(clientProjects[0]).toMatchObject({ id: projectId });
    expect(await t.query(clientId, "select id from projects")).toEqual([]);
    await expectDbError(
      t.rpc(otherSales, "grant_sales_client_project_access", { p_project_id: projectId, p_user_id: clientId }),
      /sales representative assigned/,
    );
  });

  it("rejects a booking when the client email is missing", async () => {
    const projectId = await createProject("");
    await expectDbError(
      t.rpc(sales, "request_sales_booking_payment", { p_project_id: projectId }),
      /client email/,
    );
  });

  it("requires a valid client email before a project can be submitted", async () => {
    const projectId = await createProject("");
    await expectDbError(t.rpc(sales, "submit_project", { p_project_id: projectId }), /valid client email/);
    await expectDbError(createProject("not-an-email"), /valid email address/);
  });
});
