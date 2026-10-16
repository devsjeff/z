import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {

  CalendarClock,
  Download,
  ExternalLink,
  FileText,
  Globe,
  History,
  ImageIcon,
  MessageSquare,
  Pencil,
} from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { can } from "@/lib/domain/roles";
import {
  availableTransitions,
  STATUS_DESCRIPTIONS,
  STATUS_LABELS,
  STATUS_PATH,
  statusProgressIndex,
  type TransitionActor,
} from "@/lib/domain/project-status";
import { CATEGORY_LABELS } from "@/lib/domain/page-templates";
import { ASSET_KIND_LABELS } from "@/lib/domain/uploads";
import { formatMoney } from "@/lib/domain/money";
import { PAYMENT_KIND_LABELS, refundableAmount, REFUNDABLE_STATUSES } from "@/lib/domain/payments";
import { formatBytes, formatDate, formatDateTime, formatRelative, isOverdue } from "@/lib/format";
import { getActiveDevelopers, getProject, getProjectRelations } from "@/lib/queries/projects";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { DetailRow, PageHeader } from "@/components/page-header";
import { ModeBadge, PaymentStatusBadge, PriorityBadge, ProjectStatusBadge, ToneBadge } from "@/components/status-badges";
import {
  AssetUploader,
  AssignDeveloper,
  LinksForm,
  PlanForm,
  ProgressForm,
  RemoveAssetButton,
  SubmitDraftButton,
  TransitionButtons,
  UpdateComposer,
} from "./project-controls";
import { RequestPaymentDialog } from "../../payments/payment-controls";
import { NewIssueDialog } from "../../issues/issue-controls";
import type { ProjectSnapshot } from "@/lib/types";

export const metadata: Metadata = { title: "Project" };

const UPDATE_LABELS: Record<string, string> = {
  progress: "Progress",
  comment: "Comment",
  blocker: "Blocker",
  revision_request: "Revision requested",
  review_note: "Review note",
  requirement_change: "Requirement change",
  delivery: "Website link",
};

