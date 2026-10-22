import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle, ArrowRight, CheckCircle2, CircleDollarSign, Clock3, Link2, Plus, UsersRound } from "lucide-react";
import { requireUser, type CurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { can } from "@/lib/domain/roles";
import { STATUS_DESCRIPTIONS, type ProjectStatus } from "@/lib/domain/project-status";
import { CATEGORY_LABELS, type BusinessCategory } from "@/lib/domain/page-templates";
import { formatDate, isOverdue, todayIso } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { PageHeader, StatCard } from "@/components/page-header";
import { PriorityBadge, ProjectStatusBadge } from "@/components/status-badges";
import type { Priority } from "@/lib/validation/intake";
import { getAppOrigin } from "@/lib/app-url";
import { developerProjectIds, getDeveloperWorkload, type DeveloperLoad } from "@/lib/queries/projects";
import { CopyTextButton } from "@/components/copy-text-button";
import { FollowUpsCard, loadDueFollowUps } from "@/components/leads/follow-ups-card";
import { EarningsSummaryCard, loadMyBalance } from "@/components/earnings/earnings-summary";

export const metadata: Metadata = { title: "Dashboard" };

type Supabase = Awaited<ReturnType<typeof createClient>>;

interface MiniProject {
  id: string;
  reference: string;
  status: ProjectStatus;
  priority: Priority;
  deadline: string | null;
  progress_percent?: number;
  client: { business_name: string; category: BusinessCategory } | null;
  developer?: { full_name: string } | null;
  co_developer?: { full_name: string } | null;
}

const MINI_SELECT =
  "id, reference, status, priority, deadline, progress_percent, client:clients(business_name, category), developer:profiles!projects_developer_id_fkey(full_name), co_developer:profiles!projects_co_developer_id_fkey(full_name)";

async function count(q: PromiseLike<{ count: number | null }>) {
  return (await q).count ?? 0;
}

export default async function DashboardPage({ searchParams }: PageProps<"/dashboard">) {
  const user = await requireUser();
  const { welcome } = await searchParams;
  const supabase = await createClient();
  const firstName = user.fullName.split(" ")[0];

  return (
    <div className="grid gap-6">
      <PageHeader
        title={`Hello, ${firstName}`}
        description={new Intl.DateTimeFormat("en-IN", { weekday: "long", day: "numeric", month: "long" }).format(new Date())}
        actions={
          can(user.role, "project.create") && (
            <Button asChild>
              <Link href="/projects/new">
                <Plus />
                New request
              </Link>
            </Button>
          )
        }
      />
      {welcome && (
        <Alert>
          <CheckCircle2 />
          <AlertDescription>
            Your password is set. Welcome to the portal! Use the Help button (bottom right) whenever you are unsure.
          </AlertDescription>
        </Alert>
      )}
      {user.role === "sales" && <SalesDashboard supabase={supabase} user={user} />}
      {user.role === "developer" && <DeveloperDashboard supabase={supabase} user={user} />}
      {(user.role === "manager" || user.role === "founder") && <ManagerDashboard supabase={supabase} user={user} />}
    </div>
  );
}

async function SalesDashboard({ supabase, user }: { supabase: Supabase; user: CurrentUser }) {
  const mine = () => supabase.from("projects").select("id", { count: "exact", head: true }).eq("sales_agent_id", user.id);
  const [drafts, inProgress, delivered, recent, profile, referred, followUps, balance] = await Promise.all([
    count(mine().eq("status", "draft")),
    count(mine().not("status", "in", "(draft,delivered,completed,cancelled)")),
    count(mine().in("status", ["delivered", "completed"])),
    supabase
      .from("projects")
      .select(MINI_SELECT)
      .eq("sales_agent_id", user.id)
      .order("updated_at", { ascending: false })
      .limit(8),
    // referral_code / leads exist once the 20261018 migration is applied.
    supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
    count(supabase.from("leads").select("id", { count: "exact", head: true }).eq("referred_by", user.id)),
    loadDueFollowUps(supabase, user.id),
    loadMyBalance(supabase, user.id),
  ]);
  const myLeads = () => supabase.from("leads").select("id", { count: "exact", head: true }).eq("assigned_to", user.id);
  const [newEnquiries, contacted, qualified, quotesSent, won] = await Promise.all([
    count(myLeads().eq("status", "new")),
    count(myLeads().eq("status", "contacted")),
    count(myLeads().eq("status", "qualified")),
    count(myLeads().eq("status", "quote_sent")),
    count(myLeads().eq("status", "won")),
  ]);
  const code = (profile.data as { referral_code?: string | null } | null)?.referral_code ?? null;
  const referralLink = code ? `${await getAppOrigin()}/?ref=${code}` : null;
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Drafts to finish" value={drafts} href="/projects?status=draft" tone={drafts ? "warning" : "default"} />
        <StatCard label="Open projects" value={inProgress} href="/projects?status=active" />
        <StatCard label="Delivered" value={delivered} href="/projects?status=delivered" />
      </div>
      <section className="grid gap-3">
        <h2 className="text-muted-foreground text-sm font-semibold">Enquiry pipeline</h2>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
          <StatCard
            label="New"
            value={newEnquiries}
            href="/leads?status=new&owner=me"
            tone={newEnquiries ? "warning" : "default"}
          />
          <StatCard label="Contacted" value={contacted} href="/leads?status=contacted&owner=me" />
          <StatCard label="Qualified" value={qualified} href="/leads?status=qualified&owner=me" />
          <StatCard label="Quote sent" value={quotesSent} href="/leads?status=quote_sent&owner=me" />
          <StatCard label="Won" value={won} href="/leads?status=won&owner=me" />
        </div>
      </section>
      <FollowUpsCard leads={followUps} showOwner={false} href="/leads?due=overdue&owner=me" />
      {balance && <EarningsSummaryCard balance={balance} />}
      {referralLink && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Link2 className="size-4" /> Your referral link
            </CardTitle>
            <CardDescription>
              Share this link with customers. Quote requests sent through it are credited to you for commission. Customers do not
              see anything about commission.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <code className="bg-muted/40 min-w-0 flex-1 truncate rounded-lg border px-3 py-2 text-sm">{referralLink}</code>
              <CopyTextButton text={referralLink} label="Copy link" successMessage="Referral link copied" />
            </div>
            <p className="text-muted-foreground text-sm">
              Enquiries from your link so far: <strong className="text-foreground">{referred}</strong>.{" "}
              <Link href="/leads" className="text-primary hover:underline">
                See enquiries
              </Link>
            </p>
          </CardContent>
        </Card>
      )}
      <ProjectListCard
        title="Your projects"
        description="Open any project to see the person working on it, progress and next step."
        projects={(recent.data ?? []) as unknown as MiniProject[]}
        emptyText="You haven't created any requests yet."
        showDeveloper
      />
    </>
  );
}

