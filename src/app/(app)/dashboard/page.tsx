import type { Metadata } from "next";
import { cache, Suspense } from "react";
import {
  BadgeIndianRupee,
  BellRing,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  FolderKanban,
  Hammer,
  HandCoins,
  GraduationCap,
  Headset,
  Inbox,
  LayoutTemplate,
  Link2,
  MapPinned,
  ListChecks,
  NotebookPen,
  PhoneCall,
  Rocket,
  ShieldCheck,
  Undo2,
  UserPlus,
  UserX,
  UsersRound,
  Wrench,
} from "lucide-react";
import { requireUser, type CurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import type { Role } from "@/lib/domain/roles";
import { STATUS_LABELS } from "@/lib/domain/project-status";
import { isMyTurn, journeyStageOf, nextStep, type PaymentStage } from "@/lib/domain/project-flow";
import { isOverdue } from "@/lib/format";
import { DEVELOPER_QUICK_TODOS, TASK_AUDIENCE_LABELS, type TaskAudience } from "@/lib/domain/workspace";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { getDeveloperWorkload, type DeveloperLoad } from "@/lib/queries/projects";
import { getJourneyCounts, getOpenProjects, loadPaymentStages, type DashboardProject, type DashboardScope } from "@/lib/queries/dashboard";
import { getCallList, getMyAnnouncements, getMyBadges, getMyNotes, getMyTasks, getTeamActivity, getTeamTasks, todayInIndia } from "@/lib/queries/workspace";
import { loadDueFollowUps } from "@/components/leads/follow-ups-card";
import { EarningsSummaryCard, loadMyBalance } from "@/components/earnings/earnings-summary";
import { ActionList, FlowProjectList, JourneyStrip, PaymentMix, SectionSkeleton, type ActionItem } from "@/components/dashboard/flow";
import type { QuickViewEntry } from "@/components/dashboard/quick-view";
import { BigTiles, Greeting, HeroActions, PeopleSearch, QuickActions, SectionTitle, type Tile } from "@/components/workspace/blocks";
import { AnnouncementStrip } from "@/components/workspace/announcements";
import { TaskList } from "@/components/workspace/task-list";
import { MyNotes } from "@/components/workspace/notes";
import { CallList } from "@/components/workspace/call-list";
import { ShareLinkCard } from "@/components/workspace/sales-kit";
import { ClientTracker, type TrackedClient } from "@/components/workspace/client-tracker";
import { getSalesKit } from "@/lib/queries/sales-kit";
import { DashboardActionCenter, type DashboardAction } from "@/components/dashboard/action-center";
import { getAppOrigin } from "@/lib/app-url";
import { bookingRuleDescription, bookingRuleOf, zepPayPage } from "@/lib/domain/payments";
import { bookingShareMessage, bookingWhatsAppUrl } from "@/lib/domain/sales-kit";
import { formatMoney } from "@/lib/domain/money";
import { AnnouncementComposer, ProjectNoteComposer, TaskComposer, type PersonOption } from "@/components/workspace/composers";
import { QuietStaffList } from "@/components/workspace/team-activity";
import { DailyCheckCard } from "@/components/dashboard/daily-check";
import { getDailyCheck } from "@/lib/queries/daily-check";
import { ShareDesigns } from "@/components/workspace/share-designs";

export const metadata: Metadata = { title: "Dashboard" };

const plural = (n: number, one: string, many = `${one}s`) => (n === 1 ? one : many);

async function count(q: PromiseLike<{ count: number | null }>) {
  return (await q).count ?? 0;
}

/**
 * Every dashboard follows the same order: greeting → announcements → big
 * numbers → big buttons → the main work list. Less urgent detail (charts,
 * full project lists) sits at the bottom. Sections stream in separately.
 */
export default async function DashboardPage({ searchParams }: PageProps<"/dashboard">) {
  const user = await requireUser();
  const { welcome } = await searchParams;

  return (
    <div className="grid gap-8">
      {welcome && (
        <Alert>
          <CheckCircle2 />
          <AlertDescription>Your password is set. Welcome! Tap the Help button whenever you are unsure.</AlertDescription>
        </Alert>
      )}
      {user.role === "sales" && <SalesDashboard user={user} />}
      {user.role === "developer" && <DeveloperDashboard user={user} />}
      {(user.role === "manager" || user.role === "founder") && <ManagerDashboard user={user} />}
    </div>
  );
}

/* ------------------------------------------------------------------ shared */

const firstName = (user: CurrentUser) => user.fullName.split(" ")[0];

function TilesSkeleton({ n = 4 }: { n?: number }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4" aria-busy="true" aria-label="Loading">
      {Array.from({ length: n }).map((_, i) => (
        <div key={i} className="h-32 animate-pulse rounded-2xl border-2 bg-muted/40" />
      ))}
    </div>
  );
}

