import type { Metadata } from "next";
import Link from "next/link";
import { cache, Suspense } from "react";
import { BarChart3, CheckCircle2, Link2, Plus, UsersRound } from "lucide-react";
import { requireUser, type CurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { can, type Role } from "@/lib/domain/roles";
import { STATUS_LABELS } from "@/lib/domain/project-status";
import { isMyTurn, journeyStageOf, nextStep, type PaymentStage } from "@/lib/domain/project-flow";
import { isOverdue } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { PageHeader } from "@/components/page-header";
import { getAppOrigin } from "@/lib/app-url";
import { getDeveloperWorkload, type DeveloperLoad } from "@/lib/queries/projects";
import { getJourneyCounts, getOpenProjects, type DashboardProject, type DashboardScope } from "@/lib/queries/dashboard";
import { CopyTextButton } from "@/components/copy-text-button";
import { FollowUpsCard, loadDueFollowUps } from "@/components/leads/follow-ups-card";
import { EarningsSummaryCard, loadMyBalance } from "@/components/earnings/earnings-summary";
import {
  ActionList,
  DashboardHero,
  FlowProjectList,
  HeroSkeleton,
  JourneyStrip,
  PaymentMix,
  SectionSkeleton,
  type ActionItem,
  type HeroStat,
} from "@/components/dashboard/flow";
import type { QuickViewEntry } from "@/components/dashboard/quick-view";

export const metadata: Metadata = { title: "Dashboard" };

const plural = (n: number, one: string, many = `${one}s`) => (n === 1 ? one : many);

const ROLE_INTRO: Record<Exclude<Role, "client">, string> = {
  sales: "Your clients, where each project is, and whether the customer has paid.",
  developer: "Your assigned work by deadline, and which projects are cleared to start.",
  manager: "What needs you today, where every project is, and who has room for work.",
  founder: "Your approvals first, then where every project is and what is stuck.",
};

async function count(q: PromiseLike<{ count: number | null }>) {
  return (await q).count ?? 0;
}

/**
 * The page shell (greeting and buttons) renders immediately; every section
 * below streams in on its own behind a skeleton, most important first.
 */
export default async function DashboardPage({ searchParams }: PageProps<"/dashboard">) {
  const user = await requireUser();
  const { welcome } = await searchParams;
  const firstName = user.fullName.split(" ")[0];
  const role = user.role as Exclude<Role, "client">;

  return (
    <div className="grid gap-6">
      <PageHeader
        title={`Hello, ${firstName}`}
        description={ROLE_INTRO[role]}
        actions={
          <>
            {can(user.role, "reports.view") && (
              <Button variant="outline" asChild>
                <Link href="/reports">
                  <BarChart3 /> Reports
                </Link>
              </Button>
            )}
            {can(user.role, "project.create") && (
              <Button asChild>
                <Link href="/projects/new">
                  <Plus /> New request
                </Link>
              </Button>
            )}
          </>
        }
      />
      {welcome && (
        <Alert>
          <CheckCircle2 />
          <AlertDescription>Your password is set. Welcome to the portal! Use the Help button (bottom right) whenever you are unsure.</AlertDescription>
        </Alert>
      )}
      {user.role === "sales" && <SalesDashboard user={user} />}
      {user.role === "developer" && <DeveloperDashboard user={user} />}
      {(user.role === "manager" || user.role === "founder") && <ManagerDashboard user={user} />}
    </div>
  );
}

/* ------------------------------------------------------------------ helpers */

/** Your-turn projects first, then the rest in their original order. */
function myTurnFirst(rows: DashboardProject[], payments: Record<string, PaymentStage>, role: Role) {
  const mine = (p: DashboardProject) => isMyTurn(nextStep(p.status, payments[p.id] ?? null), role);
  return [...rows.filter(mine), ...rows.filter((p) => !mine(p))];
}

/** Side-panel entries for a to-do: the projects behind the number. */
function previewOf(projects: DashboardProject[], payments: Record<string, PaymentStage>): QuickViewEntry[] {
  return projects.slice(0, 12).map((p) => ({
    id: p.id,
    label: p.client?.business_name ?? p.reference,
    sub: `${p.reference} · ${STATUS_LABELS[p.status]} · Next: ${nextStep(p.status, payments[p.id] ?? null).text}`,
    href: `/projects/${p.id}`,
  }));
}

function TodoSkeleton() {
  return (
    <>
      <HeroSkeleton />
      <SectionSkeleton rows={2} />
    </>
  );
}

async function JourneySection({ scope, title, description }: { scope: DashboardScope; title: string; description?: string }) {
  return <JourneyStrip counts={await getJourneyCounts(scope)} title={title} description={description} />;
}

/* ------------------------------------------------------------------ sales */

const salesLeadCounts = cache(async (userId: string) => {
  const supabase = await createClient();
  const myLeads = () => supabase.from("leads").select("id", { count: "exact", head: true }).eq("assigned_to", userId);
  const [newEnquiries, contacted, qualified, quotesSent, won] = await Promise.all([
    count(myLeads().eq("status", "new")),
    count(myLeads().eq("status", "contacted")),
    count(myLeads().eq("status", "qualified")),
    count(myLeads().eq("status", "quote_sent")),
    count(myLeads().eq("status", "won")),
  ]);
  return { newEnquiries, contacted, qualified, quotesSent, won };
});

const myFollowUps = cache(async (userId: string) => loadDueFollowUps(await createClient(), userId));

function SalesDashboard({ user }: { user: CurrentUser }) {
  const scope: DashboardScope = `sales:${user.id}`;
  return (
    <>
      <Suspense fallback={<TodoSkeleton />}>
        <SalesTodo user={user} scope={scope} />
      </Suspense>
      <div className="grid gap-6 xl:grid-cols-2">
        <Suspense fallback={<SectionSkeleton rows={2} />}>
          <SalesPayments scope={scope} />
        </Suspense>
        <Suspense fallback={<SectionSkeleton rows={2} />}>
          <SalesPipeline user={user} />
        </Suspense>
      </div>
      <Suspense fallback={<SectionSkeleton rows={2} tall />}>
        <JourneySection scope={scope} title="Where your projects are" />
      </Suspense>
      <Suspense fallback={<SectionSkeleton rows={4} />}>
        <SalesProjects scope={scope} />
      </Suspense>
      <Suspense fallback={null}>
        <SalesExtras user={user} />
      </Suspense>
    </>
  );
}

async function SalesTodo({ user, scope }: { user: CurrentUser; scope: DashboardScope }) {
  const [{ rows, payments }, leads, followUps] = await Promise.all([getOpenProjects(scope, "updated"), salesLeadCounts(user.id), myFollowUps(user.id)]);
  const drafts = rows.filter((p) => p.status === "draft");
  const unpaid = rows.filter((p) => payments[p.id] === "link_sent");
  const withFounder = rows.filter((p) => payments[p.id] === "awaiting_approval");
  const paid = rows.filter((p) => payments[p.id] === "fully_paid" || payments[p.id] === "paid");
  const late = rows.filter((p) => isOverdue(p.deadline, p.status));
  const actions: ActionItem[] = [
    { count: drafts.length, kind: "build", title: `${plural(drafts.length, "request")} to finish and submit`, detail: "Managers cannot start until you submit.", href: "/projects?status=draft", preview: previewOf(drafts, payments) },
    {
      count: unpaid.length,
      kind: "payment",
      title: `${plural(unpaid.length, "customer has", "customers have")} a payment link but ${unpaid.length === 1 ? "hasn't" : "haven't"} paid`,
      detail: "Remind them — work waits until the payment is confirmed. Only pay through the official link.",
      href: "/projects?status=active",
      preview: previewOf(unpaid, payments),
    },
    { count: leads.newEnquiries, kind: "lead", title: `new ${plural(leads.newEnquiries, "enquiry", "enquiries")} to call`, detail: "Call or WhatsApp, then update the status.", href: "/leads?status=new&owner=me" },
    { count: followUps.length, kind: "deadline", title: `${plural(followUps.length, "follow-up")} due today or overdue`, detail: "Open the enquiry and record the next contact.", href: "/leads?due=overdue&owner=me" },
    { count: leads.quotesSent, kind: "info", title: `${plural(leads.quotesSent, "quote")} waiting for the customer's answer`, detail: "Check in if they have questions.", href: "/leads?status=quote_sent&owner=me", tone: "info" },
    {
      count: withFounder.length,
      kind: "info",
      title: `${plural(withFounder.length, "payment request")} waiting for founder approval`,
      detail: "No action for you — the customer gets the link once approved.",
      href: "/projects?status=active",
      tone: "info",
      preview: previewOf(withFounder, payments),
    },
  ];
  const stats: HeroStat[] = [
    { label: "Open clients", value: rows.filter((p) => p.status !== "draft").length, href: "/projects?status=active" },
    { label: "Not paid yet", value: unpaid.length, href: "/projects?status=active", tone: "warning" },
    { label: "Paid in full", value: paid.length, href: "/projects?status=active", tone: "success" },
    { label: "Overdue", value: late.length, href: "/projects?overdue=1", tone: "danger" },
  ];
  return (
    <>
      <DashboardHero todo={actions.filter((a) => a.count > 0 && a.tone !== "info").length} stats={stats} />
      <ActionList items={actions} emptyText="Nothing needs you right now. New enquiries and payment updates will appear here." />
    </>
  );
}

async function SalesPayments({ scope }: { scope: DashboardScope }) {
  const { rows, payments } = await getOpenProjects(scope, "updated");
  const stages = rows.filter((p) => p.status !== "draft" && payments[p.id]).map((p) => payments[p.id]);
  return <PaymentMix payments={stages} title="Have your clients paid?" description="Payment state of your open projects. Hover a colour for the number." />;
}

async function SalesPipeline({ user }: { user: CurrentUser }) {
  const leads = await salesLeadCounts(user.id);
  const steps = [
    { label: "New", value: leads.newEnquiries, status: "new", color: "bg-slate-400" },
    { label: "Contacted", value: leads.contacted, status: "contacted", color: "bg-sky-400" },
    { label: "Qualified", value: leads.qualified, status: "qualified", color: "bg-violet-400" },
    { label: "Quote sent", value: leads.quotesSent, status: "quote_sent", color: "bg-amber-400" },
    { label: "Won", value: leads.won, status: "won", color: "bg-emerald-400" },
  ];
  const max = Math.max(1, ...steps.map((s) => s.value));
  return (
    <Card>
      <CardHeader>
        <CardTitle>Your enquiries</CardTitle>
        <CardDescription>From first call to a won project. Tap a step to open the list.</CardDescription>
      </CardHeader>
      <CardContent>
        <ol className="grid gap-2">
          {steps.map((s) => (
            <li key={s.status}>
              <Link href={`/leads?status=${s.status}&owner=me`} className="group grid grid-cols-[6.5rem_1fr_2.5rem] items-center gap-3 rounded-lg px-1 py-1 hover:bg-muted/40">
                <span className="text-sm text-muted-foreground group-hover:text-foreground">{s.label}</span>
                <span className="h-3 overflow-hidden rounded-full bg-muted" aria-hidden>
                  <span className={`block h-full rounded-full ${s.color}`} style={{ width: `${(s.value / max) * 100}%` }} />
                </span>
                <span className="text-right text-sm font-semibold tabular-nums">{s.value}</span>
              </Link>
            </li>
          ))}
        </ol>
      </CardContent>
    </Card>
  );
}

async function SalesProjects({ scope }: { scope: DashboardScope }) {
  const { rows, payments } = await getOpenProjects(scope, "updated");
  return (
    <FlowProjectList
      title="Your clients"
      description="Payment shows whether the customer has paid. “Next” says who has to act."
      projects={myTurnFirst(rows, payments, "sales").slice(0, 12)}
      payments={payments}
      role="sales"
      emptyText="You haven't created any requests yet."
    />
  );
}

async function SalesExtras({ user }: { user: CurrentUser }) {
  const supabase = await createClient();
  const [profile, referred, followUps, balance] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
    count(supabase.from("leads").select("id", { count: "exact", head: true }).eq("referred_by", user.id)),
    myFollowUps(user.id),
    loadMyBalance(supabase, user.id),
  ]);
  const code = (profile.data as { referral_code?: string | null } | null)?.referral_code ?? null;
  const referralLink = code ? `${await getAppOrigin()}/?ref=${code}` : null;
  return (
    <>
      {followUps.length > 0 && <FollowUpsCard leads={followUps} showOwner={false} href="/leads?due=overdue&owner=me" />}
      <div className="grid gap-6 lg:grid-cols-2">
        {balance && <EarningsSummaryCard balance={balance} />}
        {referralLink && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Link2 className="size-4" /> Your referral link
              </CardTitle>
              <CardDescription>Quote requests sent through it are credited to you. Customers see nothing about commission.</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <code className="min-w-0 flex-1 truncate rounded-lg border bg-muted/40 px-3 py-2 text-sm">{referralLink}</code>
                <CopyTextButton text={referralLink} label="Copy link" successMessage="Referral link copied" />
              </div>
              <p className="text-sm text-muted-foreground">
                Enquiries from your link so far: <strong className="text-foreground">{referred}</strong>
              </p>
            </CardContent>
          </Card>
        )}
      </div>
    </>
  );
}

