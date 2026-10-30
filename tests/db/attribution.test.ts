import { beforeAll, describe, expect, it } from "vitest";
import { createTestDb, expectDbError, intakePayload, type TestDb } from "./harness";

let t: TestDb;
let founder: string, manager: string, salesA: string, salesB: string, inactiveSales: string, dev: string;
let codeA: string, codeB: string, inactiveCode: string;

const lead = (overrides: Record<string, unknown> = {}) => ({
  p_name: "Ravi Kumar",
  p_phone: "+91 98765 70001",
  p_email: "ravi@example.com",
  p_business_name: "Ravi Sweets",
  p_category: "restaurant",
  p_city: "Indore",
  p_service: "website",
  p_template_id: "cafe-casual",
  p_message: "",
  p_referral_code: null,
  p_ip_hash: null,
  ...overrides,
});
const code = async (id: string) => (await t.admin<{ referral_code: string }>("select referral_code from profiles where id = $1", [id]))[0].referral_code;

beforeAll(async () => {
  t = await createTestDb({ salesHandoffGate: false });
  founder = await t.createStaff("founder");
  manager = await t.createStaff("manager");
  salesA = await t.createStaff("sales", "Agent A");
  salesB = await t.createStaff("sales", "Agent B");
  inactiveSales = await t.createStaff("sales", "Agent Gone");
  dev = await t.createStaff("developer");
  codeA = await code(salesA);
  codeB = await code(salesB);
  inactiveCode = await code(inactiveSales);
  await t.admin("update profiles set is_active = false where id = $1", [inactiveSales]);
});

describe("referral codes", () => {
  it("accepts only codes of active eligible staff", async () => {
    expect(await t.rpc("anon", "check_referral_code", { p_code: codeA })).toBe(true);
    expect(await t.rpc("anon", "check_referral_code", { p_code: inactiveCode })).toBe(false);
    expect(await t.rpc("anon", "check_referral_code", { p_code: "ZZZZZZZZ" })).toBe(false);
    expect(await t.rpc("anon", "check_referral_code", { p_code: "bad'code" })).toBe(false);
  });

  it("does not credit an inactive agent's link", async () => {
    const ref = await t.rpc<string>("service", "submit_public_lead", lead({ p_phone: "+91 98765 70009", p_referral_code: inactiveCode }));
    const [row] = await t.admin<{ referred_by: string | null; source: string }>("select referred_by, source from leads where reference = $1", [ref]);
    expect(row).toEqual({ referred_by: null, source: "direct" });
  });
});

