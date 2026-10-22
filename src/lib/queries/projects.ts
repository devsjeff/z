import "server-only";
import { createClient } from "@/lib/supabase/server";
import { subunitsToMajorString } from "@/lib/domain/money";
import type {
  ClientRow,
  PaymentRow,
  PersonRef,
  ProjectAssetRow,
  ProjectPageRow,
  ProjectRow,
  ProjectUpdateRow,
  RequirementChangeRow,
  StatusHistoryRow,
} from "@/lib/types";
import type { IntakeFormValues } from "@/lib/validation/intake-form";
import type { Role } from "@/lib/domain/roles";

export interface ProjectDetail extends ProjectRow {
  client: ClientRow;
  sales: PersonRef | null;
  developer: PersonRef | null;
  manager: PersonRef | null;
}

const PROJECT_SELECT = `*,
  client:clients(*),
  sales:profiles!projects_sales_agent_id_fkey(id, full_name),
  developer:profiles!projects_developer_id_fkey(id, full_name),
  manager:profiles!projects_manager_id_fkey(id, full_name)`;

/** Loads a project the current user can see (RLS); null when missing or not permitted. */
export async function getProject(id: string): Promise<ProjectDetail | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const supabase = await createClient();
  const { data } = await supabase.from("projects").select(PROJECT_SELECT).eq("id", id).maybeSingle();
  return (data as unknown as ProjectDetail) ?? null;
}

/** Accepted quote total is the committed price; draft estimates are not used for payment requests. */
export async function getProjectAgreedTotal(
  projectId: string,
  fallback: number | null,
  leadId: string | null = null,
): Promise<number | null> {
  const supabase = await createClient();
  let quote = await supabase
    .from("quotes")
    .select("id, accepted_version")
    .eq("project_id", projectId)
    .eq("status", "accepted")
    .not("accepted_version", "is", null)
    .order("accepted_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!quote.data && leadId) {
    quote = await supabase
      .from("quotes")
      .select("id, accepted_version")
      .eq("lead_id", leadId)
      .eq("status", "accepted")
      .not("accepted_version", "is", null)
      .order("accepted_at", { ascending: false })
      .limit(1)
      .maybeSingle();
  }
  if (quote.data) {
    const { data } = await supabase
      .from("quote_versions")
      .select("total")
      .eq("quote_id", quote.data.id)
      .eq("version", quote.data.accepted_version!)
      .maybeSingle();
    if (data) return Number(data.total);
  }
  return fallback;
}

export async function getProjectRelations(id: string, role?: Role) {
  const supabase = await createClient();
  const paymentQuery =
    role === "sales" || role === "developer"
      ? supabase.rpc("get_project_payment_summaries", { p_project_id: id })
      : supabase.from("payments").select("*").eq("project_id", id).order("created_at");
  const [pages, assets, updates, history, changes, payments] = await Promise.all([
    supabase.from("project_pages").select("id, name, slug, sort_order, is_default").eq("project_id", id).order("sort_order"),
    supabase
      .from("project_assets")
      .select("id, kind, original_name, mime_type, size_bytes, created_at, uploaded_by")
      .eq("project_id", id)
      .order("created_at"),
    supabase
      .from("project_updates")
      .select("id, kind, visibility, body, created_at, author:profiles!project_updates_author_id_fkey(id, full_name)")
      .eq("project_id", id)
      .order("created_at", { ascending: false })
      .limit(200),
    supabase
      .from("project_status_history")
      .select(
        "id, from_status, to_status, note, created_at, changed_by_profile:profiles!project_status_history_changed_by_fkey(id, full_name)",
      )
      .eq("project_id", id)
      .order("created_at", { ascending: true }),
    supabase
      .from("project_requirement_changes")
      .select(
        "id, reason, before, after, created_at, changed_by_profile:profiles!project_requirement_changes_changed_by_fkey(id, full_name)",
      )
      .eq("project_id", id)
      .order("created_at", { ascending: false }),
    paymentQuery,
  ]);
  return {
    pages: (pages.data ?? []) as ProjectPageRow[],
    assets: (assets.data ?? []) as ProjectAssetRow[],
    updates: (updates.data ?? []) as unknown as ProjectUpdateRow[],
    history: (history.data ?? []) as unknown as StatusHistoryRow[],
    changes: (changes.data ?? []) as unknown as RequirementChangeRow[],
    payments: (payments.data ?? []) as PaymentRow[],
  };
}

/** Placeholder id so `.in("id", ids)` never receives an empty list. */
export const NO_PROJECT = "00000000-0000-0000-0000-000000000000";

/**
 * Ids of projects a developer is on, as lead or second developer. Falls back
 * to lead-only before the 20261019 migration (co_developer_id) is applied.
 */