/* ------------------------------------------------------------------ developer */

function DeveloperDashboard({ user }: { user: CurrentUser }) {
  const scope: DashboardScope = `dev:${user.id}`;
  return (
    <>
      <Suspense fallback={<TodoSkeleton />}>
        <DeveloperTodo scope={scope} />
      </Suspense>
      <Suspense fallback={<SectionSkeleton rows={4} />}>
        <DeveloperProjects scope={scope} />
      </Suspense>
      <Suspense fallback={<SectionSkeleton rows={2} tall />}>
        <JourneySection scope={scope} title="Where your projects are" description="You build in step 3. Step 4 is the manager's review; changes come back to you." />
      </Suspense>
      <Suspense fallback={null}>
        <DeveloperEarnings user={user} />
      </Suspense>
    </>
  );
}

async function DeveloperTodo({ scope }: { scope: DashboardScope }) {
  const supabase = await createClient();
  const [{ rows, payments }, issues] = await Promise.all([
    getOpenProjects(scope, "deadline"),
    count(supabase.from("payment_issues").select("id", { count: "exact", head: true }).not("status", "in", "(resolved,closed)")),
  ]);
  const work = rows.filter((p) => p.status !== "delivered" && p.status !== "draft");
  const step = (p: DashboardProject) => nextStep(p.status, payments[p.id] ?? null).key;
  const changes = work.filter((p) => step(p) === "make_changes");
  const ready = work.filter((p) => step(p) === "start_building");
  const late = work.filter((p) => isOverdue(p.deadline, p.status));
  const waiting = work.filter((p) => p.status === "assigned" && step(p) !== "start_building");
  const actions: ActionItem[] = [
    { count: late.length, kind: "deadline", title: `${plural(late.length, "project")} past the deadline`, detail: "Share progress or tell your manager what is blocking you.", href: "/projects?overdue=1", tone: "danger", preview: previewOf(late, payments) },
    { count: changes.length, kind: "build", title: `${plural(changes.length, "project needs", "projects need")} changes`, detail: "Read the revision note, update, and send for review.", href: "/projects?status=revision_requested", preview: previewOf(changes, payments) },
    { count: ready.length, kind: "handover", title: `${plural(ready.length, "project")} ready to start`, detail: "The booking payment is confirmed — press “Start work”.", href: "/projects?status=assigned", preview: previewOf(ready, payments) },
    { count: issues, kind: "issue", title: `open payment ${plural(issues, "issue")}`, detail: "Check the technical side of a failed payment.", href: "/issues" },
    {
      count: waiting.length,
      kind: "info",
      title: `${plural(waiting.length, "project")} waiting for the customer's booking payment`,
      detail: "No action yet — you'll be notified when you can start.",
      href: "/projects?status=assigned",
      tone: "info",
      preview: previewOf(waiting, payments),
    },
  ];
  const stats: HeroStat[] = [
    { label: "Active tasks", value: work.length, href: "/projects?status=active" },
    { label: "Ready to start", value: ready.length, href: "/projects?status=assigned", tone: "success" },
    { label: "Changes asked", value: changes.length, href: "/projects?status=revision_requested", tone: "warning" },
    { label: "Overdue", value: late.length, href: "/projects?overdue=1", tone: "danger" },
  ];
  return (
    <>
      <DashboardHero todo={actions.filter((a) => a.count > 0 && a.tone !== "info").length} stats={stats} />
      <ActionList items={actions} emptyText="Nothing urgent. Keep building and update progress on each project." />
    </>
  );
}

