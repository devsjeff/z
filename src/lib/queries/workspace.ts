import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { isMissingSchema } from "@/components/db-update-notice";
import { OPEN_LEAD_STATUSES } from "@/lib/domain/leads";
import type { BusinessCategory } from "@/lib/domain/page-templates";
import type { CallOutcome } from "@/lib/domain/workspace";

/** Counts for the menu and dashboard tiles, in one database call. Empty before the update is applied. */
export const getMyBadges = cache(async (): Promise<Record<string, number>> => {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_my_badges");
  if (error || !data) return {};
  return Object.fromEntries(Object.entries(data as Record<string, unknown>).map(([k, v]) => [k, Number(v) || 0]));
});

export interface MyTask {
  id: string;
  reference: string;
  title: string;
  details: string;
  due_on: string | null;
  priority: "normal" | "high";
  project_id: string | null;
  created_by_name: string;
  created_at: string;
  done: boolean;
  group_task: boolean;
}

export const getMyTasks = cache(async (): Promise<MyTask[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_my_tasks");
  return error ? [] : ((data ?? []) as MyTask[]);
});

export interface TeamTask {
  id: string;
  reference: string;
  title: string;
  audience: string;
  assignee_name: string | null;
  due_on: string | null;
  priority: "normal" | "high";
  created_by_name: string;
  created_at: string;
  targets: number;
  done: number;
}

export async function getTeamTasks(): Promise<TeamTask[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_team_tasks");
  return error ? [] : ((data ?? []) as TeamTask[]);
}

export interface MyAnnouncement {
  id: string;
  title: string;
  body: string;
  important: boolean;
  created_at: string;
  created_by_name: string;
  read: boolean;
}

export const getMyAnnouncements = cache(async (): Promise<MyAnnouncement[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_my_announcements");
  return error ? [] : ((data ?? []) as MyAnnouncement[]);
});

export interface MyNote {
  id: string;
  kind: "note" | "todo";
  body: string;
  done_at: string | null;
  created_at: string;
}

/** Open notes plus ones ticked in the last 2 days. null = feature not available yet. */
export const getMyNotes = cache(async (userId: string): Promise<MyNote[] | null> => {
  const supabase = await createClient();
  const since = new Date(Date.now() - 2 * 86400_000).toISOString();
  const { data, error } = await supabase
    .from("staff_notes")
    .select("id, kind, body, done_at, created_at")
    .eq("owner_id", userId)
    .or(`done_at.is.null,done_at.gte.${since}`)
    .order("created_at", { ascending: false })
    .limit(60);
  if (error) return isMissingSchema(error) ? null : [];
  return (data ?? []) as MyNote[];
});

export interface TeamMemberActivity {
  id: string;
  full_name: string;
  email: string;
  role: string;
  phone: string | null;
  city: string | null;
  district: string | null;
  last_seen_at: string | null;
  last_action_at: string | null;
  idle_days: number;
  calls_today: number;
  open_tasks: number;
}

export const getTeamActivity = cache(async (): Promise<TeamMemberActivity[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_team_activity_with_email");
  return error ? [] : ((data ?? []) as TeamMemberActivity[]);
});

export interface SalesCallStat {
  user_id: string;
  full_name: string;
  is_active: boolean;
  calls_today: number;
  calls_all_time: number;
}

export interface SalesCallReport {
  people: SalesCallStat[];
  callsToday: number;
  callsAllTime: number;
}

/** Manager/founder-only aggregate. The database RPC enforces that boundary. */
export const getSalesCallReport = cache(async (): Promise<SalesCallReport | null> => {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_sales_call_stats");
  if (error) return null;
  const rows = (data ?? []) as SalesCallStat[];
  const people = rows.map((stat) => {
    return { ...stat, calls_today: Number(stat.calls_today) || 0, calls_all_time: Number(stat.calls_all_time) || 0 };
  });
  return {
    people,
    callsToday: people.reduce<number>((total, person) => total + person.calls_today, 0),
    callsAllTime: people.reduce<number>((total, person) => total + person.calls_all_time, 0),
  };
});

/* ------------------------------------------------------------------ sales call list */

export interface CallLead {
  id: string;
  reference: string;
  name: string;
  business_name: string;
  phone: string;
  category: BusinessCategory | null;
  city: string;
  status: string;
  follow_up_on: string | null;
  callback_at: string | null;
  last_outcome: CallOutcome | null;
  last_called_at: string | null;
  call_attempts: number;
  message: string;
}

/** Today's date in India (YYYY-MM-DD). */
export function todayInIndia(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

/** Midnight in India as an ISO timestamp (for "calls made today"). */
export function indiaMidnightIso(now = new Date()): string {
  return new Date(`${todayInIndia(now)}T00:00:00+05:30`).toISOString();
}

/**
 * The sales person's call list: their open clients that are new, due today,
 * overdue or have a call-back today. Plus how many calls they made today.
 * null = the call-tracking update is not applied yet.
 */
export const getCallList = cache(async (userId: string): Promise<{ due: CallLead[]; later: number; callsToday: number } | null> => {
  const supabase = await createClient();
  const today = todayInIndia();
  const mine = `assigned_to.eq.${userId},and(assigned_to.is.null,or(referred_by.eq.${userId},created_by.eq.${userId}))`;
  const [list, later, calls] = await Promise.all([
    supabase
      .from("leads")
      .select("id, reference, name, business_name, phone, category, city, status, follow_up_on, callback_at, last_outcome, last_called_at, call_attempts, message")
      .in("status", [...OPEN_LEAD_STATUSES])
      // One filter: mine AND (due today / overdue / new without a date).
      .or(`and(or(${mine}),or(follow_up_on.lte.${today},and(follow_up_on.is.null,status.eq.new)))`)
      .order("callback_at", { ascending: true, nullsFirst: false })
      .order("follow_up_on", { ascending: true, nullsFirst: true })
      .limit(60),
    supabase
      .from("leads")
      .select("id", { count: "exact", head: true })
      .in("status", [...OPEN_LEAD_STATUSES])
      .or(mine)
      .gt("follow_up_on", today),
    // Different customers called today; falls back to counting taps on a database without the new function.
    supabase.rpc("get_my_calls_today"),
  ]);
  if (list.error) return isMissingSchema(list.error) ? null : { due: [], later: 0, callsToday: 0 };
  let callsToday = typeof calls.data === "number" ? calls.data : 0;
  if (calls.error) {
    const { count } = await supabase
      .from("lead_activities")
      .select("id", { count: "exact", head: true })
      .eq("actor_id", userId)
      .eq("kind", "call")
      .gte("created_at", indiaMidnightIso());
    callsToday = count ?? 0;
  }
  return { due: (list.data ?? []) as CallLead[], later: later.count ?? 0, callsToday };
});