export async function developerProjectIds(developerId: string): Promise<string[]> {
  if (!/^[0-9a-f-]{36}$/i.test(developerId)) return [NO_PROJECT];
  const supabase = await createClient();
  const both = await supabase
    .from("projects")
    .select("id")
    .or(`developer_id.eq.${developerId},co_developer_id.eq.${developerId}`);
  const rows = both.error ? (await supabase.from("projects").select("id").eq("developer_id", developerId)).data : both.data;
  return (rows ?? []).map((r) => r.id as string).concat(NO_PROJECT);
}

/** Is this user on the project (lead or second developer)? */
export function isProjectDeveloper(
  project: { developer_id: string | null; co_developer_id?: string | null },
  userId: string,
): boolean {
  return project.developer_id === userId || project.co_developer_id === userId;
}

/** Why delivery is payment-locked, or null when cleared (null too before the 20261020 migration). */
export async function getPaymentBlock(projectId: string): Promise<string | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("project_payment_clearance", { p_project_id: projectId });
  return error ? null : ((data as string | null) ?? null);
}

/** The user's own referral code (sales, managers, founder), or null. select("*") works before the column exists. */
export async function getMyReferralCode(userId: string): Promise<string | null> {
  const supabase = await createClient();
  const { data } = await supabase.from("profiles").select("*").eq("id", userId).maybeSingle();
  const code = (data as { referral_code?: string | null } | null)?.referral_code ?? null;
  return code && /^[A-Z0-9]{8}$/.test(code) ? code : null;
}

export async function getPersonName(id: string): Promise<string | null> {
  const supabase = await createClient();
  const { data } = await supabase.from("profiles").select("full_name").eq("id", id).maybeSingle();
  return data?.full_name ?? null;
}

export async function getActiveSalesAgents(): Promise<PersonRef[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("profiles")
    .select("id, full_name")
    .eq("role", "sales")
    .eq("is_active", true)
    .order("full_name");
  return data ?? [];
}

export interface DeveloperLoad {
  id: string;
  full_name: string;
  /** null when the workload function is not available yet (migration pending). */
  active: number | null;
  overdue: number;
  capacity: number | null;
  available: boolean;
  refs: string[];
}

/** Active developers with their unfinished-project count and capacity (managers/founder). */
export async function getDeveloperWorkload(): Promise<DeveloperLoad[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_developer_workload");
  if (!error && Array.isArray(data)) {
    return (
      data as {
        developer_id: string;
        full_name: string;
        active_projects: number;
        overdue_projects: number;
        capacity: number;
        available: boolean;
        project_refs: string[];
      }[]
    ).map((d) => ({
      id: d.developer_id,
      full_name: d.full_name,
      active: d.active_projects,
      overdue: d.overdue_projects,
      capacity: d.capacity,
      available: d.available,
      refs: d.project_refs ?? [],
    }));
  }
  return (await getActiveDevelopers()).map((d) => ({
    ...d,
    active: null,
    overdue: 0,
    capacity: null,
    available: true,
    refs: [],
  }));
}

export async function getActiveDevelopers(): Promise<PersonRef[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("profiles")
    .select("id, full_name")
    .eq("role", "developer")
    .eq("is_active", true)
    .order("full_name");
  return data ?? [];
}

export function toFormValues(project: ProjectDetail, pages: ProjectPageRow[]): IntakeFormValues {
  return {
    contactName: project.client.contact_name,
    phone: project.client.phone,
    email: project.client.email,
    businessName: project.client.business_name,
    category: project.client.category,
    city: project.client.city,
    state: project.client.state ?? "",
    pincode: project.client.pincode ?? "",
    address: project.client.address ?? "",
    referenceUrl: project.client.reference_url ?? "",
    pageMode: project.page_mode,
    pages: pages.map((p) => ({ name: p.name, isDefault: p.is_default })),
    deadline: project.deadline ?? "",
    priority: project.priority,
    packageName: project.package_name,
    budgetText: project.budget_estimate !== null ? subunitsToMajorString(project.budget_estimate) : "",
    quoteText: project.quote_amount !== null ? subunitsToMajorString(project.quote_amount) : "",
    referenceUrlsText: project.reference_urls.join("\n"),
    requirements: project.requirements,
    confirmed: project.confirmed,
    designMode: project.design_mode ?? "",
    templateId: project.template_id ?? "",
  };
}

/**
 * Validates an optional "return to this project" id from the URL: only projects
 * the user may currently edit (own drafts, or a manager correcting an active project).
 */
export async function returnableProject(projectParam: string | undefined, user: { id: string; role: string }) {
  if (!projectParam) return null;
  const project = await getProject(projectParam);
  if (!project) return null;
  const staff = user.role === "manager" || user.role === "founder";
  const editable =
    (project.status === "draft" && (project.sales_agent_id === user.id || staff)) ||
    (project.status !== "draft" && !["completed", "cancelled"].includes(project.status) && staff);
  return editable ? project : null;
}