async function DeveloperProjects({ scope }: { scope: DashboardScope }) {
  const { rows, payments } = await getOpenProjects(scope, "deadline");
  const work = rows.filter((p) => p.status !== "delivered" && p.status !== "draft");
  return (
    <FlowProjectList
      title="Your work, by deadline"
      description="Open a project for the brief, files, and where to share preview links."
      projects={myTurnFirst(work, payments, "developer").slice(0, 15)}
      payments={payments}
      role="developer"
      emptyText="Nothing assigned right now. New assignments appear here and in your notifications."
      showPeople="none"
    />
  );
}

async function DeveloperEarnings({ user }: { user: CurrentUser }) {
  const balance = await loadMyBalance(await createClient(), user.id);
  const hasEarnings = balance && balance.ready + balance.on_hold + balance.in_payout + balance.paid !== 0;
  return hasEarnings ? <EarningsSummaryCard balance={balance} /> : null;
}

/* ------------------------------------------------------------------ manager / founder */

/** Where to send a manager for a group of projects with the same next step. */
function groupHref(projects: DashboardProject[]): string {
  const statuses = [...new Set(projects.map((p) => p.status))];
  if (statuses.length === 1) return `/projects?status=${statuses[0]}`;
  const stages = [...new Set(statuses.map(journeyStageOf))];
  return stages.length === 1 && stages[0] ? `/projects?stage=${stages[0]}` : "/projects?status=active";
}

