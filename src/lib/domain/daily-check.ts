/**
 * The founder's / manager's daily check: a few rows that are either "clear"
 * or say how many things need a decision, with a link straight to them.
 * Numbers come from get_daily_check(); this file is pure so it can be tested.
 */

export interface SalesDay {
  id: string;
  name: string;
  calls: number;
  interested: number;
  new_leads: number;
  active_at: string | null;
}

export interface DailyNumbers {
  day: string;
  calls: number;
  interested: number;
  new_leads: number;
  /** Paise received (payments completed that day). */
  money_in: number;
  payments_paid: number;
  payments_to_approve: number;
  /** Founder only. */
  payouts_to_review?: number;
  /** Founder only. */
  refunds_to_decide?: number;
  payment_problems: number;
  to_assign: number;
  to_check: number;
  late_projects: number;
  unowned_leads: number;
  quiet_staff: number;
  sales: SalesDay[];
}

export interface DailyCheck {
  today: DailyNumbers;
  yesterday: DailyNumbers;
  /** People with money ready to pay out (past the refund window, a usable UPI ID, nothing open). */
  payoutsReady?: number;
}

export interface CheckStep {
  key: "money" | "payouts" | "projects" | "problems" | "team";
  title: string;
  /** What is waiting, in a few words ("2 payment links · 1 payout"). */
  detail: string;
  count: number;
  href: string;
}

const part = (n: number | undefined, one: string, many: string) => (n ? `${n} ${n === 1 ? one : many}` : null);

/** The rows of the check. A row with count 0 is clear. */
export function dailyCheckSteps(n: DailyNumbers, founder: boolean, payoutsReady = 0): CheckStep[] {
  const steps: CheckStep[] = [];
  if (founder) {
    const payments = n.payments_to_approve;
    const payouts = n.payouts_to_review ?? 0;
    const refunds = n.refunds_to_decide ?? 0;
    steps.push({
      key: "money",
      title: "Approve money",
      detail:
        [part(payments, "payment link", "payment links"), part(payouts, "staff payout to review", "staff payouts to review"), part(payoutsReady, "person ready to be paid", "people ready to be paid"), part(refunds, "refund", "refunds")]
          .filter(Boolean)
          .join(" · ") || "No payment links, payouts or refunds waiting",
      count: payments + payouts + payoutsReady + refunds,
      href: payments ? "/payments?status=awaiting_approval" : payouts ? "/payouts?status=pending_review" : payoutsReady ? "/payouts" : refunds ? "/refunds" : "/payments",
    });
  } else {
    // Managers prepare the payouts; the founder sends them.
    steps.push({
      key: "payouts",
      title: "Pay the team",
      detail: part(payoutsReady, "person is ready to be paid", "people are ready to be paid") ?? "Nobody is waiting to be paid",
      count: payoutsReady,
      href: "/payouts",
    });
  }
  steps.push({
    key: "projects",
    title: "Keep projects moving",
    detail:
      [part(n.to_assign, "paid project needs a developer", "paid projects need a developer"), part(n.to_check, "request or preview to check", "requests or previews to check")]
        .filter(Boolean)
        .join(" · ") || "Nothing waiting for a developer or a review",
    count: n.to_assign + n.to_check,
    href: n.to_assign ? "/projects?status=awaiting_assignment" : n.to_check ? "/projects?stage=request" : "/projects",
  });
  steps.push({
    key: "problems",
    title: "Fix problems",
    detail:
      [part(n.late_projects, "project past its deadline", "projects past their deadline"), part(n.payment_problems, "payment problem", "payment problems")]
        .filter(Boolean)
        .join(" · ") || "No late projects or payment problems",
    count: n.late_projects + n.payment_problems,
    href: n.late_projects ? "/projects?overdue=1" : n.payment_problems ? "/issues" : "/projects",
  });
  steps.push({
    key: "team",
    title: "Check the team",
    detail:
      [part(n.quiet_staff, "person not active for 2+ days", "people not active for 2+ days"), part(n.unowned_leads, "enquiry without an owner", "enquiries without an owner")]
        .filter(Boolean)
        .join(" · ") || "Everyone is active and every enquiry has an owner",
    count: n.quiet_staff + n.unowned_leads,
    href: n.quiet_staff ? "/team/activity" : n.unowned_leads ? "/leads?status=new" : "/team/activity",
  });
  return steps;
}

/** Sales people who have not made a call today, for a nudge. */
export function salesWithoutCalls(n: DailyNumbers): SalesDay[] {
  return n.sales.filter((s) => s.calls === 0);
}
