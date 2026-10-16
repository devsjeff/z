import { inRange, perDay, rate, type PeriodRange } from "./periods";

/**
 * Team and business performance from authoritative records.
 *
 * Definitions (shown on the Reports page):
 * - Completed: a status change to "completed" (only managers/founder can make
 *   it). Submitting or delivering work does not count.
 * - Collected: amount actually paid on real (non-simulated) payments whose
 *   paid_at falls in the period, net of nothing — refunds are reported apart.
 * - Sales attribution: the project's sales agent (who filed it) or, for
 *   referral enquiries, the referring agent. Never "last person who touched it".
 * - Developer credit: the developers on the project when it was completed.
 */

export interface PerfProject {
  id: string;
  status: string;
  submitted_at: string | null;
  completed_at: string | null;
  deadline: string | null;
  sales_agent_id: string | null;
  developer_id: string | null;
  co_developer_id?: string | null;
  referral_agent_id?: string | null;
}
export interface PerfHistory {
  project_id: string;
  from_status: string | null;
  to_status: string;
  changed_by: string | null;
  created_at: string;
}
export interface PerfPayment {
  project_id: string;
  status: string;
  amount_paid: number;
  mode: string | null;
  paid_at: string | null;
}
export interface PerfRefund {
  status: string;
  amount: number;
  processed_at: string | null;
}
export interface PerfLead {
  created_at: string;
  status: string;
  referred_by: string | null;
}
export interface PerfPerson {
  id: string;
  full_name: string;
  role: string;
  is_active: boolean;
}

const DAY = 24 * 60 * 60 * 1000;
const n = (v: unknown) => Number(v) || 0;
const avg = (xs: number[]) => (xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10 : null);

export function computePerformance(
  input: { projects: PerfProject[]; history: PerfHistory[]; payments: PerfPayment[]; refunds: PerfRefund[]; leads: PerfLead[]; people: PerfPerson[] },
  range: PeriodRange,
  today: string,
) {
  const { projects, history, payments, refunds, leads, people } = input;
  const byId = new Map(projects.map((p) => [p.id, p]));
  const devsOf = (p: PerfProject | undefined) => (p ? [p.developer_id, p.co_developer_id ?? null].filter((x): x is string => Boolean(x)) : []);
  const creditAgent = (p: PerfProject | undefined) => p?.referral_agent_id ?? p?.sales_agent_id ?? null;

  // De-duplicate: one completion per project (the latest event).
  const completions = new Map<string, PerfHistory>();
  for (const h of history) if (h.to_status === "completed") completions.set(h.project_id, h);
  const completedInPeriod = [...completions.values()].filter((h) => inRange(h.created_at, range));
  const realPaid = payments.filter((p) => p.mode !== "simulated" && n(p.amount_paid) > 0);
  const paidInPeriod = realPaid.filter((p) => inRange(p.paid_at, range));
  const deliveryDays = (ids: string[]) =>
    avg(
      ids
        .map((id) => byId.get(id))
        .filter((p): p is PerfProject => Boolean(p?.submitted_at && p?.completed_at))
        .map((p) => (new Date(p.completed_at!).getTime() - new Date(p.submitted_at!).getTime()) / DAY),
    );
  const leadsInPeriod = leads.filter((l) => inRange(l.created_at, range));

  const business = {
    leads: leadsInPeriod.length,
    leadsConverted: leadsInPeriod.filter((l) => l.status === "converted").length,
    requests: projects.filter((p) => inRange(p.submitted_at, range)).length,
    started: history.filter((h) => h.to_status === "in_progress" && h.from_status === "assigned" && inRange(h.created_at, range)).length,
    completed: completedInPeriod.length,
    cancelled: history.filter((h) => h.to_status === "cancelled" && inRange(h.created_at, range)).length,
    overdueNow: projects.filter((p) => p.deadline && p.deadline < today && !["completed", "cancelled", "delivered", "draft"].includes(p.status)).length,
    collected: paidInPeriod.reduce((s, p) => s + n(p.amount_paid), 0),
    refunded: refunds.filter((r) => r.status === "processed" && inRange(r.processed_at, range)).reduce((s, r) => s + n(r.amount), 0),
    avgDeliveryDays: deliveryDays(completedInPeriod.map((h) => h.project_id)),
    completionsPerDay: perDay(
      completedInPeriod.map((h) => h.created_at),
      range,
    ),
  };
  const leadConversion = rate(business.leadsConverted, business.leads);

  const sales = people
    .filter((p) => p.role === "sales")
    .map((agent) => {
      const mine = projects.filter((p) => creditAgent(p) === agent.id);
      const mineIds = new Set(mine.map((p) => p.id));
      const submitted = mine.filter((p) => inRange(p.submitted_at, range)).length;
      const completed = completedInPeriod.filter((h) => mineIds.has(h.project_id)).length;
      return {
        id: agent.id,
        name: agent.full_name,
        active: agent.is_active,
        requests: submitted,
        leadsFromLink: leadsInPeriod.filter((l) => l.referred_by === agent.id).length,
        completed,
        collected: paidInPeriod.filter((p) => mineIds.has(p.project_id)).reduce((s, p) => s + n(p.amount_paid), 0),
        lifetimeCompleted: [...completions.values()].filter((h) => mineIds.has(h.project_id)).length,
      };
    })
    .sort((a, b) => b.collected - a.collected || b.requests - a.requests);

  const developers = people
    .filter((p) => p.role === "developer")
    .map((dev) => {
      const onIt = (id: string) => devsOf(byId.get(id)).includes(dev.id);
      const active = projects.filter((p) => devsOf(p).includes(dev.id) && !["completed", "cancelled", "draft"].includes(p.status));
      const done = completedInPeriod.filter((h) => onIt(h.project_id));
      return {
        id: dev.id,
        name: dev.full_name,
        active: dev.is_active,
        current: active.length,
        overdue: active.filter((p) => p.deadline && p.deadline < today && p.status !== "delivered").length,
        completed: done.length,
        lifetimeCompleted: [...completions.values()].filter((h) => onIt(h.project_id)).length,
        revisions: history.filter((h) => h.to_status === "revision_requested" && inRange(h.created_at, range) && onIt(h.project_id)).length,
        avgDeliveryDays: deliveryDays(done.map((h) => h.project_id)),
      };
    })
    .sort((a, b) => b.completed - a.completed || a.name.localeCompare(b.name));

  const managers = people
    .filter((p) => p.role === "manager" || p.role === "founder")
    .map((m) => {
      const mine = history.filter((h) => h.changed_by === m.id && inRange(h.created_at, range));
      return {
        id: m.id,
        name: m.full_name,
        role: m.role,
        reviewed: mine.filter((h) => h.from_status === "submitted" || h.from_status === "manager_review").length,
        assigned: mine.filter((h) => h.to_status === "assigned").length,
        reviews: mine.filter((h) => h.from_status === "internal_review").length,
        revisions: mine.filter((h) => h.to_status === "revision_requested").length,
        completed: completedInPeriod.filter((h) => h.changed_by === m.id).length,
      };
    })
    .filter((m) => m.role === "manager" || m.reviewed + m.assigned + m.reviews + m.completed > 0);

  return { business: { ...business, leadConversion }, sales, developers, managers };
}