describe("conflicts go to review instead of double commission", () => {
  it("flags a returning customer who arrives through a different agent", async () => {
    await t.rpc("service", "submit_public_lead", lead({ p_referral_code: codeA }));
    const second = await t.rpc<string>("service", "submit_public_lead", lead({ p_referral_code: codeB }));
    const reviews = await t.admin<{ kind: string; current_agent_id: string; other_agent_id: string; status: string }>(
      "select r.kind, r.current_agent_id, r.other_agent_id, r.status from attribution_reviews r join leads l on l.id = r.lead_id where l.reference = $1",
      [second],
    );
    expect(reviews).toEqual([{ kind: "existing_customer_other_agent", current_agent_id: salesB, other_agent_id: salesA, status: "open" }]);
    // The original enquiry keeps agent A; nothing was silently reassigned.
    const [first] = await t.admin<{ referred_by: string }>("select referred_by from leads where phone_key = '9876570001' order by created_at limit 1");
    expect(first.referred_by).toBe(salesA);
  });

  it("records a second agent link seen by the website (service role only)", async () => {
    const ref = await t.rpc<string>("service", "submit_public_lead", lead({ p_phone: "+91 98765 70002", p_referral_code: codeA }));
    await expectDbError(t.rpc(salesB, "flag_referral_conflict", { p_lead_reference: ref, p_other_code: codeB }), /permission denied/);
    await t.rpc("service", "flag_referral_conflict", { p_lead_reference: ref, p_other_code: codeB });
    await t.rpc("service", "flag_referral_conflict", { p_lead_reference: ref, p_other_code: codeB }); // idempotent
    await t.rpc("service", "flag_referral_conflict", { p_lead_reference: ref, p_other_code: codeA }); // same agent: ignored
    const rows = await t.admin("select r.id from attribution_reviews r join leads l on l.id = r.lead_id where l.reference = $1 and r.kind = 'conflicting_links'", [ref]);
    expect(rows).toHaveLength(1);
  });

  it("is visible to the founder and managers only, and closing needs a decision", async () => {
    expect((await t.query(manager, "select id from attribution_reviews")).length).toBeGreaterThan(0);
    for (const who of [salesA, salesB, dev]) expect(await t.query(who, "select id from attribution_reviews")).toEqual([]);
    const [r] = await t.admin<{ id: string }>("select id from attribution_reviews where status = 'open' limit 1");
    await expectDbError(t.rpc(salesA, "resolve_attribution_review", { p_review_id: r.id, p_status: "resolved", p_resolution: "Keep agent A" }), /permission|not allowed/i);
    await expectDbError(t.rpc(manager, "resolve_attribution_review", { p_review_id: r.id, p_status: "resolved", p_resolution: "" }), /what was decided/);
    await t.rpc(manager, "resolve_attribution_review", { p_review_id: r.id, p_status: "resolved", p_resolution: "Customer confirmed agent A first" });
    const [log] = await t.admin("select id from audit_logs where action = 'attribution_review.closed' and entity_id = $1", [r.id]);
    expect(log).toBeDefined();
  });
});

describe("commission recipient changes", () => {
  async function agentProject() {
    const id = await t.rpc<string>(salesA, "save_project_draft", { p_project_id: null, ...intakePayload() });
    await t.rpc(salesA, "submit_project", { p_project_id: id });
    return id;
  }

  it("cannot be changed directly, even by privileged code, without the audited function", async () => {
    const id = await agentProject();
    await expectDbError(t.admin("update projects set referral_agent_id = $2 where id = $1", [id, salesB]), /founder or a manager, with a reason/);
    await expectDbError(t.admin("update projects set commission_percent = 50 where id = $1", [id]), /founder or a manager, with a reason/);
    await expectDbError(t.query(salesA, "update projects set commission_percent = 50 where id = $1", [id]), /permission denied/);
  });

  it("requires founder/manager, a reason, no self-credit, and audits old and new values", async () => {
    const id = await agentProject();
    await expectDbError(t.rpc(salesA, "set_project_acquisition", { p_project_id: id, p_acquisition: "direct", p_agent_id: null, p_reason: "I want to change it now" }), /permission|not allowed/i);
    await expectDbError(t.rpc(manager, "set_project_acquisition", { p_project_id: id, p_acquisition: "agent", p_agent_id: salesB, p_reason: "short" }), /at least 10 characters/);
    await expectDbError(t.rpc(manager, "set_project_acquisition", { p_project_id: id, p_acquisition: "agent", p_agent_id: manager, p_reason: "Manager brought this customer" }), /yourself/);
    await t.rpc(manager, "set_project_acquisition", { p_project_id: id, p_acquisition: "agent", p_agent_id: salesB, p_reason: "Agent B made the first visit; confirmed by customer" });
    const [p] = await t.admin<{ referral_agent_id: string; commission_percent: string }>("select referral_agent_id, commission_percent::text from projects where id = $1", [id]);
    expect(p.referral_agent_id).toBe(salesB);
    expect(p.commission_percent).toBe("30.00"); // the rate frozen on the project is kept
    const [log] = await t.admin<{ metadata: Record<string, string> }>("select metadata from audit_logs where action = 'project.attribution_changed' and entity_id = $1", [id]);
    expect(log.metadata).toMatchObject({ from_agent: salesA, to_agent: salesB, reason: "Agent B made the first visit; confirmed by customer" });
    expect(founder).toBeTruthy();
  });
});