async function Announcements() {
  return <AnnouncementStrip items={await getMyAnnouncements()} />;
}

async function MyTasksSection({ emptyText }: { emptyText?: string }) {
  const tasks = await getMyTasks();
  return <TaskList tasks={tasks} today={todayInIndia()} emptyText={emptyText} />;
}

async function MyNotesSection({ user, quick }: { user: CurrentUser; quick?: readonly string[] }) {
  const notes = await getMyNotes(user.id);
  if (notes === null) return <p className="text-sm text-muted-foreground">Notes need the latest database update.</p>;
  return <MyNotes notes={notes} quick={quick} />;
}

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

function SalesDashboard({ user }: { user: CurrentUser }) {
  return (
    <>
      <Greeting name={firstName(user)} line="Find a customer, register them, call, and tap what happened. · ग्राहक ढूँढें, रजिस्टर करें, कॉल करें।" />
      <HeroActions
        actions={[
          { label: "Find customer", hi: "ग्राहक ढूँढें", hint: "Opens Google Maps for any business type", href: "/find-clients", icon: MapPinned, primary: true },
          { label: "Register customer", hi: "ग्राहक रजिस्टर करें", hint: "Only name and phone are needed", href: "/register", icon: UserPlus },
        ]}
      />
      <QuickActions
        actions={[
          { label: "Website order", href: "/templates?startProject=1", icon: LayoutTemplate },
          { label: "My customers", href: "/leads?status=all&owner=me", icon: Inbox },
          { label: "Sales training", href: "/training", icon: GraduationCap },
          { label: "My earnings", href: "/earnings", icon: HandCoins },
        ]}
      />
      <Suspense fallback={null}>
        <Announcements />
      </Suspense>
      <Suspense fallback={<SectionSkeleton rows={2} />}>
        <SalesActionCenter user={user} />
      </Suspense>
      <section className="grid gap-4">
        <Suspense fallback={<SectionSkeleton rows={3} tall />}>
          <SalesCalls user={user} />
        </Suspense>
      </section>
      <Suspense fallback={<TilesSkeleton n={3} />}>
        <SalesTiles userId={user.id} />
      </Suspense>
      <section className="grid content-start gap-4">
        <Suspense fallback={<SectionSkeleton rows={3} />}>
          <SalesClientTrack userId={user.id} />
        </Suspense>
      </section>
      <section className="grid content-start gap-4">
        <SectionTitle icon={ListChecks} title="Tasks from your manager" href="/tasks" />
        <Suspense fallback={<SectionSkeleton rows={2} />}>
          <MyTasksSection emptyText="No tasks from your manager right now." />
        </Suspense>
      </section>
      <Suspense fallback={null}>
        <SalesMoney user={user} />
      </Suspense>
      <div className="flex justify-center">
        <ShareDesigns />
      </div>
    </>
  );
}

