import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, CheckCircle2, Link2, Plus } from "lucide-react";
import { requireUser, type CurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { can } from "@/lib/domain/roles";
import { type ProjectStatus } from "@/lib/domain/project-status";
import { CATEGORY_LABELS, type BusinessCategory } from "@/lib/domain/page-templates";
import { formatDate, isOverdue, todayIso } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { PageHeader, StatCard } from "@/components/page-header";
import { PriorityBadge, ProjectStatusBadge } from "@/components/status-badges";
import type { Priority } from "@/lib/validation/intake";
import { getAppOrigin } from "@/lib/app-url";
import { developerProjectIds } from "@/lib/queries/projects";
import { CopyTextButton } from "@/components/copy-text-button";
import { FollowUpsCard, loadDueFollowUps } from "@/components/leads/follow-ups-card";

export const metadata: Metadata = { title: "Dashboard" };

type Supabase = Awaited<ReturnType<typeof createClient>>;

interface MiniProject {
  id: string;
  reference: string;
  status: ProjectStatus;
  priority: Priority;
  deadline: string | null;
  client: { business_name: string; category: BusinessCategory } | null;
}

const MINI_SELECT = "id, reference, status, priority, deadline, client:clients(business_name, category)";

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
          <AlertDescription>Your password is set. Welcome to the portal! Use the Help button (bottom right) whenever you are unsure.</AlertDescription>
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
  const [drafts, inProgress, delivered, recent, profile, referred, followUps] = await Promise.all([
    count(mine().eq("status", "draft")),
    count(mine().not("status", "in", "(draft,delivered,completed,cancelled)")),
    count(mine().in("status", ["delivered", "completed"])),
    supabase.from("projects").select(MINI_SELECT).eq("sales_agent_id", user.id).order("updated_at", { ascending: false }).limit(8),
    // referral_code / leads exist once the 20261018 migration is applied.
    supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
    count(supabase.from("leads").select("id", { count: "exact", head: true }).eq("referred_by", user.id)),
    loadDueFollowUps(supabase, user.id),
  ]);
  const code = (profile.data as { referral_code?: string | null } | null)?.referral_code ?? null;
  const referralLink = code ? `${await getAppOrigin()}/?ref=${code}` : null;
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Drafts to finish" value={drafts} href="/projects?status=draft" tone={drafts ? "warning" : "default"} />
        <StatCard label="In progress" value={inProgress} href="/projects?status=active" />
        <StatCard label="Delivered" value={delivered} href="/projects?status=delivered" />
      </div>
      <FollowUpsCard leads={followUps} showOwner={false} href="/leads?due=overdue&owner=me" />
      {referralLink && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Link2 className="size-4" /> Your referral link
            </CardTitle>
            <CardDescription>
              Share this link with customers. Quote requests sent through it are credited to you for commission. Customers do not see anything about
              commission.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <code className="min-w-0 flex-1 truncate rounded-lg border bg-muted/40 px-3 py-2 text-sm">{referralLink}</code>
              <CopyTextButton text={referralLink} label="Copy link" successMessage="Referral link copied" />
            </div>
            <p className="text-sm text-muted-foreground">
              Enquiries from your link so far: <strong className="text-foreground">{referred}</strong>.{" "}
              <Link href="/leads" className="text-primary hover:underline">
                See enquiries
              </Link>
            </p>
          </CardContent>
        </Card>
      )}
      <ProjectListCard title="Your recent requests" description="Open a project to see its status, developer and website links." projects={(recent.data ?? []) as unknown as MiniProject[]} emptyText="You haven't created any requests yet." />
    </>
  );
}

async function DeveloperDashboard({ supabase, user }: { supabase: Supabase; user: CurrentUser }) {
  const mineIds = await developerProjectIds(user.id);
  const [active, revisions, issues] = await Promise.all([
    supabase
      .from("projects")
      .select(MINI_SELECT)
      .in("id", mineIds)
      .in("status", ["assigned", "in_progress", "revision_requested", "internal_review"])
      .order("deadline", { ascending: true, nullsFirst: false })
      .limit(20),
    count(supabase.from("projects").select("id", { count: "exact", head: true }).in("id", mineIds).eq("status", "revision_requested")),
    count(supabase.from("payment_issues").select("id", { count: "exact", head: true }).not("status", "in", "(resolved,closed)")),
  ]);
  const rows = (active.data ?? []) as unknown as MiniProject[];
  const overdue = rows.filter((p) => isOverdue(p.deadline, p.status)).length;
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Active projects" value={rows.length} href="/projects?status=active" />
        <StatCard label="Overdue" value={overdue} tone={overdue ? "danger" : "default"} href="/projects?overdue=1" />
        <StatCard label="Revisions requested" value={revisions} tone={revisions ? "warning" : "default"} href="/projects?status=revision_requested" />
        <StatCard label="Open payment issues" value={issues} href="/issues" />
      </div>
      <ProjectListCard title="Your work, by deadline" projects={rows} emptyText="Nothing assigned right now. New assignments appear here and in your notifications." />
    </>
  );
}

