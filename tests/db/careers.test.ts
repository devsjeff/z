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

let phoneSeq = 0;
const sample = (email = "applicant@example.test", phone = `+9198765${String(10000 + phoneSeq++).slice(-5)}`) => ({
  p_role: "web_developer",
  p_full_name: "Test Applicant",
  p_email: email,
  p_phone: phone,
  p_city: "Agra, India",
  p_education: "Bachelor degree",
  p_age: 24,
  p_gender: "",
  p_experience: "Learning React",
  p_resume_url: "",
  p_consent: true,
  p_ip_hash: (crypto.randomUUID() + crypto.randomUUID()).replace(/-/g, ""),
});

describe("career application access and review", () => {
  it("accepts applications only through the service role, once per person", async () => {
    const first = await t.rpc<{ outcome: string; reference: string }>("service", "submit_career_application", sample("applicant@example.test", "+91 90000 11111"));
    expect(first).toMatchObject({ outcome: "created", reference: expect.stringMatching(/^CAREER-/) });
    await expectDbError(t.rpc("anon", "submit_career_application", sample("public@example.test")), /permission denied/i);

    // Same email, or same phone written differently: not stored again.
    const sameEmail = await t.rpc<{ outcome: string; reference: string }>("service", "submit_career_application", sample("APPLICANT@example.test"));
    expect(sameEmail).toMatchObject({ outcome: "duplicate", reference: first.reference });
    const samePhone = await t.rpc<{ outcome: string; reference: string }>("service", "submit_career_application", sample("other@example.test", "9000011111"));
    expect(samePhone).toMatchObject({ outcome: "duplicate", reference: first.reference });
    const [{ n }] = await t.admin<{ n: number }>("select count(*)::int as n from career_applications where email in ('applicant@example.test', 'other@example.test')");
    expect(n).toBe(1);

    // Someone already on the team is told to sign in.
    const member = await t.createStaff("sales");
    const [{ email }] = await t.admin<{ email: string }>("select email from profiles where id = $1", [member]);
    expect(await t.rpc("service", "submit_career_application", sample(email))).toEqual({ outcome: "member" });

    // A declined applicant may apply again later.
    const [app] = await t.query<{ id: string }>(manager, "select id from career_applications where reference = $1", [first.reference]);
    await t.rpc(manager, "manage_career_application", { p_id: app.id, p_status: "declined", p_is_important: false, p_internal_note: "", p_delete: false });
    expect(await t.rpc<{ outcome: string }>("service", "submit_career_application", sample("applicant@example.test", "+91 90000 11111"))).toMatchObject({ outcome: "created" });
  });

  it("reveals application status only after a one-time, service-only email verification", async () => {
    const pending = await t.rpc<{ reference: string }>("service", "submit_career_application", sample("waiting@example.test"));
    expect(pending.reference).toMatch(/^CAREER-/);
    const tokenHash = "a".repeat(64);
    const args = { p_email: "Waiting@example.test", p_token_hash: tokenHash, p_ip_hash: "b".repeat(64) };

    await expectDbError(t.rpc("anon", "issue_account_status_verification", args), /permission denied/i);
    await expectDbError(t.rpc(sales, "issue_account_status_verification", args), /permission denied/i);
    await t.rpc("service", "issue_account_status_verification", args);
    await expectDbError(t.rpc("anon", "consume_account_status_verification", { p_token_hash: tokenHash }), /permission denied/i);
    await expectDbError(t.rpc(sales, "consume_account_status_verification", { p_token_hash: tokenHash }), /permission denied/i);

    expect(await t.rpc("service", "consume_account_status_verification", { p_token_hash: tokenHash })).toBe("pending_application");
    expect(await t.rpc("service", "consume_account_status_verification", { p_token_hash: tokenHash })).toBeNull();
    const [{ lookup }] = await t.admin<{ lookup: string | null }>("select to_regprocedure('public.get_login_hint(text)')::text as lookup");
    expect(lookup).toBeNull();
  });

  it("rate-limits account status emails by address", async () => {
    for (const tokenHash of ["1", "2", "3"].map((n) => n.repeat(64))) {
      await t.rpc("service", "issue_account_status_verification", {
        p_email: "many@example.test",
        p_token_hash: tokenHash,
        p_ip_hash: null,
      });
    }
    await expectDbError(
      t.rpc("service", "issue_account_status_verification", {
        p_email: "many@example.test",
        p_token_hash: "4".repeat(64),
        p_ip_hash: null,
      }),
      /request limit reached/i,
    );
  });

  it("collects dashboard feedback from staff, visible to managers and the founder", async () => {
    await expectDbError(t.rpc(sales, "submit_app_feedback", { p_answers: {}, p_missing: "", p_easier: "" }), /at least one/);
    await expectDbError(t.rpc(sales, "submit_app_feedback", { p_answers: { next_action: "maybe" }, p_missing: "", p_easier: "" }), /Yes, No or Not sure/);
    const id = await t.rpc<string>(sales, "submit_app_feedback", { p_answers: { next_action: "yes", payment_status: "no", junk: "x" }, p_missing: "A button to call the client", p_easier: "" });
    const [row] = await t.query<{ answers: Record<string, string> }>(manager, "select answers from app_feedback where id = $1", [id]);
    expect(row.answers).toEqual({ next_action: "yes", payment_status: "no" });
    const otherSales = await t.createStaff("sales");
    expect(await t.query(otherSales, "select id from app_feedback")).toEqual([]);
  });

  it("aligns the untouched referral commission default with the public 30% offer", async () => {
    const [setting] = await t.query<{ value: string }>("service", "select value #>> '{}' as value from app_settings where key = 'agent_commission_percent'");
    expect(Number(setting.value)).toBe(30);
  });

  it("keeps applicant details staff-only and permits managers to update the pipeline", async () => {
    const reference = (await t.rpc<{ reference: string }>("service", "submit_career_application", sample("private@example.test"))).reference;
    const [app] = await t.query<{ id: string; reference: string; status: string; age: number }>(manager, "select id, reference, status, age from career_applications where reference = $1", [reference]);
    expect(app).toMatchObject({ reference, status: "new", age: 24 });
    expect(await t.query(sales, "select id from career_applications")).toHaveLength(0);
    await t.rpc(manager, "manage_career_application", { p_id: app.id, p_status: "shortlisted", p_is_important: true, p_internal_note: "Contact this week", p_delete: false });
    const [updated] = await t.query<{ status: string; is_important: boolean; internal_note: string }>(manager, "select status, is_important, internal_note from career_applications where id = $1", [app.id]);
    expect(updated).toEqual({ status: "shortlisted", is_important: true, internal_note: "Contact this week" });
    await expectDbError(t.rpc(sales, "manage_career_application", { p_id: app.id, p_status: "declined", p_is_important: false, p_internal_note: "", p_delete: false }), /permission/i);
  });

  it("removes an application when an authorized manager confirms deletion", async () => {
    const reference = (await t.rpc<{ reference: string }>("service", "submit_career_application", sample("delete@example.test"))).reference;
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
    const reference = (await t.rpc<{ reference: string }>("service", "submit_career_application", sample("approved@example.test"))).reference;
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
    const reference = (await t.rpc<{ reference: string }>("service", "submit_career_application", sample("different@example.test"))).reference;
    const [app] = await t.query<{ id: string }>(manager, "select id from career_applications where reference = $1", [reference]);
    const developer = await t.createStaff("developer");
    await expectDbError(t.rpc(manager, "approve_career_application", { p_id: app.id, p_user_id: developer }), /does not match/i);
  });
});