/** Live, actionable reminders for Sales. The only saved state is the browser-local welcome guide. */
async function SalesActionCenter({ user }: { user: CurrentUser }) {
  const supabase = await createClient();
  const [calls, tasks, projectResult, payoutResult] = await Promise.all([
    getCallList(user.id),
    getMyTasks(),
    supabase
      .from("projects")
      .select("id, reference, status, quote_amount, booking_rule, client:clients(contact_name, business_name, phone)")
      .eq("sales_agent_id", user.id)
      .not("status", "in", "(completed,cancelled)")
      .order("updated_at", { ascending: false })
      .limit(40),
    supabase.from("payout_accounts").select("upi_id").eq("profile_id", user.id).maybeSingle(),
  ]);

  type ProjectRow = {
    id: string;
    reference: string;
    status: string;
    quote_amount: number | null;
    booking_rule: number;
    client: { contact_name: string | null; business_name: string; phone: string | null } | null;
  };
  const projects = (projectResult.data ?? []) as unknown as ProjectRow[];
  const payments = await loadPaymentStages(supabase, projects.map((project) => project.id));
  const dueProjects = projects.filter((project) => payments[project.id] === "link_sent").slice(0, 4);
  const actions: DashboardAction[] = [];

  if (dueProjects.length) {
    const origin = await getAppOrigin().catch(() => "");
    const linkResults = await Promise.all(
      dueProjects.map(async (project) => {
        const { data } = await supabase.rpc("get_project_payment_summaries", { p_project_id: project.id });
        const rows = (data ?? []) as { id: string; kind: string; payment_link_url: string | null; amount?: number; currency?: string }[];
        const payment = rows.find((row) => row.payment_link_url);
        return { project, payment };
      }),
    );

    for (const { project, payment } of linkResults) {
      const business = project.client?.business_name || project.reference;
      const payUrl = payment && origin ? zepPayPage(origin, payment.id) : null;
      const phone = project.client?.phone?.trim() ?? "";
      const finalPayment = payment?.kind === "final";
      const bookingRule = bookingRuleOf({ booking_rule: project.booking_rule });
      const paymentAmount = payment?.amount;
      const paymentCurrency = payment?.currency;
      const amountIsValid = typeof paymentAmount === "number"
        && Number.isSafeInteger(paymentAmount)
        && paymentAmount > 0
        && typeof paymentCurrency === "string"
        && paymentCurrency.length === 3;
      const projectTotal = project.quote_amount;
      const totalIsValid = typeof projectTotal === "number" && Number.isSafeInteger(projectTotal) && projectTotal > 0;
      const message = payUrl && amountIsValid && (finalPayment || totalIsValid)
        ? bookingShareMessage({
            businessName: business,
            amount: formatMoney(paymentAmount, paymentCurrency),
            total: totalIsValid ? formatMoney(projectTotal) : undefined,
            remaining: payment?.kind === "advance" && totalIsValid
              ? formatMoney(Math.max(0, projectTotal - paymentAmount))
              : undefined,
            kind: payment?.kind === "advance" || payment?.kind === "final" || payment?.kind === "milestone" ? payment.kind : "other",
            bookingRule,
            url: payUrl,
          })
        : null;
      const canWhatsApp = Boolean(phone.replace(/\D/g, "").length >= 10 && message);
      actions.push({
        id: `payment:${project.id}`,
        kind: "payment",
        title: `${finalPayment ? "Final payment due" : "Booking payment due"} · ${business}`,
        detail: payUrl
          ? amountIsValid
            ? finalPayment
              ? `Exact final balance due: ${formatMoney(paymentAmount, paymentCurrency)}. Share the ZEP link so handover can proceed after payment is confirmed.`
              : `${bookingRuleDescription(bookingRule)}: ${formatMoney(paymentAmount, paymentCurrency)}. The final balance is the exact remainder.`
            : "The payment amount is unavailable. Open the project and ask a manager to check it before sharing."
          : "The link needs checking before you contact the customer. Never send a personal payment link.",
        href: canWhatsApp && message ? bookingWhatsAppUrl(phone, message) : `/projects/${project.id}`,
        buttonLabel: canWhatsApp ? "Share payment link on WhatsApp" : payUrl ? "Open project to check amount" : "Check payment link",
        external: canWhatsApp,
        copyText: canWhatsApp ? payUrl ?? undefined : undefined,
      });
    }
  }

  if (calls && calls.due.length > 0) {
    actions.push({
      id: "calls:due",
      kind: "call",
      title: `${calls.due.length} ${calls.due.length === 1 ? "customer" : "customers"} to call`,
      detail: "Call them, then tap what happened. Your call list updates from that result.",
      href: "/calls",
      buttonLabel: "Open calls",
    });
  } else if (calls && calls.callsToday === 0) {
    actions.push({
      id: "calls:start",
      kind: "call",
      title: "No call logged today yet",
      detail: "Find one customer, register them, call, then tap what happened.",
      href: "/find-clients",
      buttonLabel: "Find customer",
    });
  }

  const openTasks = tasks.filter((task) => !task.done);
  if (openTasks.length) {
    actions.push({
      id: "tasks:open",
      kind: "task",
      title: `${openTasks.length} ${openTasks.length === 1 ? "task" : "tasks"} from your manager`,
      detail: openTasks[0].title,
      href: "/tasks",
      buttonLabel: "See my tasks",
    });
  }

  if (!payoutResult.error && !payoutResult.data?.upi_id) {
    actions.push({
      id: "upi:add",
      kind: "upi",
      title: "Add your UPI ID for payouts",
      detail: "Add it in Settings. Your earnings remain recorded while it is checked.",
      href: "/settings#payout-details",
      buttonLabel: "Add UPI ID",
    });
  }

  const ordered = [
    ...actions.filter((action) => action.kind === "payment"),
    ...actions.filter((action) => action.kind === "call"),
    ...actions.filter((action) => action.kind === "task"),
    ...actions.filter((action) => action.kind === "upi"),
  ].slice(0, 4);

  return <DashboardActionCenter role="sales" userId={user.id} actions={ordered} />;
}