const MANAGER_STEPS: { key: string; kind: ActionItem["kind"]; title: (n: number) => string; detail: string; tone?: ActionItem["tone"] }[] = [
  { key: "check_requirements", kind: "review", title: (n) => `${plural(n, "new request")} to check`, detail: "Read the brief, then approve it or send it back to sales." },
  { key: "confirm_price", kind: "payment", title: (n) => `${plural(n, "project needs", "projects need")} an agreed price`, detail: "Add the written total so the booking payment can be requested." },
  { key: "request_booking", kind: "payment", title: (n) => `booking ${plural(n, "payment")} to request`, detail: "Request it from the project page; the founder approves the link." },
  { key: "assign_developer", kind: "assign", title: (n) => `${plural(n, "project")} ready for a developer`, detail: "Booking is paid. Assign someone with room (see workload)." },
  { key: "review_preview", kind: "review", title: (n) => `${plural(n, "preview")} to review`, detail: "Approve it or request changes from the developer." },
  { key: "request_final", kind: "payment", title: (n) => `final ${plural(n, "payment")} to request`, detail: "Preview approved — request the balance before handover." },
  { key: "hand_over", kind: "handover", title: (n) => `${plural(n, "project")} paid and ready to hand over`, detail: "Fully paid. Share the live site and mark it delivered." },
  { key: "mark_complete", kind: "info", title: (n) => `delivered ${plural(n, "project")} to close`, detail: "Mark complete once the client is happy." },
  { key: "resume", kind: "info", title: (n) => `${plural(n, "project")} on hold`, detail: "Resume when the blocker is gone.", tone: "info" },
];

