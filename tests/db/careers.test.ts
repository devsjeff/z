import { beforeAll, describe, expect, it } from "vitest";
import { createTestDb, expectDbError, type TestDb } from "./harness";

let t: TestDb;
let manager: string;
let sales: string;

beforeAll(async () => {
  t = await createTestDb();
  manager = await t.createStaff("manager");
  sales = await t.createStaff("sales");
});

const sample = (email = "applicant@example.test") => ({
  p_role: "web_developer",
  p_full_name: "Test Applicant",
  p_email: email,
  p_phone: "+919876543210",
  p_city: "Agra, India",
  p_education: "Bachelor degree",
  p_age: 24,
  p_gender: "",
  p_experience: "Learning React",
  p_resume_url: "",
  p_consent: true,
  p_ip_hash: "a".repeat(64),
});

describe("career application access and review", () => {
  it("accepts applications only through the service role and limits repeats", async () => {
    const reference = await t.rpc<string>("service", "submit_career_application", sample());
    expect(reference).toMatch(/^CAREER-/);
    await expectDbError(t.rpc("anon", "submit_career_application", sample("public@example.test")), /permission denied/i);
    await expectDbError(t.rpc("service", "submit_career_application", sample()), /just received/);
  });

  it("aligns the untouched referral commission default with the public 30% offer", async () => {
    const [setting] = await t.query<{ value: string }>("service", "select value #>> '{}' as value from app_settings where key = 'agent_commission_percent'");
    expect(Number(setting.value)).toBe(30);
  });

  it("keeps applicant details staff-only and permits managers to update the pipeline", async () => {
    const reference = await t.rpc<string>("service", "submit_career_application", sample("private@example.test"));
    const [app] = await t.query<{ id: string; reference: string; status: string; age: number }>(manager, "select id, reference, status, age from career_applications where reference = $1", [reference]);
    expect(app).toMatchObject({ reference, status: "new", age: 24 });
    expect(await t.query(sales, "select id from career_applications")).toHaveLength(0);
    await t.rpc(manager, "manage_career_application", { p_id: app.id, p_status: "shortlisted", p_is_important: true, p_internal_note: "Contact this week", p_delete: false });
    const [updated] = await t.query<{ status: string; is_important: boolean; internal_note: string }>(manager, "select status, is_important, internal_note from career_applications where id = $1", [app.id]);
    expect(updated).toEqual({ status: "shortlisted", is_important: true, internal_note: "Contact this week" });
    await expectDbError(t.rpc(sales, "manage_career_application", { p_id: app.id, p_status: "declined", p_is_important: false, p_internal_note: "", p_delete: false }), /permission/i);
  });

  it("removes an application when an authorized manager confirms deletion", async () => {
    const reference = await t.rpc<string>("service", "submit_career_application", sample("delete@example.test"));
    const [app] = await t.query<{ id: string }>(manager, "select id from career_applications where reference = $1", [reference]);

    await t.rpc(manager, "manage_career_application", {
      p_id: app.id,
      p_status: "new",
      p_is_important: false,
      p_internal_note: "",
      p_delete: true,
    });

    expect(await t.query(manager, "select id from career_applications where id = $1", [app.id])).toHaveLength(0);
    await expectDbError(
      t.rpc(sales, "manage_career_application", {
        p_id: app.id,
        p_status: "new",
        p_is_important: false,
        p_internal_note: "",
        p_delete: true,
      }),
      /permission/i,
    );
  });

  it("lets managers approve an applicant only with a matching active staff account", async () => {
    const reference = await t.rpc<string>("service", "submit_career_application", sample("approved@example.test"));
    const [app] = await t.query<{ id: string }>(manager, "select id from career_applications where reference = $1", [reference]);
    const developer = await t.createStaff("developer");
    await t.admin("update profiles set email = 'approved@example.test' where id = $1", [developer]);

    await expectDbError(t.rpc(sales, "approve_career_application", { p_id: app.id, p_user_id: developer }), /permission/i);
    await t.rpc(manager, "approve_career_application", { p_id: app.id, p_user_id: developer });
    const [approved] = await t.query<{ status: string; approved_user_id: string }>(manager, "select status, approved_user_id from career_applications where id = $1", [app.id]);
    expect(approved).toEqual({ status: "approved", approved_user_id: developer });
    await expectDbError(t.rpc(manager, "approve_career_application", { p_id: app.id, p_user_id: developer }), /already been approved/i);
    await expectDbError(t.rpc(manager, "manage_career_application", { p_id: app.id, p_status: "reviewing", p_is_important: false, p_internal_note: "", p_delete: false }), /already approved/i);
  });

  it("rejects approval when the invited account email does not match the applicant", async () => {
    const reference = await t.rpc<string>("service", "submit_career_application", sample("different@example.test"));
    const [app] = await t.query<{ id: string }>(manager, "select id from career_applications where reference = $1", [reference]);
    const developer = await t.createStaff("developer");
    await expectDbError(t.rpc(manager, "approve_career_application", { p_id: app.id, p_user_id: developer }), /does not match/i);
  });
});