async function SalesTiles({ userId }: { userId: string }) {
  const [badges, leads, projects] = await Promise.all([
    getMyBadges(),
    salesLeadCounts(userId),
    getOpenProjects(`sales:${userId}`, "updated"),
  ]);
  const paymentDue = projects.rows.filter((project) => projects.payments[project.id] === "link_sent").length;
  const tiles: Tile[] = [
    { label: "Calls to make", count: badges.calls_due ?? 0, href: "/calls", icon: PhoneCall, tone: "red", hint: "Due today or late" },
    { label: "Interested", count: leads.qualified, href: "/leads?status=qualified&owner=me", icon: CheckCircle2, tone: "green", hint: "Want to hear more" },
    { label: "Payment link due", count: paymentDue, href: "/leads?owner=me", icon: HandCoins, tone: "amber", hint: "Open the client record to share it" },
  ];
  return <BigTiles tiles={tiles} className="xl:grid-cols-3" />;
}

async function SalesCalls({ user }: { user: CurrentUser }) {
  const [data, kit] = await Promise.all([getCallList(user.id), getSalesKit(user.id)]);
  return (
    <>
      <SectionTitle icon={PhoneCall} title="Today's calls" count={data?.due.length ?? 0} href="/calls" hint="Call, then tap what happened. The customer moves on automatically." />
      {data === null ? (
        <p className="text-sm text-muted-foreground">The call list needs the latest database update.</p>
      ) : (
        <CallList leads={data.due} callsToday={data.callsToday} later={data.later} limit={4} me={firstName(user)} shareLink={kit.designsLink} />
      )}
    </>
  );
}

