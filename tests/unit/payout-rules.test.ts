import { describe, expect, it } from "vitest";
import { DEFAULT_PAYOUT_SETTINGS, payoutRulesFor, registrationBlockedByUpi, settingNumber } from "@/lib/domain/payout-rules";
import { dailyCheckSteps, type DailyNumbers } from "@/lib/domain/daily-check";

const numbers = (): DailyNumbers => ({
  day: "2026-12-16", calls: 0, interested: 0, new_leads: 0, money_in: 0, payments_paid: 0, payments_to_approve: 0, payouts_to_review: 0,
  refunds_to_decide: 0, payment_problems: 0, to_assign: 0, to_check: 0, late_projects: 0, unowned_leads: 0, quiet_staff: 0, sales: [],
});

describe("UPI rules", () => {
  it("stops Sales from registering customers until a usable UPI ID is added", () => {
    expect(registrationBlockedByUpi("sales", "missing")).toBe(true);
    expect(registrationBlockedByUpi("sales", "rejected")).toBe(true);
    // Added and waiting for the founder is enough: nobody is stopped while a check is pending.
    expect(registrationBlockedByUpi("sales", "unverified")).toBe(false);
    expect(registrationBlockedByUpi("sales", "pending_approval")).toBe(false);
    expect(registrationBlockedByUpi("sales", "verified")).toBe(false);
    for (const role of ["manager", "developer", "founder", "client"] as const) expect(registrationBlockedByUpi(role, "missing")).toBe(false);
  });

  it("states each role's percent from the frozen 30 / 30 / 25 / 15 split", () => {
    expect(payoutRulesFor("sales")[0].en).toMatch(/30%/);
    expect(payoutRulesFor("developer")[0].en).toMatch(/25%/);
    expect(payoutRulesFor("manager")[0].en).toMatch(/15%/);
    expect(payoutRulesFor("founder")[0].en).toMatch(/30%/);
    expect(payoutRulesFor("client")).toEqual([]);
  });

  it("uses the founder's real settings, and never tells anyone to pay a person", () => {
    const rules = payoutRulesFor("sales", { holdDays: 10, minAmount: 50000, coolingHours: 48 });
    const text = rules.map((r) => r.en).join(" ");
    expect(text).toMatch(/waits 10 days/);
    expect(text).toMatch(/₹500/);
    expect(text).toMatch(/wait 48 hours/);
    expect(text).toMatch(/Customers never pay you or your UPI ID/);
    // Hindi is there for every line.
    expect(rules.every((r) => r.hi.length > 10)).toBe(true);
    expect(settingNumber("7", 1)).toBe(7);
    expect(settingNumber(null, DEFAULT_PAYOUT_SETTINGS.holdDays)).toBe(7);
    expect(settingNumber(-3, 9)).toBe(9);
  });
});

describe("pay the team nudge", () => {
  it("counts people ready to be paid in the founder's money row", () => {
    const money = dailyCheckSteps(numbers(), true, 3).find((s) => s.key === "money")!;
    expect(money).toMatchObject({ count: 3, href: "/payouts", detail: "3 people ready to be paid" });
  });

  it("gives managers their own row and keeps the founder-only money row away", () => {
    const steps = dailyCheckSteps(numbers(), false, 1);
    expect(steps.map((s) => s.key)).not.toContain("money");
    expect(steps.find((s) => s.key === "payouts")).toMatchObject({ count: 1, href: "/payouts", detail: "1 person is ready to be paid" });
    expect(dailyCheckSteps(numbers(), false, 0).find((s) => s.key === "payouts")).toMatchObject({ count: 0, detail: "Nobody is waiting to be paid" });
  });
});
