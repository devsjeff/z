import type { Metadata } from "next";
import { getAppOrigin } from "@/lib/app-url";
import { defaultClientPassword } from "@/lib/domain/contact";
import { moneyJourney, zepPayPage } from "@/lib/domain/payments";
import { MoneyJourney } from "@/components/payments/money-journey";
import { PaymentShareActions } from "@/components/payments/payment-share-actions";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarClock, Download, ExternalLink, FileText, Globe, History, ImageIcon, MessageSquare, Pencil } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { can } from "@/lib/domain/roles";
import {
  availableTransitions,
  projectNextStep,
  STATUS_DESCRIPTIONS,
  STATUS_LABELS,
  STATUS_PATH,
  statusProgressIndex,
  type TransitionActor,
} from "@/lib/domain/project-status";
import { CATEGORY_LABELS } from "@/lib/domain/page-templates";
import { ASSET_KIND_LABELS } from "@/lib/domain/uploads";
import { formatMoney } from "@/lib/domain/money";
import { bookingAmount, bookingRuleDescription, bookingRuleOf, PAYMENT_KIND_LABELS, refundableAmount, REFUNDABLE_STATUSES } from "@/lib/domain/payments";
import { formatBytes, formatDate, formatDateTime, formatRelative, isOverdue } from "@/lib/format";
import {
  getDeveloperWorkload,
  getPaymentBlock,
  getPersonName,
  getProject,
  getProjectAgreedTotal,
  getProjectRelations,
  isProjectDeveloper,
} from "@/lib/queries/projects";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { DetailRow, PageHeader } from "@/components/page-header";
import { ModeBadge, PaymentStatusBadge, PriorityBadge, ProjectStatusBadge, ToneBadge } from "@/components/status-badges";
import {
  AssetUploader,
  AssignTeam,
  LinksForm,
  PlanForm,
  ProgressForm,
  RemoveAssetButton,
  RemoveCoDeveloper,
  SubmitDraftButton,
  TransitionButtons,
  UpdateComposer,
} from "./project-controls";
import { LegacyRequestPaymentDialog, RequestPaymentDialog, RequestSalesBookingButton } from "../../payments/payment-controls";
import { NewIssueDialog } from "../../issues/issue-controls";
import type { ProjectSnapshot } from "@/lib/types";
import { mapsDirectionsLink, telLink, whatsappLink } from "@/lib/domain/contact";
import { DesignCard } from "./design-card";
import { QuotesCard } from "../../quotes/quotes-card";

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
  const appOrigin = await getAppOrigin().catch(() => "");
  const project = await getProject(id);
  if (!project) notFound();
  // Mirror RLS for the founder's read-only "view as" mode.
  if (user.role === "sales" && project.sales_agent_id !== user.id) notFound();
  if (user.role === "developer" && !isProjectDeveloper(project, user.id)) notFound();
  const rel = await getProjectRelations(id, user.role);

  const actor: TransitionActor | null =
    user.role === "founder" || user.role === "manager"
      ? user.role
      : user.role === "sales" && project.sales_agent_id === user.id
        ? "sales_owner"
        : user.role === "developer" && isProjectDeveloper(project, user.id)
          ? "developer_assignee"
          : null;
  const isStaff = user.role === "founder" || user.role === "manager";
  const isDeveloper = actor === "developer_assignee";
  const isClosed = project.status === "completed" || project.status === "cancelled";
  const paymentBlock = ["ready_for_delivery", "delivered"].includes(project.status) ? await getPaymentBlock(id) : null;
  const transitions = availableTransitions(
    {
      status: project.status,
      statusBeforeHold: project.status_before_hold,
      previewUrl: project.preview_url,
      repoUrl: project.repo_url,
      liveUrl: project.live_url,
      paymentBlock,
      paymentPlanVersion: project.payment_plan_version,
    },
    actor,
  );
  const developers = isStaff ? await getDeveloperWorkload() : [];
  const coDeveloperId = project.co_developer_id ?? null;
  const coDeveloperName = coDeveloperId
    ? (developers.find((d) => d.id === coDeveloperId)?.full_name ?? (await getPersonName(coDeveloperId)))
    : null;
  const canEditLinks =
    (isDeveloper || isStaff) &&
    !isClosed &&
    !["draft", "submitted", "manager_review", "awaiting_assignment"].includes(project.status);
  const canProgress =
    (isDeveloper || isStaff) && ["assigned", "in_progress", "revision_requested", "internal_review"].includes(project.status);
  const canUpload = !isClosed && (isStaff || actor === "sales_owner");
  const canRemoveAssets = isStaff || (actor === "sales_owner" && project.status === "draft");
  const late = isOverdue(project.deadline, project.status);
  const progressIndex = statusProgressIndex(project.status);
  const nextStep = projectNextStep(project.status, user.role);
  const updateKinds =
    actor === "sales_owner"
      ? ["comment", "requirement_change"]
      : isDeveloper
        ? ["progress", "comment", "blocker"]
        : ["comment", "review_note", "blocker", "requirement_change"];
  const original = project.original_submission as ProjectSnapshot | null;
  const directions = mapsDirectionsLink(project.client);
  const netReceived = rel.payments.reduce((sum, p) => sum + Math.max(0, (p.amount_paid ?? 0) - (p.amount_refunded ?? 0)), 0);
  const isFixedPackage = project.payment_plan_version === 1 && (project.design_mode === "template" || project.design_mode === "custom");
  const agreedTotal = isStaff || actor === "sales_owner"
    ? isFixedPackage
      ? project.quote_amount
      : await getProjectAgreedTotal(id, project.quote_amount, project.lead_id ?? null)
    : null;
  const projectBookingRule = bookingRuleOf(project as { booking_rule?: number | null });
  const requiredBookingAmount = agreedTotal === null ? null : bookingAmount(agreedTotal, projectBookingRule);
  const scheduledFinalBalance = agreedTotal === null || requiredBookingAmount === null
    ? null
    : Math.max(0, agreedTotal - requiredBookingAmount);
  const openPayment = (kind: "advance" | "final") =>
    rel.payments.some((p) => p.kind === kind && !["rejected", "cancelled", "expired"].includes(p.status));
  const canRequestBooking =
    isStaff &&
    project.payment_plan_version === 1 &&
    agreedTotal !== null &&
    ["draft", "submitted", "manager_review", "awaiting_assignment"].includes(project.status) &&
    !openPayment("advance");
  const canSalesRequestBooking =
    actor === "sales_owner" && project.payment_plan_version === 1 && agreedTotal !== null &&
    ["draft", "submitted", "manager_review", "awaiting_assignment"].includes(project.status) && !openPayment("advance");
  const finalBalance = agreedTotal === null ? 0 : Math.max(0, agreedTotal - netReceived);
  const canRequestFinal =
    isStaff &&
    project.payment_plan_version === 1 &&
    project.status === "ready_for_delivery" &&
    finalBalance > 0 &&
    !openPayment("final");
  const issueAssignees = [
    ...developers.filter((d) => d.id === project.developer_id || d.id === coDeveloperId),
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
            <span className={late ? "text-destructive font-medium" : undefined}>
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
          <p className="text-muted-foreground text-sm">{STATUS_DESCRIPTIONS[project.status]}</p>
          <div className="border-primary/20 bg-primary/5 rounded-xl border p-4">
            <p className="text-sm font-semibold">Next: {nextStep.title}</p>
            <p className="text-muted-foreground mt-1 text-sm">{nextStep.body}</p>
          </div>
          <ol className="flex gap-1 overflow-x-auto pb-1" aria-label="Project stages">
            {STATUS_PATH.map((s, i) => (
              <li key={s} className="min-w-20 flex-1">
                <div
                  className={
                    "h-1.5 rounded-full " +
                    (project.status === "cancelled" ? "bg-muted" : i <= progressIndex ? "bg-primary" : "bg-muted")
                  }
                />
                <p
                  className={
                    "mt-1 text-[11px] " + (i === progressIndex ? "text-foreground font-semibold" : "text-muted-foreground")
                  }
                >
                  {STATUS_LABELS[s]}
                </p>
              </li>
            ))}
          </ol>
          {project.status === "on_hold" && project.status_before_hold && (
            <p className="text-sm text-amber-700 dark:text-amber-300">
              On hold — will resume at “{STATUS_LABELS[project.status_before_hold]}”.
            </p>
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
                  {project.client.phone ? (
                    <ContactLinks phone={project.client.phone} businessName={project.client.business_name} />
                  ) : (
                    "—"
                  )}
                </DetailRow>
                <DetailRow label="Email">
                  {project.client.email ? (
                    <a className="hover:underline" href={`mailto:${project.client.email}`}>
                      {project.client.email}
                    </a>
                  ) : (
                    "—"
                  )}
                </DetailRow>
                <DetailRow label="Location">
                  {[project.client.address, project.client.city, project.client.state, project.client.pincode]
                    .filter(Boolean)
                    .join(", ") || "—"}
                  {directions && (
                    <a
                      href={directions}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-primary ml-2 inline-flex items-center gap-1 hover:underline"
                    >
                      Directions <ExternalLink className="size-3" />
                    </a>
                  )}
                </DetailRow>
                <DetailRow label="Existing website">
                  {project.client.reference_url ? <SafeLink url={project.client.reference_url} /> : "—"}
                </DetailRow>
                <DetailRow label="Package">{project.package_name || "—"}</DetailRow>
                {(isStaff || actor === "sales_owner") && (
                  <DetailRow label="Budget estimate">
                    {project.budget_estimate !== null ? formatMoney(project.budget_estimate) : "—"}
                  </DetailRow>
                )}
                {isStaff && (
                  <DetailRow label="Agreed project total">
                    {agreedTotal !== null ? formatMoney(agreedTotal) : "Not entered"}
                  </DetailRow>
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
                  <span className="text-muted-foreground ml-2 text-xs font-normal">
                    {project.page_mode === "custom" ? "Customized" : "Recommended set"}
                  </span>
                </h3>
                <ol className="flex flex-wrap gap-2">
                  {rel.pages.map((p, i) => (
                    <li key={p.id} className="bg-muted/40 rounded-lg border px-2.5 py-1 text-sm">
                      <span className="text-muted-foreground mr-1">{i + 1}.</span>
                      {p.name}
                    </li>
                  ))}
                </ol>
              </div>

              <div>
                <h3 className="mb-2 text-sm font-medium">Additional requirements</h3>
                <p className="text-muted-foreground text-sm whitespace-pre-wrap">{project.requirements || "None provided."}</p>
              </div>

              {original && rel.changes.length > 0 && (
                <details className="rounded-xl border p-3">
                  <summary className="cursor-pointer text-sm font-medium">Original submission (before corrections)</summary>
                  <dl className="mt-3 grid gap-2 text-sm">
                    <DetailRow label="Business">{original.client.business_name}</DetailRow>
                    <DetailRow label="Contact">
                      {original.client.contact_name} · {original.client.phone}
                    </DetailRow>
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

          <DesignCard
            project={project}
            canChange={
              (can(user.role, "project.correct") && !isClosed) || (project.status === "draft" && actor === "sales_owner")
            }
            isDeveloperView={isDeveloper || isStaff}
          />

          {/* Files */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <ImageIcon className="size-4" /> Logo & reference files
              </CardTitle>
              <CardDescription>
                Private files. Links expire after a minute and only work for people on this project.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4">
              {rel.assets.length === 0 ? (
                <p className="text-muted-foreground text-sm">No files uploaded.</p>
              ) : (
                <ul className="divide-y rounded-xl border">
                  {rel.assets.map((a) => (
                    <li key={a.id} className="flex items-center gap-3 p-3">
                      <FileText className="text-muted-foreground size-4 shrink-0" />
                      <div className="min-w-0 flex-1">
                        <a
                          href={`/api/assets/${a.id}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="block truncate text-sm font-medium hover:underline"
                        >
                          {a.original_name}
                        </a>
                        <p className="text-muted-foreground text-xs">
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
              {actor && !isClosed && (
                <UpdateComposer projectId={id} kinds={updateKinds} canChooseVisibility={isStaff || isDeveloper} />
              )}
              {rel.updates.length === 0 ? (
                <p className="text-muted-foreground text-sm">No updates yet.</p>
              ) : (
                <ul className="grid gap-4">
                  {rel.updates.map((u) => (
                    <li
                      key={u.id}
                      className="grid gap-1 border-l-2 pl-4"
                      style={{
                        borderColor: u.kind === "blocker" || u.kind === "revision_request" ? "var(--destructive)" : undefined,
                      }}
                    >
                      <div className="text-muted-foreground flex flex-wrap items-center gap-2 text-xs">
                        <span className="text-foreground font-medium">{u.author?.full_name ?? "System"}</span>
                        <ToneBadge
                          tone={
                            u.kind === "blocker" || u.kind === "revision_request"
                              ? "danger"
                              : u.kind === "delivery"
                                ? "success"
                                : u.kind === "requirement_change"
                                  ? "warning"
                                  : "neutral"
                          }
                        >
                          {UPDATE_LABELS[u.kind]}
                        </ToneBadge>
                        {u.visibility === "internal" && <ToneBadge tone="muted">Internal</ToneBadge>}
                        <time dateTime={u.created_at} title={formatDateTime(u.created_at)}>
                          {formatRelative(u.created_at)}
                        </time>
                      </div>
                      <p className="text-sm break-words whitespace-pre-wrap">{u.body}</p>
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
                  <dt className="text-muted-foreground">{coDeveloperId ? "Lead developer" : "Developer"}</dt>
                  <dd>{project.developer?.full_name ?? <span className="text-muted-foreground">Not assigned</span>}</dd>
                </div>
                {coDeveloperId && (
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-muted-foreground">Second developer</dt>
                    <dd className="flex items-center gap-1">
                      {coDeveloperName ?? "—"}
                      {isStaff && !isClosed && <RemoveCoDeveloper projectId={id} name={coDeveloperName ?? "second developer"} />}
                    </dd>
                  </div>
                )}
                <div className="flex justify-between gap-2">
                  <dt className="text-muted-foreground">Manager</dt>
                  <dd>{project.manager?.full_name ?? "—"}</dd>
                </div>
              </dl>
              {isStaff && !isClosed && project.status !== "draft" && project.status !== "on_hold" && (
                <AssignTeam projectId={id} developers={developers} leadId={project.developer_id} coId={coDeveloperId} />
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
                    <p className="text-muted-foreground text-sm">{project.progress_percent}% complete</p>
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
                <CardDescription>
                  Add a secure preview link for review. The live website link is manager/founder-only and stays locked until the
                  full balance is verified.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <LinksForm
                  projectId={id}
                  repoUrl={project.repo_url}
                  previewUrl={project.preview_url}
                  liveUrl={project.live_url}
                  canPublish={isStaff}
                />
              </CardContent>
            </Card>
          )}

          {can(user.role, "quotes.manage") && (
            <QuotesCard projectId={id} leadId={project.lead_id ?? null} canCreate={!isClosed} />
          )}

          <Card>
            <CardHeader>
              <CardTitle>Payments</CardTitle>
              <CardDescription>
                {user.role === "sales"
                  ? "The package price is fixed. Share the secure booking link; management receives the project after the payment provider confirms it."
                  : user.role === "developer"
                    ? "The confirmed booking payment unlocks project work. The final balance is due before handover."
                  : "Booking payment starts work. The final balance is requested after the approved preview."}
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3">
              {isStaff && project.payment_plan_version === 1 && (
                <p role="status" className="bg-muted/30 rounded-lg border p-3 text-sm">
                  {agreedTotal === null
                    ? "Add the agreed project total before requesting a booking payment."
                    : netReceived < (requiredBookingAmount ?? 0)
                      ? `Build and developer assignment stay locked until the provider confirms the ${formatMoney(requiredBookingAmount)} booking payment. Confirmed so far: ${formatMoney(netReceived)}.`
                      : "Booking payment confirmed. The project can be assigned and work can begin."}
                </p>
              )}
              {(isStaff || actor === "sales_owner") && project.payment_plan_version === 1 && agreedTotal !== null && requiredBookingAmount !== null && scheduledFinalBalance !== null && (
                <div role="status" className="grid gap-1 rounded-lg border border-primary/25 bg-primary/5 p-3 text-sm">
                  <p><strong>Agreed project total:</strong> {formatMoney(agreedTotal)}</p>
                  <p><strong>Booking payment ({bookingRuleDescription(projectBookingRule)}):</strong> {formatMoney(requiredBookingAmount)}</p>
                  <p><strong>Final balance after booking (exact remainder):</strong> {formatMoney(scheduledFinalBalance)}</p>
                </div>
              )}
              {paymentBlock && (
                <p role="status" className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm">
                  <strong>Handover locked:</strong> {paymentBlock}. The live website can be handed over after the official payment
                  link confirms the full balance.
                </p>
              )}
              {(isStaff || actor === "sales_owner") && project.payment_plan_version === 1 && agreedTotal !== null && requiredBookingAmount !== null && scheduledFinalBalance !== null && (
                <div role="status" className="grid gap-1 rounded-lg border border-primary/25 bg-primary/5 p-3 text-sm">
                  <p><strong>Agreed project total:</strong> {formatMoney(agreedTotal)}</p>
                  <p><strong>Booking payment ({bookingRuleDescription(projectBookingRule)}):</strong> {formatMoney(requiredBookingAmount)}</p>
                  <p><strong>Final balance after booking (exact remainder):</strong> {formatMoney(scheduledFinalBalance)}</p>
                </div>
              )}
              {(isStaff || user.role === "sales") && project.payment_plan_version === 1 && (
                <MoneyJourney
                  steps={moneyJourney({
                    agreed: agreedTotal !== null,
                    payments: rel.payments.map((p) => ({ kind: p.kind, status: p.status })),
                    projectStatus: project.status,
                    viewer: isStaff ? "staff" : "sales",
                  })}
                />
              )}
              {canSalesRequestBooking && agreedTotal !== null && (
                <RequestSalesBookingButton projectId={id} amount={bookingAmount(agreedTotal, projectBookingRule)} />
              )}
              {rel.payments.length === 0 ? (
                <p className="text-muted-foreground text-sm">
                  {user.role === "sales"
                    ? "Use the project button to create a secure booking link from the selected fixed-price package."
                    : "No payment requests yet."}
                </p>
              ) : (
                <ul className="grid gap-3">
                  {rel.payments.map((p) => (
                    <li key={p.id} className="grid gap-1 rounded-lg border p-3 text-sm">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium">{PAYMENT_KIND_LABELS[p.kind]}</span>
                        {isStaff && <span className="tabular-nums">{formatMoney(p.amount, p.currency)}</span>}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <PaymentStatusBadge status={p.status} />
                        {isStaff && <ModeBadge mode={p.mode} />}
                      </div>
                      {isStaff && (
                        <Link href={`/payments/${p.id}`} className="text-primary text-xs hover:underline">
                          {p.reference} — details
                        </Link>
                      )}
                      {user.role === "sales" && p.payment_link_url && (
                        <div className="grid gap-2 pt-1">
                          <p className="text-xs text-muted-foreground">ZEP payment page — share only this link. It names ZEP and tells the client never to pay a person or a QR code.</p>
                          <PaymentShareActions
                            url={zepPayPage(appOrigin, p.id)}
                            phone={project.client.phone}
                            businessName={project.client.business_name}
                            amountLabel={formatMoney(p.amount, p.currency)}
                            kind={p.kind}
                            totalLabel={agreedTotal === null ? undefined : formatMoney(agreedTotal)}
                            remainingLabel={p.kind === "advance" && agreedTotal !== null ? formatMoney(Math.max(0, agreedTotal - p.amount)) : undefined}
                            bookingRule={projectBookingRule}
                            login={
                              // Booking message also carries the client's portal login (first password = phone number).
                              p.kind === "advance" && project.client.email && defaultClientPassword(project.client.phone)
                                ? { email: project.client.email, password: defaultClientPassword(project.client.phone)!, loginUrl: `${appOrigin}/login?for=client` }
                                : undefined
                            }
                          />
                        </div>
                      )}
                      {user.role === "sales" && !p.payment_link_url && ["approved", "created", "failed"].includes(p.status) && (
                        <p role="status" className="rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-xs font-semibold">
                          The secure payment link is not ready or has expired. Do not ask the client to pay yet. Ask a Manager or Founder to check the payment issue.
                        </p>
                      )}
                      {isStaff && REFUNDABLE_STATUSES.includes(p.status) && (
                        <p className="text-muted-foreground text-xs">
                          Refundable: {formatMoney(refundableAmount(p), p.currency)}
                        </p>
                      )}
                    </li>
                  ))}
                </ul>
              )}
              <div className="flex flex-wrap gap-2">
                {canRequestBooking && agreedTotal !== null && (
                  <RequestPaymentDialog projectId={id} kind="advance" amount={bookingAmount(agreedTotal, projectBookingRule)} bookingRule={projectBookingRule} />
                )}
                {canRequestFinal && <RequestPaymentDialog projectId={id} kind="final" amount={finalBalance} />}
                {can(user.role, "payment.request") &&
                  project.payment_plan_version === 0 &&
                  !["draft", "cancelled"].includes(project.status) && <LegacyRequestPaymentDialog projectId={id} />}
                {(isStaff || isDeveloper) && rel.payments.length > 0 && (
                  <NewIssueDialog
                    projectId={id}
                    payments={rel.payments.map((p) => ({ id: p.id, reference: p.reference }))}
                    assignees={issueAssignees}
                  />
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
                    <span className="border-background bg-primary absolute top-1.5 -left-[21px] size-2.5 rounded-full border-2" />
                    <p className="font-medium">{STATUS_LABELS[h.to_status]}</p>
                    <p className="text-muted-foreground text-xs">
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
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer nofollow"
      className="text-primary inline-flex max-w-full items-center gap-1 hover:underline"
    >
      <span className="truncate">{url}</span>
      <ExternalLink className="size-3 shrink-0" />
    </a>
  );
}

function LinkCard({ label, url, highlight }: { label: string; url: string; highlight?: boolean }) {
  return (
    <div
      className={
        "rounded-xl border p-4 " +
        (highlight ? "border-emerald-200 bg-emerald-50 dark:border-emerald-900 dark:bg-emerald-950/40" : "bg-card")
      }
    >
      <p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">{label}</p>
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
    if (a[key] !== b[key])
      rows.push({ field: key.replace("client.", "").replaceAll("_", " "), from: a[key] ?? "—", to: b[key] ?? "—" });
  }
  if (rows.length === 0) return null;
  return (
    <ul className="bg-muted/40 grid gap-1 rounded-lg p-2 text-xs">
      {rows.map((r) => (
        <li key={r.field}>
          <span className="font-medium capitalize">{r.field}:</span>{" "}
          <span className="text-muted-foreground line-through">{r.from}</span> → {r.to}
        </li>
      ))}
    </ul>
  );
}

function ContactLinks({ phone, businessName }: { phone: string; businessName: string }) {
  const tel = telLink(phone);
  const wa = whatsappLink(phone, `Hello ${businessName}, this is regarding your website project.`);
  return (
    <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
      {tel ? (
        <a className="hover:underline" href={tel}>
          {phone}
        </a>
      ) : (
        phone
      )}
      {wa && (
        <a
          href={wa}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-[#128C7E] hover:underline"
        >
          WhatsApp <ExternalLink className="size-3" />
        </a>
      )}
    </span>
  );
}