async function SalesMoney({ user }: { user: CurrentUser }) {
  const supabase = await createClient();
  const [balance, kit, referred] = await Promise.all([
    loadMyBalance(supabase, user.id),
    getSalesKit(user.id),
    count(supabase.from("leads").select("id", { count: "exact", head: true }).eq("referred_by", user.id)),
  ]);
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      {balance && <EarningsSummaryCard balance={balance} />}
      {kit.designsLink && (
        <Card className="border-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-xl font-black">
              <Link2 className="size-5 text-primary" /> My customer link
            </CardTitle>
            <CardDescription>Send it to customers. Anyone who registers through it is yours. Customers never see anything about commission.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3">
            <ShareLinkCard link={kit.designsLink} me={firstName(user)} />
            <p className="text-sm">
              Customers from your link: <strong className="text-lg">{referred}</strong>
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

async function SalesClientTrack({ userId }: { userId: string }) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("projects")
    .select("id, reference, status, package_name, quote_amount, client:clients(business_name), developer:profiles!projects_developer_id_fkey(full_name)")
    .eq("sales_agent_id", userId)
    .not("status", "in", "(completed,cancelled)")
    .order("updated_at", { ascending: false })
    .limit(12);
  type SalesProject = {
    id: string;
    reference: string;
    status: DashboardProject["status"];
    package_name: string | null;
    quote_amount: number | null;
    client: { business_name: string | null } | null;
    developer: { full_name: string } | null;
  };
  const rows = (data ?? []) as unknown as SalesProject[];
  const [paymentStages, leadRows] = await Promise.all([
    loadPaymentStages(supabase, rows.map((p) => p.id)),
    rows.length ? supabase.from("leads").select("id, project_id").in("project_id", rows.map((project) => project.id)) : Promise.resolve({ data: [] }),
  ]);
  const leadByProject = new Map((leadRows.data ?? []).map((lead) => [lead.project_id, lead.id]));
  const clients: TrackedClient[] = rows.map((p) => ({
    id: p.id,
    href: leadByProject.has(p.id) ? `/leads/${leadByProject.get(p.id)}` : "/leads?owner=me",
    reference: p.reference,
    business: p.client?.business_name || p.reference,
    status: p.status,
    paymentStage: paymentStages[p.id] ?? null,
    packageName: p.package_name,
    price: p.quote_amount,
    developer: p.developer?.full_name ?? null,
  }));
  return (
    <>
      <SectionTitle icon={FolderKanban} title="My clients and website progress" count={clients.length} hint="See booking payment, developer assignment, preview review and final payment." />
      <ClientTracker clients={clients} />
    </>
  );
}

/* ------------------------------------------------------------------ developer */

function DeveloperDashboard({ user }: { user: CurrentUser }) {
  const scope: DashboardScope = `dev:${user.id}`;
  return (
    <>
      <Greeting name={firstName(user)} line="Your projects, the changes to make, and quick notes." />
      <Suspense fallback={null}>
        <Announcements />
      </Suspense>
      <Suspense fallback={<TilesSkeleton n={5} />}>
        <DeveloperTiles scope={scope} />
      </Suspense>
      <QuickActions
        actions={[
          { label: "My work", href: "/projects?status=active", icon: Hammer, primary: true },
          { label: "My tasks", href: "/tasks", icon: ListChecks },
          { label: "Designs", href: "/templates", icon: LayoutTemplate },
          { label: "Help", href: "/help", icon: Headset },
        ]}
      />
      <Suspense fallback={<SectionSkeleton rows={4} />}>
        <DeveloperProjects scope={scope} />
      </Suspense>
      <div className="grid gap-8 lg:grid-cols-2">
        <section className="grid content-start gap-4">
          <SectionTitle icon={ListChecks} title="Tasks for me" href="/tasks" />
          <Suspense fallback={<SectionSkeleton rows={2} />}>
            <MyTasksSection emptyText="No tasks from your manager right now." />
          </Suspense>
        </section>
        <section className="grid content-start gap-4">
          <SectionTitle icon={NotebookPen} title="Note on a project" hint="Progress or a problem. Your manager sees it on the project." />
          <Suspense fallback={<SectionSkeleton rows={2} />}>
            <DeveloperProjectNote scope={scope} />
          </Suspense>
        </section>
      </div>
      <section className="grid gap-4">
        <SectionTitle icon={NotebookPen} title="My to-do list" hint="Only you see this. Up to 50 open items." />
        <Suspense fallback={<SectionSkeleton rows={2} />}>
          <MyNotesSection user={user} quick={DEVELOPER_QUICK_TODOS} />
        </Suspense>
      </section>
      <Suspense fallback={<SectionSkeleton rows={2} tall />}>
        <JourneySection scope={scope} title="Where your projects are" description="You build in step 3. Step 4 is the manager's review; changes come back to you." />
      </Suspense>
      <Suspense fallback={null}>
        <DeveloperEarnings user={user} />
      </Suspense>
    </>
  );
}

async function DeveloperTiles({ scope }: { scope: DashboardScope }) {
  const [{ rows, payments }, badges] = await Promise.all([getOpenProjects(scope, "deadline"), getMyBadges()]);
  const work = rows.filter((p) => p.status !== "delivered" && p.status !== "draft");
  const step = (p: DashboardProject) => nextStep(p.status, payments[p.id] ?? null).key;
  const tiles: Tile[] = [
    { label: "Changes asked", count: work.filter((p) => step(p) === "make_changes").length, href: "/projects?status=revision_requested", icon: Wrench, tone: "red", hint: "Fix and send back" },
    { label: "Late", count: work.filter((p) => isOverdue(p.deadline, p.status)).length, href: "/projects?overdue=1", icon: CalendarClock, tone: "red", hint: "Past the deadline" },
    { label: "Ready to start", count: work.filter((p) => step(p) === "start_building").length, href: "/projects?status=assigned", icon: Rocket, tone: "green", hint: "Booking is paid" },
    { label: "My tasks", count: badges.tasks ?? 0, href: "/tasks", icon: ListChecks, tone: "violet" },
    { label: "Active work", count: work.length, href: "/projects?status=active", icon: Hammer, tone: "blue" },
  ];
  return <BigTiles tiles={tiles} className="xl:grid-cols-5" />;
}

async function DeveloperProjects({ scope }: { scope: DashboardScope }) {
  const { rows, payments } = await getOpenProjects(scope, "deadline");
  const work = rows.filter((p) => p.status !== "delivered" && p.status !== "draft");
  return (
    <FlowProjectList
      title="My work, by deadline"
      description="Open a project for the brief, files, and where to share preview links."
      projects={myTurnFirst(work, payments, "developer").slice(0, 15)}
      payments={payments}
      role="developer"
      emptyText="Nothing assigned right now. New work appears here and in your notifications."
      showPeople="none"
    />
  );
}

async function DeveloperProjectNote({ scope }: { scope: DashboardScope }) {
  const { rows } = await getOpenProjects(scope, "deadline");
  const projects = rows
    .filter((p) => ["assigned", "in_progress", "revision_requested", "internal_review", "ready_for_delivery"].includes(p.status))
    .map((p) => ({ id: p.id, label: `${p.client?.business_name ?? p.reference} · ${p.reference}` }));
  return <ProjectNoteComposer projects={projects} />;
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

const teamPeople = cache(async (): Promise<PersonOption[]> => {
  const supabase = await createClient();
  const { data } = await supabase.from("profiles").select("id, full_name, role").eq("is_active", true).neq("role", "client").order("full_name");
  return (data ?? []) as PersonOption[];
});

function ManagerDashboard({ user }: { user: CurrentUser }) {
  const founder = user.role === "founder";
  return (
    <>
      <Greeting name={firstName(user)} line={founder ? "Do the 5-minute check below. Everything else is detail." : "Do the daily check first, then the team and every project."}>
        <PeopleSearch />
        <Suspense fallback={null}>
          <ManagerComposers founder={founder} />
        </Suspense>
      </Greeting>
      <Suspense fallback={null}>
        <Announcements />
      </Suspense>
      <Suspense fallback={<SectionSkeleton rows={4} />}>
        <DailyCheckSection founder={founder} />
      </Suspense>
      <Suspense fallback={<TilesSkeleton n={8} />}>
        <ManagerTiles founder={founder} />
      </Suspense>
      <Suspense fallback={<SectionSkeleton rows={4} />}>
        <ManagerTodo user={user} />
      </Suspense>
      <div className="grid gap-8 lg:grid-cols-2">
        <section className="grid content-start gap-4">
          <Suspense fallback={<SectionSkeleton rows={3} />}>
            <QuietStaffSection actorRole={user.role} />
          </Suspense>
        </section>
        <section className="grid content-start gap-4">
          <Suspense fallback={<SectionSkeleton rows={3} />}>
            <TeamTasksSection />
          </Suspense>
        </section>
      </div>
      <div className="grid gap-8 lg:grid-cols-2">
        <section className="grid content-start gap-4">
          <SectionTitle icon={ListChecks} title="Tasks for me" href="/tasks" />
          <Suspense fallback={<SectionSkeleton rows={2} />}>
            <MyTasksSection emptyText={founder ? "Nothing assigned to you." : "No tasks from the founder right now."} />
          </Suspense>
        </section>
        <section className="grid content-start gap-4">
          <SectionTitle icon={NotebookPen} title="My notes" hint="Only you see these." />
          <Suspense fallback={<SectionSkeleton rows={2} />}>
            <MyNotesSection user={user} />
          </Suspense>
        </section>
      </div>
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

async function DailyCheckSection({ founder }: { founder: boolean }) {
  const check = await getDailyCheck();
  return check ? <DailyCheckCard check={check} founder={founder} /> : null;
}

async function ManagerComposers({ founder }: { founder: boolean }) {
  const people = await teamPeople();
  return (
    <>
      <TaskComposer people={people} />
      <AnnouncementComposer people={people} isFounder={founder} />
    </>
  );
}

async function ManagerTiles({ founder }: { founder: boolean }) {
  const [b, { rows }] = await Promise.all([getMyBadges(), getOpenProjects("all", "activity")]);
  const late = rows.filter((p) => p.status !== "draft" && isOverdue(p.deadline, p.status)).length;
  const tiles: Tile[] = [
    ...(founder
      ? ([
          { label: "Payments to approve", count: b.payments_approve ?? 0, href: "/payments?status=awaiting_approval", icon: ShieldCheck, tone: "red", hint: "Only you can approve" },
          { label: "Staff payouts", count: b.payouts ?? 0, href: "/payouts?status=pending_review", icon: HandCoins, tone: "amber", hint: "To approve" },
          { label: "Refunds", count: b.refunds ?? 0, href: "/refunds", icon: Undo2, tone: "amber", hint: "To decide" },
          { label: "UPI IDs to check", count: b.upi_verify ?? 0, href: "/payouts#destinations", icon: BadgeIndianRupee, tone: "violet", hint: "Before payouts" },
        ] satisfies Tile[])
      : []),
    { label: "To check", count: b.reviews ?? 0, href: "/projects?stage=request", icon: ClipboardCheck, tone: "amber", hint: "Requests and previews" },
    { label: "Need a developer", count: b.to_assign ?? 0, href: "/projects?status=awaiting_assignment", icon: UsersRound, tone: "blue", hint: "Booking paid" },
    { label: "Late projects", count: late, href: "/projects?overdue=1", icon: CalendarClock, tone: "red", hint: "Past the deadline" },
    { label: "New enquiries", count: b.leads_new ?? 0, href: "/leads?status=new", icon: Inbox, tone: "green", hint: "Give each an owner" },
    { label: "Not active 2+ days", count: b.quiet_staff ?? 0, href: "/team/activity", icon: UserX, tone: "pink", hint: "Call them" },
    { label: "Support", count: b.support ?? 0, href: "/support", icon: Headset, tone: "slate", hint: "Client questions" },
    ...(!founder ? ([{ label: "My tasks", count: b.tasks ?? 0, href: "/tasks", icon: ListChecks, tone: "violet" }] satisfies Tile[]) : []),
  ];
  return <BigTiles tiles={tiles} />;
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
    { count: q.followUps.length, kind: "deadline", title: `sales ${plural(q.followUps.length, "follow-up")} due`, detail: "Check the team is calling back.", href: "/leads?due=overdue" },
    { count: q.newCareerApplications, kind: "people", title: `new job ${plural(q.newCareerApplications, "applicant")}`, detail: "Review career applications.", href: "/careers/applications", tone: "info" },
  ];
  return <ActionList items={items} emptyText="All clear — no approvals, reviews or stuck projects right now." />;
}

async function QuietStaffSection({ actorRole }: { actorRole: Role }) {
  const people = await getTeamActivity();
  const quiet = people.filter((p) => p.idle_days >= 2).length;
  return (
    <>
      <SectionTitle icon={UserX} title="Not active for 2+ days" count={quiet} href="/team/activity" hrefLabel="Whole team" hint="Call or WhatsApp them to check in." />
      <QuietStaffList people={people} limit={5} actorRole={actorRole} />
    </>
  );
}

async function TeamTasksSection() {
  const tasks = (await getTeamTasks()).slice(0, 5);
  return (
    <>
      <SectionTitle icon={BellRing} title="Tasks I gave" href="/tasks" hrefLabel="All tasks" hint="Who has finished." />
      {tasks.length === 0 ? (
        <p className="rounded-2xl border-2 border-dashed p-4 text-sm text-muted-foreground">No open tasks. Use “New task” at the top.</p>
      ) : (
        <ul className="grid gap-2">
          {tasks.map((t) => {
            const pct = t.targets ? Math.round((t.done / t.targets) * 100) : 0;
            return (
              <li key={t.id} className="rounded-2xl border-2 bg-card p-3">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-base font-bold">
                    {t.priority === "high" && <span className="mr-2 rounded bg-red-500 px-1.5 py-0.5 text-xs font-black text-white uppercase">Urgent</span>}
                    {t.title}
                  </p>
                  <span className="shrink-0 text-lg font-black tabular-nums">
                    {t.done}/{t.targets}
                  </span>
                </div>
                <p className="text-xs text-muted-foreground">
                  {t.audience === "person" ? t.assignee_name : TASK_AUDIENCE_LABELS[t.audience as TaskAudience]} · by {t.created_by_name}
                </p>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted" aria-hidden>
                  <div className="h-full rounded-full bg-emerald-500" style={{ width: `${pct}%` }} />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

async function ManagerPayments() {
  const { rows, payments } = await getOpenProjects("all", "activity");
  const stages = rows.filter((p) => p.status !== "draft" && payments[p.id]).map((p) => payments[p.id]);
  return <PaymentMix payments={stages} title="Payments across open projects" description="Where the money stands." />;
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
        <CardTitle className="flex items-center gap-2 text-xl font-black">
          <FolderKanban className="size-5 text-primary" /> Developer workload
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
                    <span className="truncate font-bold">{d.full_name}</span>
                    <span className={d.active === null ? "text-xs text-muted-foreground" : d.available ? "text-xs font-bold text-emerald-300" : "text-xs font-bold text-amber-300"}>
                      {d.active === null ? "—" : d.available ? "Has room" : "Full"}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="h-2.5 flex-1 overflow-hidden rounded-full bg-muted" aria-hidden>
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