const managerQueues = cache(async () => {
  const supabase = await createClient();
  const [paymentsToApprove, refundsToApprove, payoutsToApprove, openIssues, failedEvents, attributionReviews, newLeads, openTickets, followUps, newCareerApplications] =
    await Promise.all([
      count(supabase.from("payments").select("id", { count: "exact", head: true }).eq("status", "awaiting_approval")),
      count(supabase.from("refund_requests").select("id", { count: "exact", head: true }).eq("status", "requested")),
      count(supabase.from("payouts").select("id", { count: "exact", head: true }).eq("status", "pending_review")),
      count(supabase.from("payment_issues").select("id", { count: "exact", head: true }).not("status", "in", "(resolved,closed)")),
      count(supabase.from("payment_webhook_events").select("id", { count: "exact", head: true }).eq("status", "failed")),
      count(supabase.from("attribution_reviews").select("id", { count: "exact", head: true }).eq("status", "open")),
      count(supabase.from("leads").select("id", { count: "exact", head: true }).eq("status", "new")),
      count(supabase.from("support_tickets").select("id", { count: "exact", head: true }).in("status", ["open", "in_progress"])),
      loadDueFollowUps(supabase),
      count(supabase.from("career_applications").select("id", { count: "exact", head: true }).eq("status", "new")),
    ]);
  return { paymentsToApprove, refundsToApprove, payoutsToApprove, openIssues, failedEvents, attributionReviews, newLeads, openTickets, followUps, newCareerApplications };
});