async function DeveloperDashboard({ supabase, user }: { supabase: Supabase; user: CurrentUser }) {
  const mineIds = await developerProjectIds(user.id);
  const [active, activeCount, revisions, issues, overdue, balance] = await Promise.all([
    supabase
      .from("projects")
      .select(MINI_SELECT)
      .in("id", mineIds)
      .in("status", ["assigned", "in_progress", "revision_requested", "internal_review"])
      .order("deadline", { ascending: true, nullsFirst: false })
      .limit(20),
    count(
      supabase
        .from("projects")
        .select("id", { count: "exact", head: true })
        .in("id", mineIds)
        .in("status", ["assigned", "in_progress", "revision_requested", "internal_review"]),
    ),
    count(
      supabase.from("projects").select("id", { count: "exact", head: true }).in("id", mineIds).eq("status", "revision_requested"),
    ),
    count(supabase.from("payment_issues").select("id", { count: "exact", head: true }).not("status", "in", "(resolved,closed)")),
    count(
      supabase
        .from("projects")
        .select("id", { count: "exact", head: true })
        .in("id", mineIds)
        .lt("deadline", todayIso())
        .not("status", "in", "(delivered,completed,cancelled,draft)"),
    ),
    loadMyBalance(supabase, user.id),
  ]);
  const rows = (active.data ?? []) as unknown as MiniProject[];
  const hasEarnings = balance && balance.ready + balance.on_hold + balance.in_payout + balance.paid !== 0;
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label="Active tasks" value={activeCount} href="/projects?status=active" />
        <StatCard
          label="Changes requested"
          value={revisions}
          tone={revisions ? "warning" : "default"}
          href="/projects?status=revision_requested"
        />
        <StatCard label="Past due" value={overdue} tone={overdue ? "danger" : "default"} href="/projects?overdue=1" />
      </div>
      {issues > 0 && (
        <QueueLink
          href="/issues"
          icon={<AlertTriangle />}
          label={`${issues} open payment issue${issues === 1 ? "" : "s"}`}
          detail="Review the issue on an assigned project."
        />
      )}
      <ProjectListCard
        title="Your work, by deadline"
        description="Open a project for the client brief, contact details, reports and preview links."
        projects={rows}
        emptyText="Nothing assigned right now. New assignments appear here and in your notifications."
        showDeveloper={false}
      />
      {hasEarnings && <EarningsSummaryCard balance={balance} />}
    </>
  );
}

