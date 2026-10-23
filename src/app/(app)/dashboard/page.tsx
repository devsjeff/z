import type { Metadata } from "next";
import Link from "next/link";
import { BarChart3, CheckCircle2, Link2, Plus, UsersRound } from "lucide-react";
import { requireUser, type CurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { can, type Role } from "@/lib/domain/roles";
import type { ProjectStatus } from "@/lib/domain/project-status";
import { isMyTurn, JOURNEY_STAGES, journeyStageOf, nextStep, type PaymentStage } from "@/lib/domain/project-flow";
import { isOverdue } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { PageHeader } from "@/components/page-header";
import { getAppOrigin } from "@/lib/app-url";
import { developerProjectIds, getDeveloperWorkload, type DeveloperLoad } from "@/lib/queries/projects";
import { countJourney, loadPaymentStages } from "@/lib/queries/dashboard";
import { CopyTextButton } from "@/components/copy-text-button";
import { FollowUpsCard, loadDueFollowUps } from "@/components/leads/follow-ups-card";
import { EarningsSummaryCard, loadMyBalance } from "@/components/earnings/earnings-summary";
import { ActionList, FlowProjectList, JourneyStrip, type ActionItem, type FlowProject } from "@/components/dashboard/flow";

export const metadata: Metadata = { title: "Dashboard" };

type Supabase = Awaited<ReturnType<typeof createClient>>;

const FLOW_SELECT =
  "id, reference, status, deadline, progress_percent, last_activity_at, client:clients(business_name, category), developer:profiles!projects_developer_id_fkey(full_name), co_developer:profiles!projects_co_developer_id_fkey(full_name), sales:profiles!projects_sales_agent_id_fkey(full_name)";

const OPEN = "(completed,cancelled)";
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

export default async function DashboardPage({ searchParams }: PageProps<"/dashboard">) {
  const user = await requireUser();
  const { welcome } = await searchParams;
  const supabase = await createClient();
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
      {user.role === "sales" && <SalesDashboard supabase={supabase} user={user} />}
      {user.role === "developer" && <DeveloperDashboard supabase={supabase} user={user} />}
      {(user.role === "manager" || user.role === "founder") && <ManagerDashboard supabase={supabase} user={user} />}
    </div>
  );
}

/** Which projects a dashboard covers (RLS already limits each role; this mirrors it for "view as"). */
interface Scope {
  salesAgentId?: string;
  ids?: string[];
}

/** Up to 200 open projects plus their payment stages. */
async function openProjects(supabase: Supabase, scope: Scope, order: "updated" | "deadline" | "activity") {
  let q = supabase.from("projects").select(FLOW_SELECT).not("status", "in", OPEN);
  if (scope.salesAgentId) q = q.eq("sales_agent_id", scope.salesAgentId);
  if (scope.ids) q = q.in("id", scope.ids);
  q =
    order === "deadline"
      ? q.order("deadline", { ascending: true, nullsFirst: false })
      : q.order(order === "activity" ? "last_activity_at" : "updated_at", { ascending: false });
  const { data } = await q.limit(200);
  const rows = (data ?? []) as unknown as FlowProject[];
  const payments = await loadPaymentStages(supabase, rows.map((r) => r.id));
  return { rows, payments };
}

async function journeyRows(supabase: Supabase, scope: Scope) {
  let q = supabase.from("projects").select("status, completed_at").neq("status", "cancelled");
  if (scope.salesAgentId) q = q.eq("sales_agent_id", scope.salesAgentId);
  if (scope.ids) q = q.in("id", scope.ids);
  const { data } = await q.limit(2000);
  return (data ?? []) as { status: ProjectStatus; completed_at: string | null }[];
}

/** Your-turn projects first, then the rest in their original order. */
function myTurnFirst(rows: FlowProject[], payments: Record<string, PaymentStage>, role: Role) {
  const mine = (p: FlowProject) => isMyTurn(nextStep(p.status, payments[p.id] ?? null), role);
  return [...rows.filter(mine), ...rows.filter((p) => !mine(p))];
}

function countWhere(rows: FlowProject[], payments: Record<string, PaymentStage>, pred: (p: FlowProject, stage: PaymentStage | null) => boolean) {
  return rows.filter((p) => pred(p, payments[p.id] ?? null)).length;
}

/* ------------------------------------------------------------------ sales */

