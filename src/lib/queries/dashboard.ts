import "server-only";
import type { createClient } from "@/lib/supabase/server";
import { isPaymentStage, JOURNEY_STAGES, journeyStageOf, type JourneyStageKey, type PaymentStage } from "@/lib/domain/project-flow";
import type { ProjectStatus } from "@/lib/domain/project-status";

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