function ManagerDashboard({ user }: { user: CurrentUser }) {
  return (
    <>
      <Suspense fallback={<TodoSkeleton />}>
        <ManagerTodo user={user} />
      </Suspense>
      <Suspense fallback={<SectionSkeleton rows={2} tall />}>
        <JourneySection scope="all" title="Where every project is" />
      </Suspense>
      <div className="grid gap-6 xl:grid-cols-2">
        <Suspense fallback={<SectionSkeleton rows={2} />}>
          <ManagerPayments />
        </Suspense>
        <Suspense fallback={<SectionSkeleton rows={3} />}>
          <DeveloperWorkloadCard />
        </Suspense>
      </div>
      <Suspense fallback={<SectionSkeleton rows={5} />}>
        <ManagerProjects user={user} />
      </Suspense>
    </>
  );
}

async function ManagerTodo({ user }: { user: CurrentUser }) {
  const founder = user.role === "founder";
  const [{ rows, payments }, q] = await Promise.all([getOpenProjects("all", "activity"), managerQueues()]);
  // Project to-dos come from each project's next step, so this list always
  // matches the "Next" column in the project list.
  const active = rows.filter((p) => p.status !== "draft");
  const byStep = new Map<string, DashboardProject[]>();
  for (const p of active) {
    const key = nextStep(p.status, payments[p.id] ?? null).key;
    byStep.set(key, [...(byStep.get(key) ?? []), p]);
  }
  const stepItem = (key: string): ActionItem | null => {
    const def = MANAGER_STEPS.find((s) => s.key === key);
    const list = byStep.get(key) ?? [];
    return def && list.length
      ? { count: list.length, kind: def.kind, title: def.title(list.length), detail: def.detail, href: groupHref(list), tone: def.tone, preview: previewOf(list, payments) }
      : null;
  };
  const unpaidList = [...(byStep.get("pay_booking") ?? []), ...(byStep.get("pay_final") ?? [])];
  const late = active.filter((p) => isOverdue(p.deadline, p.status));

  const items: ActionItem[] = [
    ...(founder
      ? [
          {
            count: q.paymentsToApprove,
            kind: "payment" as const,
            title: `${plural(q.paymentsToApprove, "payment request")} to approve`,
            detail: "Only you can approve. The customer gets the secure link straight after.",
            href: "/payments?status=awaiting_approval",
          },
          { count: q.refundsToApprove, kind: "payment" as const, title: `${plural(q.refundsToApprove, "refund")} to decide`, detail: "Read the reason before approving.", href: "/refunds" },
          { count: q.payoutsToApprove, kind: "people" as const, title: `staff ${plural(q.payoutsToApprove, "payout")} to approve`, detail: "Check the entries, approve, then record the transfer.", href: "/payouts?status=pending_review" },
        ]
      : []),
    { count: q.failedEvents, kind: "issue", title: `payment ${plural(q.failedEvents, "confirmation")} failed`, detail: "Open the payment ledger and check the record.", href: "/payments", tone: "danger" },
    { count: late.length, kind: "deadline", title: `${plural(late.length, "project")} past the deadline`, detail: "Talk to the developer and agree a new date.", href: "/projects?overdue=1", tone: "danger", preview: previewOf(late, payments) },
    ...MANAGER_STEPS.map((s) => stepItem(s.key)).filter((i): i is ActionItem => i !== null),
    {
      count: unpaidList.length,
      kind: "payment",
      title: `${plural(unpaidList.length, "customer hasn't", "customers haven't")} paid a payment link`,
      detail: "Ask the sales agent to remind them.",
      href: "/payments?status=created",
      tone: "info",
      preview: previewOf(unpaidList, payments),
    },
    ...(!founder
      ? [{ count: q.paymentsToApprove, kind: "info" as const, title: `${plural(q.paymentsToApprove, "payment request")} with the founder`, detail: "No action — waiting for founder approval.", href: "/payments?status=awaiting_approval", tone: "info" as const }]
      : []),
    { count: q.openIssues, kind: "issue", title: `payment ${plural(q.openIssues, "issue")} open`, detail: "A failed, partial or disputed payment needs a look.", href: "/issues" },
    { count: q.attributionReviews, kind: "people", title: `${plural(q.attributionReviews, "commission question")} to settle`, detail: "A customer came through more than one agent.", href: "/leads/attribution" },
    { count: q.newLeads, kind: "lead", title: `new ${plural(q.newLeads, "enquiry", "enquiries")}`, detail: "Make sure each one has an owner.", href: "/leads?status=new" },
    { count: q.followUps.length, kind: "deadline", title: `sales ${plural(q.followUps.length, "follow-up")} due`, detail: "Check the team is calling back.", href: "/leads?due=overdue" },
    { count: q.openTickets, kind: "support", title: `open support ${plural(q.openTickets, "request")}`, detail: "Reply to client questions and issues.", href: "/support" },
    { count: q.newCareerApplications, kind: "people", title: `new job ${plural(q.newCareerApplications, "applicant")}`, detail: "Review career applications.", href: "/careers/applications", tone: "info" },
  ];
  const stats: HeroStat[] = [
    { label: "Active projects", value: active.length, href: "/projects?status=active" },
    { label: "Customers to pay", value: unpaidList.length, href: "/payments?status=created", tone: "warning" },
    { label: "Ready to hand over", value: byStep.get("hand_over")?.length ?? 0, href: "/projects?status=ready_for_delivery", tone: "success" },
    { label: "Overdue", value: late.length, href: "/projects?overdue=1", tone: "danger" },
  ];
  return (
    <>
      <DashboardHero todo={items.filter((a) => a.count > 0 && a.tone !== "info").length} stats={stats} />
      <ActionList items={items} emptyText="All clear — no approvals, reviews or stuck projects right now." />
    </>
  );
}