async function SalesDashboard({ supabase, user }: { supabase: Supabase; user: CurrentUser }) {
  const mine: Scope = { salesAgentId: user.id };
  const myLeads = () => supabase.from("leads").select("id", { count: "exact", head: true }).eq("assigned_to", user.id);
  const [{ rows, payments }, journey, profile, referred, followUps, balance, newEnquiries, contacted, qualified, quotesSent, won] = await Promise.all([
    openProjects(supabase, mine, "updated"),
    journeyRows(supabase, mine),
    supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
    count(supabase.from("leads").select("id", { count: "exact", head: true }).eq("referred_by", user.id)),
    loadDueFollowUps(supabase, user.id),
    loadMyBalance(supabase, user.id),
    count(myLeads().eq("status", "new")),
    count(myLeads().eq("status", "contacted")),
    count(myLeads().eq("status", "qualified")),
    count(myLeads().eq("status", "quote_sent")),
    count(myLeads().eq("status", "won")),
  ]);
  const code = (profile.data as { referral_code?: string | null } | null)?.referral_code ?? null;
  const referralLink = code ? `${await getAppOrigin()}/?ref=${code}` : null;

  const drafts = rows.filter((p) => p.status === "draft").length;
  const unpaidLinks = countWhere(rows, payments, (_, s) => s === "link_sent");
  const withFounder = countWhere(rows, payments, (_, s) => s === "awaiting_approval");
  const actions: ActionItem[] = [
    { count: drafts, title: `${plural(drafts, "request")} to finish and submit`, detail: "Managers cannot start until you submit.", href: "/projects?status=draft" },
    {
      count: unpaidLinks,
      title: `${plural(unpaidLinks, "customer has", "customers have")} a payment link but ${unpaidLinks === 1 ? "hasn't" : "haven't"} paid`,
      detail: "Remind them — work waits until the payment is confirmed. Only pay through the official link.",
      href: "/projects?status=active",
    },
    { count: newEnquiries, title: `new ${plural(newEnquiries, "enquiry", "enquiries")} to call`, detail: "Call or WhatsApp, then update the status.", href: "/leads?status=new&owner=me" },
    { count: followUps.length, title: `${plural(followUps.length, "follow-up")} due today or overdue`, detail: "Open the enquiry and record the next contact.", href: "/leads?due=overdue&owner=me" },
    { count: quotesSent, title: `${plural(quotesSent, "quote")} waiting for the customer's answer`, detail: "Check in if they have questions.", href: "/leads?status=quote_sent&owner=me", tone: "info" },
    { count: withFounder, title: `${plural(withFounder, "payment request")} waiting for founder approval`, detail: "No action for you — the customer gets the link once approved.", href: "/projects?status=active", tone: "info" },
  ];

  return (
    <>
      <ActionList items={actions} emptyText="Nothing needs you right now. New enquiries and payment updates will appear here." />
      <JourneyStrip counts={countJourney(journey)} title="Where your projects are" />
      <FlowProjectList
        title="Your clients"
        description="Payment shows whether the customer has paid. “Next” says who has to act."
        projects={myTurnFirst(rows, payments, "sales").slice(0, 12)}
        payments={payments}
        role="sales"
        emptyText="You haven't created any requests yet."
      />
      <Card>
        <CardHeader>
          <CardTitle>Your enquiries</CardTitle>
          <CardDescription>From first call to a won project.</CardDescription>
        </CardHeader>
        <CardContent>
          <ol className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            {[
              ["New", newEnquiries, "new"],
              ["Contacted", contacted, "contacted"],
              ["Qualified", qualified, "qualified"],
              ["Quote sent", quotesSent, "quote_sent"],
              ["Won", won, "won"],
            ].map(([label, value, status]) => (
              <li key={status as string}>
                <Link href={`/leads?status=${status}&owner=me`} className="block rounded-xl border p-3 hover:border-primary/40 hover:bg-muted/30">
                  <span className="block text-xs text-muted-foreground">{label}</span>
                  <span className="text-xl font-semibold tabular-nums">{value}</span>
                </Link>
              </li>
            ))}
          </ol>
        </CardContent>
      </Card>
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

async function DeveloperDashboard({ supabase, user }: { supabase: Supabase; user: CurrentUser }) {
  const ids = await developerProjectIds(user.id);
  const mine: Scope = { ids };
  const [{ rows, payments }, journey, issues, balance] = await Promise.all([
    openProjects(supabase, mine, "deadline"),
    journeyRows(supabase, mine),
    count(supabase.from("payment_issues").select("id", { count: "exact", head: true }).not("status", "in", "(resolved,closed)")),
    loadMyBalance(supabase, user.id),
  ]);
  const work = rows.filter((p) => p.status !== "delivered" && p.status !== "draft");
  const step = (p: FlowProject) => nextStep(p.status, payments[p.id] ?? null).key;
  const changes = work.filter((p) => step(p) === "make_changes").length;
  const ready = work.filter((p) => step(p) === "start_building").length;
  const late = work.filter((p) => isOverdue(p.deadline, p.status)).length;
  const waiting = work.filter((p) => p.status === "assigned" && step(p) !== "start_building").length;
  const hasEarnings = balance && balance.ready + balance.on_hold + balance.in_payout + balance.paid !== 0;

  const actions: ActionItem[] = [
    { count: late, title: `${plural(late, "project")} past the deadline`, detail: "Share progress or tell your manager what is blocking you.", href: "/projects?overdue=1", tone: "danger" },
    { count: changes, title: `${plural(changes, "project needs", "projects need")} changes`, detail: "Read the revision note on the project, update, and send for review.", href: "/projects?status=revision_requested" },
    { count: ready, title: `${plural(ready, "project")} ready to start`, detail: "The booking payment is confirmed — press “Start work”.", href: "/projects?status=assigned" },
    { count: issues, title: `open payment ${plural(issues, "issue")}`, detail: "Check the technical side of a failed payment.", href: "/issues" },
    { count: waiting, title: `${plural(waiting, "project")} waiting for the customer's booking payment`, detail: "No action yet — you'll be notified when you can start.", href: "/projects?status=assigned", tone: "info" },
  ];

  return (
    <>
      <ActionList items={actions} emptyText="Nothing urgent. Keep building and update progress on each project." />
      <FlowProjectList
        title="Your work, by deadline"
        description="Open a project for the brief, files, and where to share preview links."
        projects={myTurnFirst(work, payments, "developer").slice(0, 15)}
        payments={payments}
        role="developer"
        emptyText="Nothing assigned right now. New assignments appear here and in your notifications."
        showPeople="none"
      />
      <JourneyStrip counts={countJourney(journey)} title="Where your projects are" description="You build in step 3. Step 4 is the manager's review; changes come back to you." />
      {hasEarnings && <EarningsSummaryCard balance={balance} />}
    </>
  );
}

/* ------------------------------------------------------------------ manager / founder */

/** Where to send a manager for a group of projects with the same next step. */
function groupHref(projects: FlowProject[]): string {
  const statuses = [...new Set(projects.map((p) => p.status))];
  if (statuses.length === 1) return `/projects?status=${statuses[0]}`;
  const stages = [...new Set(statuses.map(journeyStageOf))];
  return stages.length === 1 && stages[0] ? `/projects?stage=${stages[0]}` : "/projects?status=active";
}

const MANAGER_STEPS: { key: string; title: (n: number) => string; detail: string; tone?: ActionItem["tone"] }[] = [
  { key: "check_requirements", title: (n) => `${plural(n, "new request")} to check`, detail: "Read the brief, then approve it or send it back to sales." },
  { key: "confirm_price", title: (n) => `${plural(n, "project needs", "projects need")} an agreed price`, detail: "Add the written total so the booking payment can be requested." },
  { key: "request_booking", title: (n) => `booking ${plural(n, "payment")} to request`, detail: "Request it from the project page; the founder approves the link." },
  { key: "assign_developer", title: (n) => `${plural(n, "project")} ready for a developer`, detail: "Booking is paid. Assign someone with room (see workload)." },
  { key: "review_preview", title: (n) => `${plural(n, "preview")} to review`, detail: "Approve it or request changes from the developer." },
  { key: "request_final", title: (n) => `final ${plural(n, "payment")} to request`, detail: "Preview approved — request the balance before handover." },
  { key: "hand_over", title: (n) => `${plural(n, "project")} paid and ready to hand over`, detail: "Fully paid. Share the live site and mark it delivered." },
  { key: "mark_complete", title: (n) => `delivered ${plural(n, "project")} to close`, detail: "Mark complete once the client is happy." },
  { key: "resume", title: (n) => `${plural(n, "project")} on hold`, detail: "Resume when the blocker is gone.", tone: "info" },
];

async function ManagerDashboard({ supabase, user }: { supabase: Supabase; user: CurrentUser }) {
  const founder = user.role === "founder";
  const all: Scope = {};
  const [
    { rows, payments },
    journey,
    paymentsToApprove,
    refundsToApprove,
    payoutsToApprove,
    openIssues,
    failedEvents,
    attributionReviews,
    newLeads,
    openTickets,
    followUps,
    newCareerApplications,
    workload,
  ] = await Promise.all([
    openProjects(supabase, all, "activity"),
    journeyRows(supabase, all),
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
    getDeveloperWorkload(),
  ]);

  // Project to-dos are derived from each project's next step, so the list
  // always matches the "Next" column below.
  const active = rows.filter((p) => p.status !== "draft");
  const byStep = new Map<string, FlowProject[]>();
  for (const p of active) {
    const key = nextStep(p.status, payments[p.id] ?? null).key;
    byStep.set(key, [...(byStep.get(key) ?? []), p]);
  }
  const stepItem = (key: string): ActionItem | null => {
    const def = MANAGER_STEPS.find((s) => s.key === key);
    const list = byStep.get(key) ?? [];
    return def && list.length ? { count: list.length, title: def.title(list.length), detail: def.detail, href: groupHref(list), tone: def.tone } : null;
  };
  const unpaid = (byStep.get("pay_booking")?.length ?? 0) + (byStep.get("pay_final")?.length ?? 0);
  const late = active.filter((p) => isOverdue(p.deadline, p.status)).length;

  const founderItems: ActionItem[] = founder
    ? [
        { count: paymentsToApprove, title: `${plural(paymentsToApprove, "payment request")} to approve`, detail: "Only you can approve. The customer gets the secure link straight after.", href: "/payments?status=awaiting_approval" },
        { count: refundsToApprove, title: `${plural(refundsToApprove, "refund")} to decide`, detail: "Read the reason before approving.", href: "/refunds" },
        { count: payoutsToApprove, title: `staff ${plural(payoutsToApprove, "payout")} to approve`, detail: "Check the entries, approve, then record the transfer.", href: "/payouts?status=pending_review" },
      ]
    : [];
  const items: ActionItem[] = [
    ...founderItems,
    { count: failedEvents, title: `payment ${plural(failedEvents, "confirmation")} failed`, detail: "Open the payment ledger and check the record.", href: "/payments", tone: "danger" },
    { count: late, title: `${plural(late, "project")} past the deadline`, detail: "Talk to the developer and agree a new date.", href: "/projects?overdue=1", tone: "danger" },
    ...MANAGER_STEPS.map((s) => stepItem(s.key)).filter((i): i is ActionItem => i !== null),
    { count: unpaid, title: `${plural(unpaid, "customer hasn't", "customers haven't")} paid a payment link`, detail: "Ask the sales agent to remind them.", href: "/payments?status=created", tone: "info" },
    ...(!founder
      ? [{ count: paymentsToApprove, title: `${plural(paymentsToApprove, "payment request")} with the founder`, detail: "No action — waiting for founder approval.", href: "/payments?status=awaiting_approval", tone: "info" as const }]
      : []),
    { count: openIssues, title: `payment ${plural(openIssues, "issue")} open`, detail: "A failed, partial or disputed payment needs a look.", href: "/issues" },
    { count: attributionReviews, title: `${plural(attributionReviews, "commission question")} to settle`, detail: "A customer came through more than one agent.", href: "/leads/attribution" },
    { count: newLeads, title: `new ${plural(newLeads, "enquiry", "enquiries")}`, detail: "Make sure each one has an owner.", href: "/leads?status=new" },
    { count: followUps.length, title: `sales ${plural(followUps.length, "follow-up")} due`, detail: "Check the team is calling back.", href: "/leads?due=overdue" },
    { count: openTickets, title: `open support ${plural(openTickets, "request")}`, detail: "Reply to client questions and issues.", href: "/support" },
    { count: newCareerApplications, title: `new job ${plural(newCareerApplications, "applicant")}`, detail: "Review career applications.", href: "/careers/applications", tone: "info" },
  ];

  return (
    <>
      <ActionList items={items} emptyText="All clear — no approvals, reviews or stuck projects right now." />
      <JourneyStrip counts={countJourney(journey)} title="Where every project is" />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(280px,0.7fr)]">
        <FlowProjectList
          title="Active projects"
          description="Projects waiting on you are shown first and highlighted."
          projects={myTurnFirst(active, payments, user.role).slice(0, 12)}
          payments={payments}
          role={user.role}
          emptyText="No active projects yet."
          showPeople="both"
          allHref="/projects?status=active"
        />
        <DeveloperWorkloadCard workload={workload} />
      </div>
      {rows.length === 0 && journey.length === 0 && (
        <p className="text-sm text-muted-foreground">
          New projects start as a request from sales (or an online order). Steps: {JOURNEY_STAGES.map((s) => s.label).join(" → ")}.
        </p>
      )}
    </>
  );
}

function DeveloperWorkloadCard({ workload }: { workload: DeveloperLoad[] }) {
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
          <ul className="divide-y">
            {workload.map((d) => (
              <li key={d.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                <div className="min-w-0">
                  <p className="truncate font-medium">{d.full_name}</p>
                  <p className="text-xs text-muted-foreground">
                    {d.active === null ? "Workload not available" : `${d.active} of ${d.capacity ?? "?"} slots used`}
                    {d.overdue ? ` · ${d.overdue} late` : ""}
                  </p>
                </div>
                <span
                  className={
                    d.active === null
                      ? "text-xs text-muted-foreground"
                      : d.available
                        ? "text-xs font-medium text-emerald-700 dark:text-emerald-300"
                        : "text-xs font-medium text-amber-700 dark:text-amber-300"
                  }
                >
                  {d.active === null ? "—" : d.available ? "Has room" : "Full"}
                </span>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