async function ManagerDashboard({ supabase, user }: { supabase: Supabase; user: CurrentUser }) {
  const p = () => supabase.from("projects").select("id", { count: "exact", head: true });
  const founder = user.role === "founder";
  const [toReview, toAssign, inReview, revisions, overdue, openIssues, paymentsToApprove, refundsToApprove, failedEvents, attention, newLeads, openTickets, followUps, newCareerApplications] = await Promise.all([
    count(p().in("status", ["submitted", "manager_review"])),
    count(p().eq("status", "awaiting_assignment")),
    count(p().eq("status", "internal_review")),
    count(p().eq("status", "revision_requested")),
    count(p().lt("deadline", todayIso()).not("status", "in", "(delivered,completed,cancelled,draft)")),
    count(supabase.from("payment_issues").select("id", { count: "exact", head: true }).not("status", "in", "(resolved,closed)")),
    count(supabase.from("payments").select("id", { count: "exact", head: true }).eq("status", "awaiting_approval")),
    count(supabase.from("refund_requests").select("id", { count: "exact", head: true }).eq("status", "requested")),
    count(supabase.from("payment_webhook_events").select("id", { count: "exact", head: true }).eq("status", "failed")),
    supabase
      .from("projects")
      .select(MINI_SELECT)
      .in("status", ["submitted", "manager_review", "awaiting_assignment", "internal_review"])
      .order("submitted_at", { ascending: true })
      .limit(10),
    // Count as 0 until the newer migrations are applied.
    count(supabase.from("leads").select("id", { count: "exact", head: true }).eq("status", "new")),
    count(supabase.from("support_tickets").select("id", { count: "exact", head: true }).in("status", ["open", "in_progress"])),
    loadDueFollowUps(supabase),
    count(supabase.from("career_applications").select("id", { count: "exact", head: true }).eq("status", "new")),
  ]);
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="New submissions to review" value={toReview} href="/projects?status=submitted" tone={toReview ? "warning" : "default"} />
        <StatCard label="Waiting for a developer" value={toAssign} href="/projects?status=awaiting_assignment" tone={toAssign ? "warning" : "default"} />
        <StatCard label="Ready for internal review" value={inReview} href="/projects?status=internal_review" tone={inReview ? "warning" : "default"} />
        <StatCard label="Overdue projects" value={overdue} href="/projects?overdue=1" tone={overdue ? "danger" : "default"} />
        <StatCard label="Revisions in progress" value={revisions} href="/projects?status=revision_requested" />
        <StatCard label="Open payment issues" value={openIssues} href="/issues" tone={openIssues ? "warning" : "default"} />
        <StatCard
          label="Payments awaiting approval"
          value={paymentsToApprove}
          href="/payments?status=awaiting_approval"
          tone={founder && paymentsToApprove ? "warning" : "default"}
          hint={founder ? "Needs your decision" : "Founder decides"}
        />
        <StatCard label="Refunds awaiting approval" value={refundsToApprove} href="/refunds" tone={founder && refundsToApprove ? "warning" : "default"} hint={founder ? "Needs your decision" : "Founder decides"} />
        <StatCard label="New website enquiries" value={newLeads} href="/leads?status=new" tone={newLeads ? "warning" : "default"} hint="From the public quote form" />
        <StatCard label="New career applications" value={newCareerApplications} href="/careers/applications" tone={newCareerApplications ? "warning" : "default"} hint="Review and contact applicants" />
        <StatCard label="Open support requests" value={openTickets} href="/support" tone={openTickets ? "warning" : "default"} hint="Bugs, questions, remote help" />
      </div>
      {failedEvents > 0 && (
        <Alert variant="destructive">
          <AlertDescription>
            {failedEvents} payment provider event(s) failed to process. Razorpay retries automatically. Check the payment ledger and server logs.
          </AlertDescription>
        </Alert>
      )}
      <FollowUpsCard leads={followUps} showOwner href="/leads?due=overdue" />
      <ProjectListCard title="Needs your attention" description="Oldest first." projects={(attention.data ?? []) as unknown as MiniProject[]} emptyText="Nothing waiting on managers right now." />
    </>
  );
}

function ProjectListCard({ title, description, projects, emptyText }: { title: string; description?: string; projects: MiniProject[]; emptyText: string }) {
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
          <p className="py-6 text-center text-sm text-muted-foreground">{emptyText}</p>
        ) : (
          <ul className="divide-y">
            {projects.map((p) => {
              const late = isOverdue(p.deadline, p.status);
              return (
                <li key={p.id}>
                  <Link href={`/projects/${p.id}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-3 hover:bg-muted/40 sm:px-2">
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{p.client?.business_name ?? p.reference}</p>
                      <p className="text-xs text-muted-foreground">
                        {p.reference} · {p.client ? CATEGORY_LABELS[p.client.category] : ""}
                      </p>
                    </div>
                    <PriorityBadge priority={p.priority} />
                    <ProjectStatusBadge status={p.status} />
                    <span className={"w-28 text-right text-sm " + (late ? "font-medium text-destructive" : "text-muted-foreground")}>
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