async function ManagerDashboard({ supabase, user }: { supabase: Supabase; user: CurrentUser }) {
  const p = () => supabase.from("projects").select("id", { count: "exact", head: true });
  const founder = user.role === "founder";
  const [
    toReview,
    toAssign,
    inReview,
    revisions,
    overdue,
    openIssues,
    paymentsToApprove,
    refundsToApprove,
    failedEvents,
    workInProgress,
    activeProjects,
    newLeads,
    openTickets,
    followUps,
    newCareerApplications,
    workload,
    payoutsToApprove,
    attributionReviews,
  ] = await Promise.all([
    count(p().in("status", ["submitted", "manager_review"])),
    count(p().eq("status", "awaiting_assignment")),
    count(p().eq("status", "internal_review")),
    count(p().eq("status", "revision_requested")),
    count(p().lt("deadline", todayIso()).not("status", "in", "(delivered,completed,cancelled,draft)")),
    count(supabase.from("payment_issues").select("id", { count: "exact", head: true }).not("status", "in", "(resolved,closed)")),
    count(supabase.from("payments").select("id", { count: "exact", head: true }).eq("status", "awaiting_approval")),
    count(supabase.from("refund_requests").select("id", { count: "exact", head: true }).eq("status", "requested")),
    count(supabase.from("payment_webhook_events").select("id", { count: "exact", head: true }).eq("status", "failed")),
    count(p().not("status", "in", "(draft,completed,cancelled)")),
    supabase
      .from("projects")
      .select(MINI_SELECT)
      .not("status", "in", "(draft,completed,cancelled)")
      .order("last_activity_at", { ascending: false })
      .limit(10),
    // Count as 0 until the newer migrations are applied.
    count(supabase.from("leads").select("id", { count: "exact", head: true }).eq("status", "new")),
    count(supabase.from("support_tickets").select("id", { count: "exact", head: true }).in("status", ["open", "in_progress"])),
    loadDueFollowUps(supabase),
    count(supabase.from("career_applications").select("id", { count: "exact", head: true }).eq("status", "new")),
    getDeveloperWorkload(),
    count(supabase.from("payouts").select("id", { count: "exact", head: true }).eq("status", "pending_review")),
    count(supabase.from("attribution_reviews").select("id", { count: "exact", head: true }).eq("status", "open")),
  ]);
  return (
    <div className="grid gap-5">
      <section className="grid gap-3">
        <h2 className="text-muted-foreground text-sm font-semibold">{founder ? "Your decisions" : "Your next actions"}</h2>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {founder ? (
            <>
              <StatCard
                label="Payment approvals"
                value={paymentsToApprove}
                href="/payments?status=awaiting_approval"
                tone={paymentsToApprove ? "warning" : "default"}
                hint="Only you can approve"
              />
              <StatCard
                label="Refund decisions"
                value={refundsToApprove}
                href="/refunds"
                tone={refundsToApprove ? "warning" : "default"}
                hint="Only you can approve"
              />
              <StatCard label="Projects to review" value={toReview} href="/projects" tone={toReview ? "warning" : "default"} />
              <StatCard label="Work in progress" value={workInProgress} href="/projects?status=active" />
            </>
          ) : (
            <>
              <StatCard label="Requests to check" value={toReview} href="/projects" tone={toReview ? "warning" : "default"} />
              <StatCard
                label="Waiting for a developer"
                value={toAssign}
                href="/projects?status=awaiting_assignment"
                tone={toAssign ? "warning" : "default"}
              />
              <StatCard
                label="Previews to review"
                value={inReview}
                href="/projects?status=internal_review"
                tone={inReview ? "warning" : "default"}
              />
              <StatCard label="Past due" value={overdue} href="/projects?overdue=1" tone={overdue ? "danger" : "default"} />
            </>
          )}
        </div>
      </section>
      {failedEvents > 0 && (
        <Alert variant="destructive">
          <AlertDescription>
            {failedEvents} payment confirmation event(s) need attention. Open the payment ledger to review them.
          </AlertDescription>
        </Alert>
      )}
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.5fr)_minmax(280px,0.8fr)]">
        <ProjectListCard
          title="Projects and owners"
          description="See the client, current stage, assigned developer and deadline in one place."
          projects={(activeProjects.data ?? []) as unknown as MiniProject[]}
          emptyText="No active projects yet."
          showDeveloper
        />
        <DeveloperWorkloadCard workload={workload} />
      </div>
      <section className="grid gap-3">
        <h2 className="text-muted-foreground text-sm font-semibold">Other queues</h2>
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {founder && (
            <QueueLink
              href="/payments?status=awaiting_approval"
              icon={<CircleDollarSign />}
              label={`${paymentsToApprove} payment request${paymentsToApprove === 1 ? "" : "s"}`}
              detail="Approve or reject secure payment links."
            />
          )}
          {founder && (
            <QueueLink
              href="/refunds"
              icon={<CircleDollarSign />}
              label={`${refundsToApprove} refund request${refundsToApprove === 1 ? "" : "s"}`}
              detail="Review the reason before approving."
            />
          )}
          {!founder && paymentsToApprove > 0 && (
            <QueueLink
              href="/payments?status=awaiting_approval"
              icon={<Clock3 />}
              label={`${paymentsToApprove} payment request${paymentsToApprove === 1 ? "" : "s"} with founder`}
              detail="Only the founder can approve and create the link."
            />
          )}
          {payoutsToApprove > 0 && (
            <QueueLink
              href="/payouts?status=pending_review"
              icon={<CircleDollarSign />}
              label={`${payoutsToApprove} staff payout${payoutsToApprove === 1 ? "" : "s"} to approve`}
              detail={founder ? "Check the entries, approve, then record the transfer." : "Waiting for the founder to approve."}
            />
          )}
          {attributionReviews > 0 && (
            <QueueLink
              href="/leads/attribution"
              icon={<AlertTriangle />}
              label={`${attributionReviews} attribution review${attributionReviews === 1 ? "" : "s"}`}
              detail="A customer came through more than one agent. Decide who gets the commission."
            />
          )}
          {openIssues > 0 && (
            <QueueLink
              href="/issues"
              icon={<AlertTriangle />}
              label={`${openIssues} payment issue${openIssues === 1 ? "" : "s"}`}
              detail="Investigate a failed or disputed payment."
            />
          )}
          {revisions > 0 && (
            <QueueLink
              href="/projects?status=revision_requested"
              icon={<ArrowRight />}
              label={`${revisions} project${revisions === 1 ? "" : "s"} needing changes`}
              detail="Check the requested revisions and developer updates."
            />
          )}
          {newLeads > 0 && (
            <QueueLink
              href="/leads?status=new"
              icon={<ArrowRight />}
              label={`${newLeads} new enquiry${newLeads === 1 ? "" : "s"}`}
              detail="Follow up with potential clients."
            />
          )}
          {openTickets > 0 && (
            <QueueLink
              href="/support"
              icon={<ArrowRight />}
              label={`${openTickets} open support request${openTickets === 1 ? "" : "s"}`}
              detail="Reply to client questions and issues."
            />
          )}
          {newCareerApplications > 0 && (
            <QueueLink
              href="/careers/applications"
              icon={<UsersRound />}
              label={`${newCareerApplications} new applicant${newCareerApplications === 1 ? "" : "s"}`}
              detail="Review career applications."
            />
          )}
          {followUps.length > 0 && (
            <QueueLink
              href="/leads?due=overdue"
              icon={<Clock3 />}
              label={`${followUps.length} sales follow-up${followUps.length === 1 ? "" : "s"} due`}
              detail="Open the enquiry and record the next contact."
            />
          )}
          <QueueLink href="/reports" icon={<ArrowRight />} label="Reports" detail="Review project, payment and team activity." />
        </div>
        {failedEvents > 0 && (
          <QueueLink
            href="/payments"
            icon={<AlertTriangle />}
            label={`${failedEvents} payment confirmation event${failedEvents === 1 ? "" : "s"} need review`}
            detail="Razorpay retries automatically; inspect the payment record."
          />
        )}
      </section>
    </div>
  );
}