export default async function ProjectPage({ params }: PageProps<"/projects/[id]">) {
  const { id } = await params;
  const user = await requireUser();
  const project = await getProject(id);
  if (!project) notFound();
  const rel = await getProjectRelations(id);

  const actor: TransitionActor | null =
    user.role === "founder" || user.role === "manager"
      ? user.role
      : user.role === "sales" && project.sales_agent_id === user.id
        ? "sales_owner"
        : user.role === "developer" && project.developer_id === user.id
          ? "developer_assignee"
          : null;
  const isStaff = user.role === "founder" || user.role === "manager";
  const isDeveloper = actor === "developer_assignee";
  const isClosed = project.status === "completed" || project.status === "cancelled";
  const transitions = availableTransitions(
    { status: project.status, statusBeforeHold: project.status_before_hold, previewUrl: project.preview_url, liveUrl: project.live_url },
    actor,
  );
  const developers = isStaff ? await getActiveDevelopers() : [];
  const canEditLinks = (isDeveloper || isStaff) && !isClosed && !["draft", "submitted", "manager_review", "awaiting_assignment"].includes(project.status);
  const canProgress = (isDeveloper || isStaff) && ["assigned", "in_progress", "revision_requested", "internal_review"].includes(project.status);
  const canUpload = !isClosed && (isStaff || (actor === "sales_owner"));
  const canRemoveAssets = isStaff || (actor === "sales_owner" && project.status === "draft");
  const late = isOverdue(project.deadline, project.status);
  const progressIndex = statusProgressIndex(project.status);
  const updateKinds =
    actor === "sales_owner"
      ? ["comment", "requirement_change"]
      : isDeveloper
        ? ["progress", "comment", "blocker"]
        : ["comment", "review_note", "blocker", "requirement_change"];
  const original = project.original_submission as ProjectSnapshot | null;
  const issueAssignees = [
    ...developers.filter((d) => d.id === project.developer_id),
    ...(project.manager ? [project.manager] : []),
  ];

  return (
    <div className="grid gap-6">
      <PageHeader
        back={{ href: "/projects", label: "Projects" }}
        title={
          <span className="flex flex-wrap items-center gap-2">
            {project.client.business_name}
            <ProjectStatusBadge status={project.status} />
          </span>
        }
        description={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="font-mono">{project.reference}</span>
            <span>{CATEGORY_LABELS[project.client.category]}</span>
            <PriorityBadge priority={project.priority} />
            <span className={late ? "font-medium text-destructive" : undefined}>
              <CalendarClock className="mr-1 inline size-3.5" />
              Due {formatDate(project.deadline)}
              {late && " · overdue"}
            </span>
          </span>
        }
        actions={
          <>
            {project.status === "draft" && (actor === "sales_owner" || isStaff) && (
              <Button variant="outline" asChild>
                <Link href={`/projects/${id}/edit`}>
                  <Pencil />
                  Edit draft
                </Link>
              </Button>
            )}
            {project.status !== "draft" && !isClosed && can(user.role, "project.correct") && (
              <Button variant="outline" asChild>
                <Link href={`/projects/${id}/edit`}>
                  <Pencil />
                  Correct requirements
                </Link>
              </Button>
            )}
          </>
        }
      />

      {/* Stage indicator */}
      <Card>
        <CardContent className="grid gap-3 pt-6">
          <p className="text-sm text-muted-foreground">{STATUS_DESCRIPTIONS[project.status]}</p>
          <ol className="flex gap-1 overflow-x-auto pb-1" aria-label="Project stages">
            {STATUS_PATH.map((s, i) => (
              <li key={s} className="min-w-20 flex-1">
                <div
                  className={
                    "h-1.5 rounded-full " +
                    (project.status === "cancelled"
                      ? "bg-muted"
                      : i <= progressIndex
                        ? "bg-primary"
                        : "bg-muted")
                  }
                />
                <p className={"mt-1 text-[11px] " + (i === progressIndex ? "font-semibold text-foreground" : "text-muted-foreground")}>
                  {STATUS_LABELS[s]}
                </p>
              </li>
            ))}
          </ol>
          {project.status === "on_hold" && project.status_before_hold && (
            <p className="text-sm text-amber-700 dark:text-amber-300">On hold — will resume at “{STATUS_LABELS[project.status_before_hold]}”.</p>
          )}
        </CardContent>
      </Card>

      {/* Website links */}
      {(project.preview_url || project.live_url) && (
        <div className="grid gap-3 sm:grid-cols-2">
          {project.preview_url && <LinkCard label="Preview URL" url={project.preview_url} />}
          {project.live_url && <LinkCard label="Live URL" url={project.live_url} highlight />}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="grid min-w-0 content-start gap-6">
          {/* Requirements */}
          <Card>
            <CardHeader>
              <CardTitle>Client requirements</CardTitle>
              <CardDescription>
                Submitted by {project.sales?.full_name ?? "—"}
                {project.submitted_at ? ` on ${formatDate(project.submitted_at)}` : " (not submitted yet)"}
                {rel.changes.length > 0 && ` · corrected ${rel.changes.length} time${rel.changes.length > 1 ? "s" : ""}`}
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-6">
              <dl className="grid gap-3">
                <DetailRow label="Contact person">{project.client.contact_name || "—"}</DetailRow>
                <DetailRow label="Phone">
                  {project.client.phone ? <a className="hover:underline" href={`tel:${project.client.phone.replace(/[^\d+]/g, "")}`}>{project.client.phone}</a> : "—"}
                </DetailRow>
                <DetailRow label="Email">
                  {project.client.email ? <a className="hover:underline" href={`mailto:${project.client.email}`}>{project.client.email}</a> : "—"}
                </DetailRow>
                <DetailRow label="City">{project.client.city || "—"}</DetailRow>
                <DetailRow label="Existing website">
                  {project.client.reference_url ? <SafeLink url={project.client.reference_url} /> : "—"}
                </DetailRow>
                <DetailRow label="Package">{project.package_name || "—"}</DetailRow>
                {(isStaff || actor === "sales_owner") && (
                  <DetailRow label="Budget estimate">{project.budget_estimate !== null ? formatMoney(project.budget_estimate) : "—"}</DetailRow>
                )}
                <DetailRow label="Reference links">
                  {project.reference_urls.length ? (
                    <ul className="grid gap-1">
                      {project.reference_urls.map((u) => (
                        <li key={u}>
                          <SafeLink url={u} />
                        </li>
                      ))}
                    </ul>
                  ) : (
                    "—"
                  )}
                </DetailRow>
              </dl>

              <div>
                <h3 className="mb-2 text-sm font-medium">
                  Website pages <span className="text-muted-foreground">({rel.pages.length})</span>
                  <span className="ml-2 text-xs font-normal text-muted-foreground">{project.page_mode === "custom" ? "Customized" : "Recommended set"}</span>
                </h3>
                <ol className="flex flex-wrap gap-2">
                  {rel.pages.map((p, i) => (
                    <li key={p.id} className="rounded-lg border bg-muted/40 px-2.5 py-1 text-sm">
                      <span className="mr-1 text-muted-foreground">{i + 1}.</span>
                      {p.name}
                    </li>
                  ))}
                </ol>
              </div>

              <div>
                <h3 className="mb-2 text-sm font-medium">Additional requirements</h3>
                <p className="text-sm whitespace-pre-wrap text-muted-foreground">{project.requirements || "None provided."}</p>
              </div>

              {original && rel.changes.length > 0 && (
                <details className="rounded-xl border p-3">
                  <summary className="cursor-pointer text-sm font-medium">Original submission (before corrections)</summary>
                  <dl className="mt-3 grid gap-2 text-sm">
                    <DetailRow label="Business">{original.client.business_name}</DetailRow>
                    <DetailRow label="Contact">{original.client.contact_name} · {original.client.phone}</DetailRow>
                    <DetailRow label="Deadline">{formatDate(original.deadline)}</DetailRow>
                    <DetailRow label="Pages">{original.pages.join(" · ")}</DetailRow>
                    <DetailRow label="Requirements">
                      <span className="whitespace-pre-wrap">{original.requirements || "—"}</span>
                    </DetailRow>
                  </dl>
                </details>
              )}
            </CardContent>
          </Card>

          {/* Files */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <ImageIcon className="size-4" /> Logo & reference files
              </CardTitle>
              <CardDescription>Private files. Links expire after a minute and only work for people on this project.</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4">
              {rel.assets.length === 0 ? (
                <p className="text-sm text-muted-foreground">No files uploaded.</p>
              ) : (
                <ul className="divide-y rounded-xl border">
                  {rel.assets.map((a) => (
                    <li key={a.id} className="flex items-center gap-3 p-3">
                      <FileText className="size-4 shrink-0 text-muted-foreground" />
                      <div className="min-w-0 flex-1">
                        <a href={`/api/assets/${a.id}`} target="_blank" rel="noopener noreferrer" className="block truncate text-sm font-medium hover:underline">
                          {a.original_name}
                        </a>
                        <p className="text-xs text-muted-foreground">
                          {ASSET_KIND_LABELS[a.kind]} · {formatBytes(a.size_bytes)} · {formatDate(a.created_at)}
                        </p>
                      </div>
                      <Button variant="ghost" size="icon-sm" asChild aria-label={`Download ${a.original_name}`}>
                        <a href={`/api/assets/${a.id}?download=1`}>
                          <Download />
                        </a>
                      </Button>
                      {canRemoveAssets && <RemoveAssetButton assetId={a.id} name={a.original_name} />}
                    </li>
                  ))}
                </ul>
              )}
              {canUpload && <AssetUploader projectId={id} />}
            </CardContent>
          </Card>

          {/* Activity */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <MessageSquare className="size-4" /> Updates & comments
              </CardTitle>
              {user.role === "sales" && <CardDescription>Internal delivery-team notes are not shown here.</CardDescription>}
            </CardHeader>
            <CardContent className="grid gap-5">
              {actor && !isClosed && <UpdateComposer projectId={id} kinds={updateKinds} canChooseVisibility={isStaff || isDeveloper} />}
              {rel.updates.length === 0 ? (
                <p className="text-sm text-muted-foreground">No updates yet.</p>
              ) : (
                <ul className="grid gap-4">
                  {rel.updates.map((u) => (
                    <li key={u.id} className="grid gap-1 border-l-2 pl-4" style={{ borderColor: u.kind === "blocker" || u.kind === "revision_request" ? "var(--destructive)" : undefined }}>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                        <span className="font-medium text-foreground">{u.author?.full_name ?? "System"}</span>
                        <ToneBadge tone={u.kind === "blocker" || u.kind === "revision_request" ? "danger" : u.kind === "delivery" ? "success" : u.kind === "requirement_change" ? "warning" : "neutral"}>
                          {UPDATE_LABELS[u.kind]}
                        </ToneBadge>
                        {u.visibility === "internal" && <ToneBadge tone="muted">Internal</ToneBadge>}
                        <time dateTime={u.created_at} title={formatDateTime(u.created_at)}>
                          {formatRelative(u.created_at)}
                        </time>
                      </div>
                      <p className="text-sm whitespace-pre-wrap break-words">{u.body}</p>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          {rel.changes.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <History className="size-4" /> Requirement change history
                </CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="grid gap-4">
                  {rel.changes.map((c) => (
                    <li key={c.id} className="grid gap-1 text-sm">
                      <p>
                        <span className="font-medium">{c.changed_by_profile?.full_name ?? "Someone"}</span>
                        <span className="text-muted-foreground"> · {formatDateTime(c.created_at)}</span>
                      </p>
                      <p className="text-muted-foreground">Reason: {c.reason}</p>
                      <ChangeDiff before={c.before} after={c.after} />
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}
        </div>

        {/* Sidebar */}
        <div className="grid content-start gap-6">
          {(transitions.length > 0 || (project.status === "draft" && actor && actor !== "developer_assignee")) && (
            <Card>
              <CardHeader>
                <CardTitle>Next steps</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-2">
                {project.status === "draft" && actor && actor !== "developer_assignee" && <SubmitDraftButton projectId={id} />}
                <TransitionButtons projectId={id} transitions={transitions} />
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle>People</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-3">
              <dl className="grid gap-2 text-sm">
                <div className="flex justify-between gap-2">
                  <dt className="text-muted-foreground">Sales agent</dt>
                  <dd>{project.sales?.full_name ?? "—"}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-muted-foreground">Developer</dt>
                  <dd>{project.developer?.full_name ?? <span className="text-muted-foreground">Not assigned</span>}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-muted-foreground">Manager</dt>
                  <dd>{project.manager?.full_name ?? "—"}</dd>
                </div>
              </dl>
              {isStaff && !isClosed && project.status !== "draft" && project.status !== "on_hold" && (
                <AssignDeveloper projectId={id} developers={developers} currentId={project.developer_id} />
              )}
              {isStaff && !isClosed && <PlanForm projectId={id} priority={project.priority} deadline={project.deadline} />}
            </CardContent>
          </Card>

          {(canProgress || project.progress_percent > 0) && (
            <Card>
              <CardHeader>
                <CardTitle>Development progress</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-4">
                {canProgress ? (
                  <ProgressForm projectId={id} percent={project.progress_percent} />
                ) : (
                  <div className="grid gap-2">
                    <Progress value={project.progress_percent} aria-label="Progress" />
                    <p className="text-sm text-muted-foreground">{project.progress_percent}% complete</p>
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {canEditLinks && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Globe className="size-4" /> Website links
                </CardTitle>
                <CardDescription>HTTPS links only. The sales agent and manager are notified.</CardDescription>
              </CardHeader>
              <CardContent>
                <LinksForm projectId={id} previewUrl={project.preview_url} liveUrl={project.live_url} />
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle>Payments</CardTitle>
              <CardDescription>
                {user.role === "sales" || user.role === "developer" ? "Summary only. Managers and the founder handle payments." : "Payment requests for this project."}
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3">
              {rel.payments.length === 0 ? (
                <p className="text-sm text-muted-foreground">No payment requests yet.</p>
              ) : (
                <ul className="grid gap-3">
                  {rel.payments.map((p) => (
                    <li key={p.id} className="grid gap-1 rounded-lg border p-3 text-sm">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium">{PAYMENT_KIND_LABELS[p.kind]}</span>
                        <span className="tabular-nums">{formatMoney(p.amount, p.currency)}</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <PaymentStatusBadge status={p.status} />
                        <ModeBadge mode={p.mode} />
                      </div>
                      {isStaff && (
                        <Link href={`/payments/${p.id}`} className="text-xs text-primary hover:underline">
                          {p.reference} — details
                        </Link>
                      )}
                      {isStaff && REFUNDABLE_STATUSES.includes(p.status) && (
                        <p className="text-xs text-muted-foreground">Refundable: {formatMoney(refundableAmount(p), p.currency)}</p>
                      )}
                    </li>
                  ))}
                </ul>
              )}
              <div className="flex flex-wrap gap-2">
                {can(user.role, "payment.request") && !["draft", "cancelled"].includes(project.status) && <RequestPaymentDialog projectId={id} />}
                {(isStaff || isDeveloper) && rel.payments.length > 0 && (
                  <NewIssueDialog projectId={id} payments={rel.payments.map((p) => ({ id: p.id, reference: p.reference }))} assignees={issueAssignees} />
                )}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Status timeline</CardTitle>
            </CardHeader>
            <CardContent>
              <ol className="relative grid gap-4 border-l pl-4">
                {rel.history.map((h) => (
                  <li key={h.id} className="relative text-sm">
                    <span className="absolute top-1.5 -left-[21px] size-2.5 rounded-full border-2 border-background bg-primary" />
                    <p className="font-medium">{STATUS_LABELS[h.to_status]}</p>
                    <p className="text-xs text-muted-foreground">
                      {h.changed_by_profile?.full_name ?? "System"} · {formatDateTime(h.created_at)}
                    </p>
                    {h.note && <p className="mt-1 text-xs whitespace-pre-wrap">{h.note}</p>}
                  </li>
                ))}
              </ol>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

function SafeLink({ url }: { url: string }) {
  // Only https URLs are ever stored (database CHECK); render as a plain link.
  return (
    <a href={url} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex max-w-full items-center gap-1 text-primary hover:underline">
      <span className="truncate">{url}</span>
      <ExternalLink className="size-3 shrink-0" />
    </a>
  );
}

function LinkCard({ label, url, highlight }: { label: string; url: string; highlight?: boolean }) {
  return (
    <div className={"rounded-xl border p-4 " + (highlight ? "border-emerald-200 bg-emerald-50 dark:border-emerald-900 dark:bg-emerald-950/40" : "bg-card")}>
      <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{label}</p>
      <SafeLink url={url} />
    </div>
  );
}

function ChangeDiff({ before, after }: { before: Record<string, unknown>; after: Record<string, unknown> }) {
  const rows: { field: string; from: string; to: string }[] = [];
  const flatten = (o: Record<string, unknown>, prefix = ""): Record<string, string> =>
    Object.entries(o ?? {}).reduce<Record<string, string>>((acc, [k, v]) => {
      const key = prefix ? `${prefix}.${k}` : k;
      if (v && typeof v === "object" && !Array.isArray(v)) Object.assign(acc, flatten(v as Record<string, unknown>, key));
      else acc[key] = Array.isArray(v) ? v.join(", ") : v === null || v === undefined || v === "" ? "—" : String(v);
      return acc;
    }, {});
  const a = flatten(before);
  const b = flatten(after);
  for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if (a[key] !== b[key]) rows.push({ field: key.replace("client.", "").replaceAll("_", " "), from: a[key] ?? "—", to: b[key] ?? "—" });
  }
  if (rows.length === 0) return null;
  return (
    <ul className="grid gap-1 rounded-lg bg-muted/40 p-2 text-xs">
      {rows.map((r) => (
        <li key={r.field}>
          <span className="font-medium capitalize">{r.field}:</span> <span className="text-muted-foreground line-through">{r.from}</span>{" "}
          → {r.to}
        </li>
      ))}
    </ul>
  );
}
