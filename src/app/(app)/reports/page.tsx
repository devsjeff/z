import type { Metadata } from "next";
import Link from "next/link";
import { requireCapability } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { PROJECT_STATUSES, STATUS_LABELS, type ProjectStatus } from "@/lib/domain/project-status";
import { CATEGORY_LABELS, type BusinessCategory } from "@/lib/domain/page-templates";
import { formatMoney } from "@/lib/domain/money";
import { PAYMENT_STATUS_LABELS, type PaymentStatus } from "@/lib/domain/payments";
import { LEAD_STATUS_LABELS } from "@/lib/domain/leads";
import { formatDateTime, todayIso } from "@/lib/format";
import { isPeriod, PERIOD_LABELS, PERIODS, periodRange, type Period } from "@/lib/reports/periods";
import { computePerformance, type PerfHistory, type PerfPayment, type PerfProject, type PerfRefund } from "@/lib/reports/performance";
import { PerformanceSection } from "./performance-section";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader, StatCard } from "@/components/page-header";

export const metadata: Metadata = { title: "Reports" };

interface ReportProject {
  id: string;
  status: ProjectStatus;
  deadline: string | null;
  developer_id: string | null;
  sales_agent_id: string | null;
  acquisition?: string | null;
  referral_agent_id?: string | null;
  commission_percent?: number | string | null;
  discount_percent?: number | string | null;
  client: { category: string } | null;
}

interface ReportPayment {
  project_id: string;
  status: PaymentStatus;
  amount: number;
  amount_paid: number;
  amount_refunded: number;
  mode: string;
}

/** Each query is independent: a missing table (migration not yet applied) yields an empty list, never a crash. */
async function rows<T>(q: PromiseLike<{ data: unknown; error: { code?: string; message?: string } | null }>, label: string): Promise<{ data: T[]; missing: boolean }> {
  try {
    const { data, error } = await q;
    if (error) {
      console.error("[reports] query failed", { label, code: error.code });
      return { data: [], missing: true };
    }
    return { data: Array.isArray(data) ? (data as T[]) : [], missing: false };
  } catch (e) {
    console.error("[reports] query threw", { label, message: e instanceof Error ? e.message : "unknown" });
    return { data: [], missing: true };
  }
}

const categoryLabel = (c: string) => CATEGORY_LABELS[c as BusinessCategory] ?? c.replace(/_/g, " ");
const statusLabel = (s: string) => STATUS_LABELS[s as ProjectStatus] ?? s;
const paymentLabel = (s: string) => PAYMENT_STATUS_LABELS[s as PaymentStatus] ?? s;