function ProjectListCard({
  title,
  description,
  projects,
  emptyText,
  showDeveloper = false,
}: {
  title: string;
  description?: string;
  projects: MiniProject[];
  emptyText: string;
  showDeveloper?: boolean;
}) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-2">
        <div className="grid gap-1">
          <CardTitle>{title}</CardTitle>
          {description && <CardDescription>{description}</CardDescription>}
        </div>
        <Button variant="ghost" size="sm" asChild>
          <Link href="/projects">
            All projects <ArrowRight />
          </Link>
        </Button>
      </CardHeader>
      <CardContent>
        {projects.length === 0 ? (
          <p className="text-muted-foreground py-6 text-center text-sm">{emptyText}</p>
        ) : (
          <ul className="divide-y">
            {projects.map((p) => {
              const late = isOverdue(p.deadline, p.status);
              return (
                <li key={p.id}>
                  <Link
                    href={`/projects/${p.id}`}
                    className="hover:bg-muted/40 flex flex-wrap items-center gap-x-3 gap-y-1 py-3 sm:px-2"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{p.client?.business_name ?? p.reference}</p>
                      <p className="text-muted-foreground text-xs">
                        {p.reference} · {p.client ? CATEGORY_LABELS[p.client.category] : ""}
                      </p>
                      {showDeveloper && (
                        <p className="text-muted-foreground mt-1 text-xs">
                          Developer: {p.developer?.full_name ?? "Not assigned"}
                          {p.co_developer?.full_name ? ` · ${p.co_developer.full_name}` : ""}
                        </p>
                      )}
                      <p className="text-muted-foreground mt-1 text-xs">{STATUS_DESCRIPTIONS[p.status]}</p>
                      {p.progress_percent !== undefined && (
                        <div className="mt-2 flex items-center gap-2">
                          <div className="bg-muted h-1.5 min-w-20 flex-1 overflow-hidden rounded-full">
                            <div className="bg-primary h-full rounded-full" style={{ width: `${p.progress_percent}%` }} />
                          </div>
                          <span className="text-muted-foreground text-xs tabular-nums">{p.progress_percent}%</span>
                        </div>
                      )}
                    </div>
                    <PriorityBadge priority={p.priority} />
                    <ProjectStatusBadge status={p.status} />
                    <span
                      className={"w-full text-left text-sm sm:w-28 sm:text-right " + (late ? "text-destructive font-medium" : "text-muted-foreground")}
                    >
                      {late ? "Overdue · " : ""}
                      {formatDate(p.deadline)}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

function DeveloperWorkloadCard({ workload }: { workload: DeveloperLoad[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <UsersRound className="size-4" /> Developer workload
        </CardTitle>
        <CardDescription>Who has active work and who has room for an assignment.</CardDescription>
      </CardHeader>
      <CardContent>
        {workload.length === 0 ? (
          <p className="text-muted-foreground py-5 text-center text-sm">No active developers are available.</p>
        ) : (
          <ul className="divide-y">
            {workload.map((d) => (
              <li key={d.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                <div className="min-w-0">
                  <p className="truncate font-medium">{d.full_name}</p>
                  <p className="text-muted-foreground text-xs">
                    {d.active === null
                      ? "Workload not available"
                      : `${d.active} active project${d.active === 1 ? "" : "s"} · capacity ${d.capacity ?? "not set"}`}
                    {d.overdue ? ` · ${d.overdue} past due` : ""}
                  </p>
                </div>
                <span
                  className={
                    d.active === null
                      ? "text-muted-foreground text-xs"
                      : d.available
                        ? "text-xs text-emerald-700 dark:text-emerald-300"
                        : "text-xs text-amber-700 dark:text-amber-300"
                  }
                >
                  {d.active === null ? "Check workload" : d.available ? "Can take work" : "At capacity"}
                </span>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

function QueueLink({ href, icon, label, detail }: { href: string; icon: React.ReactNode; label: string; detail: string }) {
  return (
    <Link
      href={href}
      className="bg-card hover:border-primary/40 hover:bg-muted/30 flex min-w-0 items-start gap-3 rounded-xl border p-3 transition"
    >
      <span className="text-primary mt-0.5 [&_svg]:size-4">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">{label}</span>
        <span className="text-muted-foreground mt-0.5 block text-xs">{detail}</span>
      </span>
      <ArrowRight className="text-muted-foreground mt-1 size-3.5 shrink-0" />
    </Link>
  );
}
