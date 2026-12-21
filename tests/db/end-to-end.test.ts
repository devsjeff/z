import { beforeAll, describe, expect, it } from "vitest";
import { createTestDb, expectDbError, intakePayload, payProject, verifyUpi, type TestDb } from "./harness";

/**
 * The whole simulated business workflow in one database, using only the
 * functions the app calls (no shortcuts): referral link → website enquiry →
 * project → booking payment (provider event) → developer → preview → final
 * payment → delivery → completion → commission → founder-approved payout.
 * No real provider and no real money is involved.
 */
let t: TestDb;
let founder: string, manager: string, sales: string, dev: string, client: string;
let referralCode: string;

beforeAll(async () => {
  t = await createTestDb({ salesHandoffGate: false });
  founder = await t.createStaff("founder");
  manager = await t.createStaff("manager");
  sales = await t.createStaff("sales", "Riya Agent");
  dev = await t.createStaff("developer");
  client = await t.createStaff("client" as never);
  [{ referralCode }] = await t.admin<{ referralCode: string }>("select referral_code as \"referralCode\" from profiles where id = $1", [sales]);
  await t.rpc(founder, "update_app_setting", { p_key: "payout_hold_days", p_value: 0 });
});

describe("end-to-end workflow", () => {
  it("pays the referring agent exactly 30% of what the customer paid, once, after founder approval", async () => {
    // 1. A visitor opens the agent's link and sends the public quote form.
    expect(await t.rpc("anon", "check_referral_code", { p_code: referralCode })).toBe(true);
    const leadRef = await t.rpc<string>("service", "submit_public_lead", {
      p_name: "Kiran Bakery",
      p_phone: "+91 98765 44001",
      p_email: "kiran@example.com",
      p_business_name: "Kiran Bakery",
      p_category: "",
      p_city: "Nagpur",
      p_service: "website",
      p_template_id: "",
      p_message: "Need a website",
      p_referral_code: referralCode,
      p_ip_hash: null,
    });
    const [lead] = await t.admin<{ id: string; referred_by: string }>("select id, referred_by from leads where reference = $1", [leadRef]);
    expect(lead.referred_by).toBe(sales);

    // 2. The agent converts it, completes the brief and submits it.
    const projectId = await t.rpc<string>(sales, "convert_lead_to_project", { p_lead_id: lead.id });
    await t.rpc(sales, "save_project_draft", { p_project_id: projectId, ...intakePayload() });
    await t.rpc(sales, "submit_project", { p_project_id: projectId });
    const [project] = await t.admin<{ referral_agent_id: string; commission_percent: string; booking_rule: number }>(
      "select referral_agent_id, commission_percent::text, booking_rule from projects where id = $1",
      [projectId],
    );
    expect(project).toEqual({ referral_agent_id: sales, commission_percent: "30.00", booking_rule: 3 });

    // 3. No work, delivery or commission before money arrives.
    expect(await t.query(sales, "select id from earnings_ledger")).toEqual([]);

    // 4. Rounded booking payment confirmed by the provider, then the team builds.
    await payProject(t, projectId, manager, founder, "live");
    await t.rpc(manager, "assign_project_team", { p_project_id: projectId, p_developer_ids: `{${dev}}`, p_note: null });
    await t.rpc(dev, "transition_project", { p_project_id: projectId, p_to: "in_progress" });
    await t.rpc(dev, "set_project_links", {
      p_project_id: projectId, p_repo_url: "https://github.com/zep/kiran-bakery", p_preview_url: "https://preview.example.com/kiran", p_live_url: null,
    });
    await t.rpc(dev, "transition_project", { p_project_id: projectId, p_to: "internal_review" });
    await t.rpc(manager, "transition_project", { p_project_id: projectId, p_to: "ready_for_delivery" });
    // The manager approved the website: developer (25%) and manager (15%) shares
    // of the booking are credited now, not at completion.
    const early = await t.admin<{ kind: string; amount: number }>(
      "select kind, sum(amount)::int as amount from earnings_ledger where project_id = $1 and kind in ('developer_share', 'manager_share') group by kind order by kind",
      [projectId],
    );
    expect(early).toEqual([
      { kind: "developer_share", amount: 125000 },
      { kind: "manager_share", amount: 75000 },
    ]);
    expect(await t.rpc(manager, "project_payment_clearance", { p_project_id: projectId })).toMatch(/final payment is still waiting/);
    await expectDbError(t.rpc(manager, "transition_project", { p_project_id: projectId, p_to: "delivered" }), /live website link/);

    // 5. Final balance confirmed by the provider → live link handed over → completed.
    await payProject(t, projectId, manager, founder, "live");
    await t.rpc(manager, "set_project_links", { p_project_id: projectId, p_preview_url: "https://preview.example.com/kiran", p_live_url: "https://kiran.example.com" });
    await t.rpc(manager, "transition_project", { p_project_id: projectId, p_to: "delivered" });
    await t.rpc(manager, "transition_project", { p_project_id: projectId, p_to: "completed" });

    // 6. The customer sees progress but never commission.
    await t.rpc(manager, "grant_client_project_access", { p_user_id: client, p_project_id: projectId });
    expect(JSON.stringify(await t.rpc(client, "get_client_project", { p_project_id: projectId }))).not.toMatch(/commission|referral|earning|payout/i);

    // 7. Ledger: booking + final = 30% of INR 16,000, visible to the agent.
    const mine = await t.query<{ kind: string; amount: number }>(sales, "select kind, amount::int from earnings_ledger order by created_at");
    expect(mine).toEqual([
      { kind: "commission_earned", amount: 150000 },
      { kind: "commission_earned", amount: 330000 },
    ]);

    // 7b. The final payment tops the developer (25%) and manager (15%) shares up; the founder also receives 30% per payment.
    const shares = await t.admin<{ kind: string; beneficiary_id: string; amount: number }>(
      "select kind, beneficiary_id, sum(amount)::int as amount from earnings_ledger where project_id = $1 and kind in ('developer_share', 'manager_share') group by kind, beneficiary_id order by kind",
      [projectId],
    );
    expect(shares).toEqual([
      { kind: "developer_share", beneficiary_id: dev, amount: 400000 },
      { kind: "manager_share", beneficiary_id: manager, amount: 240000 },
    ]);
    const [{ company }] = await t.admin<{ company: number }>(
      "select coalesce(sum(amount), 0)::int as company from payment_allocations where project_id = $1 and role = 'company'",
      [projectId],
    );
    expect(company).toBe(0);
    const [{ founderShare }] = await t.admin<{ founderShare: number }>(
      "select coalesce(sum(amount), 0)::int as \"founderShare\" from payment_allocations where project_id = $1 and role = 'founder'",
      [projectId],
    );
    expect(founderShare).toBe(480000);

    // 8. No UPI ID yet → the commission is held, not paid and not moved to anyone else.
    await expectDbError(t.rpc(manager, "create_payout", { p_beneficiary_id: sales }), /Payout held: No UPI ID added/);
    await verifyUpi(t, sales, founder);

    // 9. Manager prepares and approves; only the founder records the transfer.
    const payoutId = await t.rpc<string>(manager, "create_payout", { p_beneficiary_id: sales, p_note: "Kiran Bakery" });
    await t.rpc(manager, "review_payout", { p_payout_id: payoutId, p_approve: true });
    await t.rpc(founder, "record_manual_payout", { p_payout_id: payoutId, p_external_reference: "UTR-E2E-0001", p_paid_on: new Date().toISOString().slice(0, 10) });

    const [balance] = await t.query<{ ready: number; paid: number }>(sales, "select ready::int, paid::int from get_payout_balances()");
    expect(balance).toEqual({ ready: 0, paid: 480000 });
    await expectDbError(t.rpc(manager, "create_payout", { p_beneficiary_id: sales }), /Nothing is ready/);
    const told = await t.admin("select title from notifications where user_id = $1 and title in ('Commission earned', 'Payout sent')", [sales]);
    expect(told.length).toBe(3);
  });
});
