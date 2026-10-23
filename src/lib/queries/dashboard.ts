import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { isPaymentStage, JOURNEY_STAGES, journeyStageOf, type JourneyStageKey, type PaymentStage } from "@/lib/domain/project-flow";
import type { ProjectStatus } from "@/lib/domain/project-status";
import type { BusinessCategory } from "@/lib/domain/page-templates";
import { developerProjectIds } from "@/lib/queries/projects";

type Supabase = Awaited<ReturnType<typeof createClient>>;

/**
 * Plain payment stage per project (no amounts), from get_project_payment_stages.
 * Returns an empty map when the migration is not applied yet, so dashboards
 * still render (the payment column then shows "—").
 */
export async function loadPaymentStages(supabase: Supabase, projectIds: string[]): Promise<Record<string, PaymentStage>> {
  const ids = [...new Set(projectIds)].slice(0, 200);
  if (ids.length === 0) return {};
  const { data, error } = await supabase.rpc("get_project_payment_stages", { p_project_ids: ids });
  if (error || !data || typeof data !== "object") {
    if (error && !["PGRST202", "42883"].includes(error.code ?? "")) console.error("[dashboard] payment stages failed", { code: error.code });
    return {};
  }
  const out: Record<string, PaymentStage> = {};
  for (const [id, stage] of Object.entries(data as Record<string, unknown>)) if (isPaymentStage(stage)) out[id] = stage;
  return out;
}

export type JourneyCounts = Record<JourneyStageKey, number> & { on_hold: number };

/** Count projects per journey stage. Completed work counts only for the last 30 days. */
export function countJourney(rows: { status: ProjectStatus; completed_at?: string | null }[], now = Date.now()): JourneyCounts {
  const counts = Object.fromEntries([...JOURNEY_STAGES.map((s) => [s.key, 0]), ["on_hold", 0]]) as JourneyCounts;
  const cutoff = now - 30 * 86_400_000;
  for (const r of rows) {
    if (r.status === "on_hold") counts.on_hold += 1;
    const key = journeyStageOf(r.status);
    if (!key) continue;
    if (key === "done" && (!r.completed_at || new Date(r.completed_at).getTime() < cutoff)) continue;
    counts[key] += 1;
  }
  return counts;
}

/* ---------------------------------------------------------------------------
 * Cached dashboard loaders. React cache() shares one result per request, so
 * the dashboard can stream several sections (each in its own <Suspense>)
 * without running the same query twice.
 * ------------------------------------------------------------------------ */

export interface DashboardProject {
  id: string;
  reference: string;
  status: ProjectStatus;
  deadline: string | null;
  progress_percent?: number;
  client: { business_name: string; category: BusinessCategory } | null;
  developer?: { full_name: string } | null;
  co_developer?: { full_name: string } | null;
  sales?: { full_name: string } | null;
}

const FLOW_SELECT =
  "id, reference, status, deadline, progress_percent, client:clients(business_name, category), developer:profiles!projects_developer_id_fkey(full_name), co_developer:profiles!projects_co_developer_id_fkey(full_name), sales:profiles!projects_sales_agent_id_fkey(full_name)";

/** "all" | "sales:<profile id>" | "dev:<profile id>" — a string so cache() can dedupe it. */
export type DashboardScope = string;

const scopeIds = cache(async (scope: DashboardScope): Promise<{ salesAgentId?: string; ids?: string[] }> => {
  if (scope.startsWith("sales:")) return { salesAgentId: scope.slice(6) };
  if (scope.startsWith("dev:")) return { ids: await developerProjectIds(scope.slice(4)) };
  return {};
});

/** Up to 200 open projects (not completed/cancelled) plus their payment stages. */
export const getOpenProjects = cache(async (scope: DashboardScope, order: "updated" | "deadline" | "activity") => {
  const supabase = await createClient();
  const { salesAgentId, ids } = await scopeIds(scope);
  let q = supabase.from("projects").select(FLOW_SELECT).not("status", "in", "(completed,cancelled)");
  if (salesAgentId) q = q.eq("sales_agent_id", salesAgentId);
  if (ids) q = q.in("id", ids);
  q =
    order === "deadline"
      ? q.order("deadline", { ascending: true, nullsFirst: false })
      : q.order(order === "activity" ? "last_activity_at" : "updated_at", { ascending: false });
  const { data } = await q.limit(200);
  const rows = (data ?? []) as unknown as DashboardProject[];
  const payments = await loadPaymentStages(supabase, rows.map((r) => r.id));
  return { rows, payments };
});

/** Status of every non-cancelled project in scope, for the six-step counts. */
export const getJourneyCounts = cache(async (scope: DashboardScope) => {
  const supabase = await createClient();
  const { salesAgentId, ids } = await scopeIds(scope);
  let q = supabase.from("projects").select("status, completed_at").neq("status", "cancelled");
  if (salesAgentId) q = q.eq("sales_agent_id", salesAgentId);
  if (ids) q = q.in("id", ids);
  const { data } = await q.limit(2000);
  return countJourney((data ?? []) as { status: ProjectStatus; completed_at: string | null }[]);
});
