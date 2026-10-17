import "server-only";
import { createClient } from "@/lib/supabase/server";
import { periodRange } from "@/lib/reports/periods";
import { computePerformance, type PerfHistory, type PerfLead, type PerfPayment, type PerfProject, type PerfRefund } from "@/lib/reports/performance";
import { todayIso } from "@/lib/format";

/** Lifetime numbers per person for the Team page (same definitions as Reports). */
export interface PersonNumbers {
  /** Sales: requests filed; Developer: unfinished now; Manager: projects assigned. */
  primary: number;
  /** Sales: deals shipped (completed); Developer/Manager: completed. */
  completed: number;
  /** Sales: distinct customers; Developer: overdue now; Manager: revisions requested. */
  secondary: number;
  /** Sales: money collected on their projects (paise). */
  collected: number;
}

async function safe<T>(q: PromiseLike<{ data: unknown; error: unknown }>): Promise<T[]> {
  try {
    const { data, error } = await q;
    return !error && Array.isArray(data) ? (data as T[]) : [];
  } catch {
    return [];
  }
}

export async function getPeopleNumbers(people: { id: string; full_name: string; role: string; is_active: boolean }[]): Promise<Map<string, PersonNumbers>> {
  const supabase = await createClient();
  const [projects, history, payments, leads] = await Promise.all([
    safe<PerfProject & { client_id: string }>(supabase.from("projects").select("*")),
    safe<PerfHistory>(
      supabase
        .from("project_status_history")
        .select("project_id, from_status, to_status, changed_by, created_at")
        .in("to_status", ["completed", "assigned", "revision_requested", "in_progress", "cancelled"]),
    ),
    safe<PerfPayment>(supabase.from("payments").select("project_id, status, amount_paid, mode, paid_at")),
    safe<PerfLead>(supabase.from("leads").select("created_at, status, referred_by")),
  ]);
  const perf = computePerformance({ projects, history, payments, refunds: [] as PerfRefund[], leads, people }, periodRange("lifetime"), todayIso());
  const out = new Map<string, PersonNumbers>();
  for (const s of perf.sales) {
    const customers = new Set(projects.filter((p) => (p.referral_agent_id ?? p.sales_agent_id) === s.id && p.submitted_at).map((p) => p.client_id));
    out.set(s.id, { primary: s.requests, completed: s.lifetimeCompleted, secondary: customers.size, collected: s.collected });
  }
  for (const d of perf.developers) out.set(d.id, { primary: d.current, completed: d.lifetimeCompleted, secondary: d.overdue, collected: 0 });
  for (const m of perf.managers) out.set(m.id, { primary: m.assigned, completed: m.completed, secondary: m.revisions, collected: 0 });
  return out;
}