function Bars({ items, hrefFor }: { items: { key: string; label: string; n: number }[]; hrefFor?: (key: string) => string }) {
  const max = Math.max(1, ...items.map((x) => x.n));
  return (
    <ul className="grid gap-2">
      {items.map(({ key, label, n }) => (
        <li key={key} className="grid grid-cols-[minmax(0,150px)_1fr_40px] items-center gap-3 text-sm">
          {hrefFor ? (
            <Link href={hrefFor(key)} className="truncate hover:underline">
              {label}
            </Link>
          ) : (
            <span className="truncate">{label}</span>
          )}
          <div className="h-2 rounded-full bg-muted">
            <div className="h-2 rounded-full bg-primary" style={{ width: `${(n / max) * 100}%` }} />
          </div>
          <span className="text-right tabular-nums">{n}</span>
        </li>
      ))}
    </ul>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="text-sm text-muted-foreground">{children}</p>;
}

export default async function ReportsPage({ searchParams }: { searchParams?: Promise<Record<string, string | string[] | undefined>> } = {}) {
  const user = await requireCapability("reports.view");
  const supabase = await createClient();
  const founder = user.role === "founder";
  const rawPeriod = (await searchParams)?.period;
  const period: Period = isPeriod(rawPeriod) ? rawPeriod : "7d";
  const range = periodRange(period);

  const [projects, payments, people, runs, leads, tickets] = await Promise.all([
    // select("*") so the page keeps working before and after the attribution columns exist.
    rows<ReportProject>(supabase.from("projects").select("*, client:clients(category)"), "projects"),
    rows<ReportPayment>(supabase.from("payments").select("project_id, status, amount, amount_paid, amount_refunded, mode, paid_at"), "payments"),
    rows<{ id: string; full_name: string; role: string; is_active: boolean }>(
      supabase.from("profiles").select("id, full_name, role, is_active").in("role", ["developer", "sales", "manager", "founder"]).order("full_name"),
      "profiles",
    ),
    founder
      ? rows<{ id: string; dry_run: boolean; status: string; summary: unknown; started_at: string; error: string | null }>(
          supabase.from("maintenance_runs").select("id, dry_run, status, summary, started_at, error").order("started_at", { ascending: false }).limit(5),
          "maintenance_runs",
        )
      : Promise.resolve({ data: [], missing: false }),
    rows<{ status: string; source: string; referred_by: string | null; created_at: string }>(supabase.from("leads").select("status, source, referred_by, created_at"), "leads"),
    rows<{ status: string; kind: string }>(supabase.from("support_tickets").select("status, kind"), "support_tickets"),
  ]);
  const [history, refunds] = await Promise.all([
    rows<PerfHistory>(
      (() => {
        let q = supabase.from("project_status_history").select("project_id, from_status, to_status, changed_by, created_at");
        // Completions are needed for lifetime totals, so only narrow other events by date.
        if (range.start) q = q.or(`created_at.gte.${range.start.toISOString()},to_status.eq.completed`);
        return q.order("created_at");
      })(),
      "project_status_history",
    ),
    rows<PerfRefund>(supabase.from("refund_requests").select("status, amount, processed_at"), "refund_requests"),
  ]);
  const perf = computePerformance(
    {
      projects: projects.data as unknown as PerfProject[],
      history: history.data,
      payments: payments.data as unknown as PerfPayment[],
      refunds: refunds.data,
      leads: leads.data,
      people: people.data,
    },
    range,
    todayIso(),
  );

  const p = projects.data;
  const today = todayIso();
  const open = p.filter((x) => !["completed", "cancelled", "draft"].includes(x.status));
  const overdue = open.filter((x) => x.deadline && x.deadline < today && x.status !== "delivered").length;
  const byStatus = PROJECT_STATUSES.map((s) => ({ key: s, label: statusLabel(s), n: p.filter((x) => x.status === s).length })).filter((x) => x.n > 0);
  const byCategory = Object.entries(
    p.reduce<Record<string, number>>((acc, x) => {
      const c = x.client?.category ?? "other";
      acc[c] = (acc[c] ?? 0) + 1;
      return acc;
    }, {}),
  )
    .map(([key, n]) => ({ key, label: categoryLabel(key), n }))
    .sort((a, b) => b.n - a.n);

  const nameOf = new Map(people.data.map((x) => [x.id, x.full_name]));
  const workload = people.data
    .filter((d) => d.role === "developer" && d.is_active)
    .map((d) => {
      const mine = open.filter((x) => x.developer_id === d.id && x.status !== "delivered");
      return { ...d, active: mine.length, overdue: mine.filter((x) => x.deadline && x.deadline < today).length };
    });

  const real = payments.data.filter((x) => x.mode !== "simulated");
  const payByStatus = Object.entries(
    real.reduce<Record<string, { n: number; amount: number }>>((acc, x) => {
      acc[x.status] ??= { n: 0, amount: 0 };
      acc[x.status].n += 1;
      acc[x.status].amount += Number(x.amount) || 0;
      return acc;
    }, {}),
  );
  const received = real.reduce((s, x) => s + Math.max(0, (Number(x.amount_paid) || 0) - (Number(x.amount_refunded) || 0)), 0);
  const netByProject = real.reduce<Record<string, number>>((acc, x) => {
    acc[x.project_id] = (acc[x.project_id] ?? 0) + Math.max(0, (Number(x.amount_paid) || 0) - (Number(x.amount_refunded) || 0));
    return acc;
  }, {});

  // Internal: commission per agent and the direct/agent split (founder & manager only — reports.view).
  const hasAttribution = p.some((x) => x.acquisition);
  const commissions = Object.values(
    p.reduce<Record<string, { id: string; projects: number; received: number; commission: number }>>((acc, x) => {
      if (!x.acquisition || x.acquisition === "direct" || !x.referral_agent_id) return acc;
      const pct = Number(x.commission_percent) || 0;
      const got = netByProject[x.id] ?? 0;
      acc[x.referral_agent_id] ??= { id: x.referral_agent_id, projects: 0, received: 0, commission: 0 };
      acc[x.referral_agent_id].projects += 1;
      acc[x.referral_agent_id].received += got;
      acc[x.referral_agent_id].commission += Math.round((got * pct) / 100);
      return acc;
    }, {}),
  ).sort((a, b) => b.commission - a.commission);
  const directCount = p.filter((x) => x.acquisition === "direct").length;
  const agentCount = p.filter((x) => x.acquisition && x.acquisition !== "direct").length;

  const leadFunnel = Object.keys(LEAD_STATUS_LABELS).map((s) => ({ key: s, label: LEAD_STATUS_LABELS[s], n: leads.data.filter((l) => l.status === s).length }));
  const referredLeads = leads.data.filter((l) => l.referred_by).length;
  const openTickets = tickets.data.filter((t) => ["open", "in_progress", "waiting_on_client"].includes(t.status)).length;
  const ticketKinds = Object.entries(
    tickets.data.reduce<Record<string, number>>((acc, t) => {
      acc[t.kind] = (acc[t.kind] ?? 0) + 1;
      return acc;
    }, {}),
  ).map(([key, n]) => ({ key, label: key.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase()), n }));

  return (
    <div className="grid gap-6">
      <PageHeader title="Reports" description="Live figures calculated from current records. Simulated payments are excluded from money totals." />
      {(projects.missing || payments.missing) && (
        <p className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-sm">
          Some figures could not be loaded right now. Refresh the page; if this continues, ask the founder to run <code>npx supabase db push</code>.
        </p>
      )}

      <PerformanceSection perf={perf} period={period} periods={PERIODS.map((p) => ({ id: p, label: PERIOD_LABELS[p] }))} rangeLabel={range.days.length ? `${range.days[0]} → ${range.days.at(-1)} (India time)` : "All time"} />

      <h2 className="mt-2 text-lg font-semibold">Current state</h2>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Total projects" value={p.length} href="/projects" />
        <StatCard label="Open projects" value={open.length} href="/projects?status=active" />
        <StatCard label="Overdue" value={overdue} href="/projects?overdue=1" tone={overdue ? "danger" : "default"} />
        <StatCard label="Money received (net)" value={formatMoney(received)} hint="Real payments, after refunds" />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Projects by status</CardTitle>
            <CardDescription>
              {p.length} total · {open.length} open · {overdue} overdue
            </CardDescription>
          </CardHeader>
          <CardContent>{byStatus.length === 0 ? <Empty>No projects yet.</Empty> : <Bars items={byStatus} hrefFor={(s) => `/projects?status=${s}`} />}</CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Developer workload</CardTitle>
            <CardDescription>Active assigned projects (excluding delivered)</CardDescription>
          </CardHeader>
          <CardContent>
            {workload.length === 0 ? (
              <Empty>No active developers.</Empty>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-muted-foreground">
                    <th className="pb-2 font-normal">Developer</th>
                    <th className="pb-2 text-right font-normal">Active</th>
                    <th className="pb-2 text-right font-normal">Overdue</th>
                  </tr>
                </thead>
                <tbody>
                  {workload.map((w) => (
                    <tr key={w.id} className="border-t">
                      <td className="py-2">
                        <Link href={`/projects?developer=${w.id}&status=active`} className="hover:underline">
                          {w.full_name}
                        </Link>
                      </td>
                      <td className="py-2 text-right tabular-nums">{w.active}</td>
                      <td className={"py-2 text-right tabular-nums " + (w.overdue ? "font-medium text-destructive" : "")}>{w.overdue}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Projects by business type</CardTitle>
          </CardHeader>
          <CardContent>{byCategory.length === 0 ? <Empty>No projects yet.</Empty> : <Bars items={byCategory} />}</CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Payments by status</CardTitle>
            <CardDescription>Requested amounts, real payments only</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="grid gap-2 text-sm">
              {payByStatus.length === 0 && <li className="text-muted-foreground">No payments yet.</li>}
              {payByStatus.map(([s, v]) => (
                <li key={s} className="flex justify-between gap-2">
                  <Link href={`/payments?status=${s}`} className="hover:underline">
                    {paymentLabel(s)} ({v.n})
                  </Link>
                  <span className="tabular-nums">{formatMoney(v.amount)}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>

        <Card className="border-dashed">
          <CardHeader>
            <CardTitle>Agent commission</CardTitle>
            <CardDescription>Internal only. Commission on money actually received (after refunds) for agent-sourced projects.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3">
            {!hasAttribution ? (
              <Empty>No attribution data yet. It appears once the latest database update is applied and projects are created.</Empty>
            ) : (
              <>
                <p className="text-sm text-muted-foreground">
                  {agentCount} agent-sourced · {directCount} direct customers
                </p>
                {commissions.length === 0 ? (
                  <Empty>No agent-sourced projects yet.</Empty>
                ) : (
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-left text-muted-foreground">
                        <th className="pb-2 font-normal">Agent</th>
                        <th className="pb-2 text-right font-normal">Projects</th>
                        <th className="pb-2 text-right font-normal">Received</th>
                        <th className="pb-2 text-right font-normal">Commission</th>
                      </tr>
                    </thead>
                    <tbody>
                      {commissions.map((c) => (
                        <tr key={c.id} className="border-t">
                          <td className="py-2">{nameOf.get(c.id) ?? "Former agent"}</td>
                          <td className="py-2 text-right tabular-nums">{c.projects}</td>
                          <td className="py-2 text-right tabular-nums">{formatMoney(c.received)}</td>
                          <td className="py-2 text-right font-medium tabular-nums">{formatMoney(c.commission)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Website enquiries</CardTitle>
            <CardDescription>{leads.missing ? "Available after the latest database update." : `${leads.data.length} total · ${referredLeads} via agent links`}</CardDescription>
          </CardHeader>
          <CardContent>
            {leads.data.length === 0 ? <Empty>No enquiries yet.</Empty> : <Bars items={leadFunnel} hrefFor={(s) => `/leads?status=${s}`} />}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Client support</CardTitle>
            <CardDescription>{tickets.missing ? "Available after the latest database update." : `${tickets.data.length} requests · ${openTickets} open`}</CardDescription>
          </CardHeader>
          <CardContent>{ticketKinds.length === 0 ? <Empty>No support requests yet.</Empty> : <Bars items={ticketKinds} hrefFor={() => "/support"} />}</CardContent>
        </Card>

        {founder && (
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle>Maintenance runs</CardTitle>
              <CardDescription>Latest scheduled cleanup runs. See the README for scheduling.</CardDescription>
            </CardHeader>
            <CardContent>
              {runs.data.length === 0 ? (
                <Empty>Cleanup has not run yet.</Empty>
              ) : (
                <ul className="grid gap-2 text-sm">
                  {runs.data.map((r) => (
                    <li key={r.id} className="flex flex-wrap justify-between gap-2 border-b pb-2 last:border-0">
                      <span>
                        {formatDateTime(r.started_at)} · {r.dry_run ? "Dry run" : "Live run"} · {r.status}
                      </span>
                      <code className="max-w-full truncate text-xs text-muted-foreground">{JSON.stringify(r.summary ?? {})}</code>
                      {r.error && <span className="w-full text-xs text-destructive">{r.error}</span>}
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
