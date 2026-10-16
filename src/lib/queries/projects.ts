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
import type { IntakeFormValues } from "@/app/(app)/projects/intake-wizard";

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

export async function getProjectRelations(id: string) {
  const supabase = await createClient();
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
      .select("id, from_status, to_status, note, created_at, changed_by_profile:profiles!project_status_history_changed_by_fkey(id, full_name)")
      .eq("project_id", id)
      .order("created_at", { ascending: true }),
    supabase
      .from("project_requirement_changes")
      .select("id, reason, before, after, created_at, changed_by_profile:profiles!project_requirement_changes_changed_by_fkey(id, full_name)")
      .eq("project_id", id)
      .order("created_at", { ascending: false }),
    supabase.from("payments").select("*").eq("project_id", id).order("created_at"),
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

export async function getActiveSalesAgents(): Promise<PersonRef[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("profiles").select("id, full_name").eq("role", "sales").eq("is_active", true).order("full_name");
  return data ?? [];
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