async function ManagerPayments() {
  const { rows, payments } = await getOpenProjects("all", "activity");
  const stages = rows.filter((p) => p.status !== "draft" && payments[p.id]).map((p) => payments[p.id]);
  return <PaymentMix payments={stages} title="Payments across open projects" description="Where the money stands. Hover a colour for the number." />;
}

async function ManagerProjects({ user }: { user: CurrentUser }) {
  const { rows, payments } = await getOpenProjects("all", "activity");
  const active = rows.filter((p) => p.status !== "draft");
  return (
    <FlowProjectList
      title="Active projects"
      description="Projects waiting on you are shown first and highlighted."
      projects={myTurnFirst(active, payments, user.role).slice(0, 12)}
      payments={payments}
      role={user.role}
      emptyText="No active projects yet. New projects start as a request from sales or an online order."
      showPeople="both"
      allHref="/projects?status=active"
    />
  );
}

async function DeveloperWorkloadCard() {
  const workload: DeveloperLoad[] = await getDeveloperWorkload();
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <UsersRound className="size-4" /> Developer workload
        </CardTitle>
        <CardDescription>Who has room for the next project.</CardDescription>
      </CardHeader>
      <CardContent>
        {workload.length === 0 ? (
          <p className="py-5 text-center text-sm text-muted-foreground">No active developers.</p>
        ) : (
          <ul className="grid gap-3">
            {workload.map((d) => {
              const cap = d.capacity ?? 0;
              const used = d.active ?? 0;
              const pct = cap > 0 ? Math.min(100, (used / cap) * 100) : 0;
              return (
                <li key={d.id} className="grid gap-1.5 text-sm">
                  <div className="flex items-center justify-between gap-3">
                    <span className="truncate font-medium">{d.full_name}</span>
                    <span className={d.active === null ? "text-xs text-muted-foreground" : d.available ? "text-xs font-medium text-emerald-300" : "text-xs font-medium text-amber-300"}>
                      {d.active === null ? "—" : d.available ? "Has room" : "Full"}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="h-2 flex-1 overflow-hidden rounded-full bg-muted" aria-hidden>
                      <span className={`block h-full rounded-full ${d.available ? "bg-emerald-400" : "bg-amber-400"}`} style={{ width: `${pct}%` }} />
                    </span>
                    <span className="w-28 text-right text-xs text-muted-foreground tabular-nums">
                      {d.active === null ? "not available" : `${used} of ${cap || "?"} slots`}
                      {d.overdue ? ` · ${d.overdue} late` : ""}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
