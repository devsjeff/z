import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckCircle2 } from "lucide-react";
import { requireCapability } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { isProjectDeveloper } from "@/lib/queries/projects";
import { can } from "@/lib/domain/roles";
import { formatDateTime } from "@/lib/format";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DetailRow, PageHeader } from "@/components/page-header";
import { IssueStatusBadge, PriorityBadge, ToneBadge } from "@/components/status-badges";
import { IssueManagePanel, IssueNoteForm, StartInvestigatingButton } from "../issue-controls";
import type { IssueRow, PersonRef } from "@/lib/types";

export const metadata: Metadata = { title: "Payment issue" };

type IssueDetail = IssueRow & {
  assignee: PersonRef | null;
  creator: PersonRef | null;
  updater: PersonRef | null;
  technical: PersonRef | null;
  project: { id: string; reference: string; developer_id: string | null; co_developer_id?: string | null; manager_id: string | null; client: { business_name: string } | null } | null;
  payment: { id: string; reference: string; status: string } | null;
};

export default async function IssuePage({ params }: PageProps<"/issues/[id]">) {
  const { id } = await params;
  const user = await requireCapability("issue.view");
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const supabase = await createClient();
  const { data } = await supabase
    .from("payment_issues")
    .select(
      `*, assignee:profiles!payment_issues_assigned_to_fkey(id, full_name),
       creator:profiles!payment_issues_created_by_fkey(id, full_name),
       updater:profiles!payment_issues_updated_by_fkey(id, full_name),
       technical:profiles!payment_issues_technical_resolved_by_fkey(id, full_name),
       project:projects(*, client:clients(business_name)),
       payment:payments(id, reference, status)`,
    )
    .eq("id", id)
    .maybeSingle();
  const issue = data as unknown as IssueDetail | null;
  if (!issue) notFound();

  const [{ data: notes }, { data: staff }] = await Promise.all([
    supabase
      .from("payment_issue_notes")
      .select("id, body, is_technical_resolution, created_at, author:profiles!payment_issue_notes_author_id_fkey(id, full_name)")
      .eq("issue_id", id)
      .order("created_at"),
    supabase.from("profiles").select("id, full_name, role").eq("is_active", true).in("role", ["manager", "founder", "developer"]).order("full_name"),
  ]);
  const assignees = (staff ?? []).filter((s) => s.role !== "developer" || (issue.project !== null && isProjectDeveloper(issue.project, s.id)));
  const canManage = can(user.role, "issue.manage");
  const closed = issue.status === "closed";

  return (
    <div className="grid gap-6">
      <PageHeader
        back={{ href: "/issues", label: "Payment issues" }}
        title={
          <span className="flex flex-wrap items-center gap-2">
            {issue.title}
            <IssueStatusBadge status={issue.status} />
          </span>
        }
        description={
          <span className="flex flex-wrap items-center gap-2">
            <span className="font-mono">{issue.reference}</span>
            <PriorityBadge priority={issue.priority} />
            {issue.source === "system" && <ToneBadge tone="muted">Opened automatically</ToneBadge>}
          </span>
        }
      />
      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="grid min-w-0 content-start gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Details</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="grid gap-3">
                <DetailRow label="Project">
                  {issue.project ? (
                    <Link href={`/projects/${issue.project.id}`} className="hover:underline">
                      {issue.project.client?.business_name} · {issue.project.reference}
                    </Link>
                  ) : (
                    "—"
                  )}
                </DetailRow>
                <DetailRow label="Payment">
                  {issue.payment ? (
                    canManage ? (
                      <Link href={`/payments/${issue.payment.id}`} className="font-mono hover:underline">
                        {issue.payment.reference}
                      </Link>
                    ) : (
                      <span className="font-mono">{issue.payment.reference}</span>
                    )
                  ) : (
                    "—"
                  )}
                </DetailRow>
                <DetailRow label="Description">
                  <span className="whitespace-pre-wrap">{issue.description || "—"}</span>
                </DetailRow>
                <DetailRow label="Assigned to">{issue.assignee?.full_name ?? "Unassigned"}</DetailRow>
                <DetailRow label="Opened">
                  {issue.creator?.full_name ?? "System"} · {formatDateTime(issue.created_at)}
                </DetailRow>
                <DetailRow label="Last updated">
                  {issue.updater?.full_name ?? "—"} · {formatDateTime(issue.updated_at)}
                </DetailRow>
                {issue.technical_resolved_at && (
                  <DetailRow label="Technical part">
                    <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                      <CheckCircle2 className="size-4" /> Resolved by {issue.technical?.full_name ?? "—"} · {formatDateTime(issue.technical_resolved_at)}
                    </span>
                  </DetailRow>
                )}
                {issue.resolution_summary && (
                  <DetailRow label="Resolution">
                    {issue.resolution_summary} {issue.resolved_at && <span className="text-muted-foreground">· {formatDateTime(issue.resolved_at)}</span>}
                  </DetailRow>
                )}
              </dl>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Investigation notes</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4">
              {(notes ?? []).length === 0 ? (
                <p className="text-sm text-muted-foreground">No notes yet.</p>
              ) : (
                <ul className="grid gap-3">
                  {(notes ?? []).map((n) => {
                    const author = n.author as unknown as PersonRef | null;
                    return (
                      <li key={n.id} className="grid gap-1 border-l-2 pl-3 text-sm">
                        <p className="text-xs text-muted-foreground">
                          <span className="font-medium text-foreground">{author?.full_name ?? "—"}</span> · {formatDateTime(n.created_at)}
                          {n.is_technical_resolution && (
                            <ToneBadge tone="success" className="ml-2">
                              Technical resolution
                            </ToneBadge>
                          )}
                        </p>
                        <p className="whitespace-pre-wrap">{n.body}</p>
                      </li>
                    );
                  })}
                </ul>
              )}
              {!closed && <IssueNoteForm issueId={id} canMarkTechnical />}
            </CardContent>
          </Card>
        </div>
        <Card className="content-start">
          <CardHeader>
            <CardTitle>{canManage ? "Manage issue" : "Your actions"}</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3">
            {canManage ? (
              <IssueManagePanel
                issueId={id}
                status={issue.status}
                priority={issue.priority}
                assignedTo={issue.assigned_to}
                resolutionSummary={issue.resolution_summary}
                assignees={assignees}
              />
            ) : (
              <>
                {issue.status === "open" && <StartInvestigatingButton issueId={id} />}
                <p className="text-sm text-muted-foreground">
                  Add your findings as notes. Tick “This resolves the technical part” when your side is fixed. A manager or the founder resolves and closes the issue. Developers cannot change payment records or issue refunds.
                </p>
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
