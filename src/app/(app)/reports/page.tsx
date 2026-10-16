import type { Metadata } from "next";
import Link from "next/link";
import { requireCapability } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { PROJECT_STATUSES, STATUS_LABELS, type ProjectStatus } from "@/lib/domain/project-status";
import { CATEGORY_LABELS, type BusinessCategory } from "@/lib/domain/page-templates";
import { formatMoney } from "@/lib/domain/money";
import { PAYMENT_STATUS_LABELS, type PaymentStatus } from "@/lib/domain/payments";
import { formatDateTime, todayIso } from "@/lib/format";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/page-header";

export const metadata: Metadata = { title: "Reports" };

export default async function ReportsPage() {
  const user = await requireCapability("reports.view");
  const supabase = await createClient();
  const [projects, payments, developers, runs] = await Promise.all([
    supabase.from("projects").select("status, deadline, developer_id, created_at, completed_at, client:clients(category)"),
    supabase.from("payments").select("status, amount, amount_paid, amount_refunded, mode"),
    supabase.from("profiles").select("id, full_name").eq("role", "developer").eq("is_active", true).order("full_name"),
    user.role === "founder"
      ? supabase.from("maintenance_runs").select("id, dry_run, status, summary, started_at, error").order("started_at", { ascending: false }).limit(5)
      : Promise.resolve({ data: [] }),
  ]);
  const p = (projects.data ?? []) as unknown as { status: ProjectStatus; deadline: string | null; developer_id: string | null; created_at: string; completed_at: string | null; client: { category: BusinessCategory } | null }[];
  const today = todayIso();
  const open = p.filter((x) => !["completed", "cancelled", "draft"].includes(x.status));
  const byStatus = PROJECT_STATUSES.map((s) => ({ s, n: p.filter((x) => x.status === s).length })).filter((x) => x.n > 0);
  const byCategory = Object.entries(
    p.reduce<Record<string, number>>((acc, x) => {
      const c = x.client?.category ?? "other";
      acc[c] = (acc[c] ?? 0) + 1;
      return acc;
    }, {}),
  );
  const workload = (developers.data ?? []).map((d) => {
    const mine = open.filter((x) => x.developer_id === d.id && x.status !== "delivered");
    return { ...d, active: mine.length, overdue: mine.filter((x) => x.deadline && x.deadline < today).length };
  });
  const overdue = open.filter((x) => x.deadline && x.deadline < today && x.status !== "delivered").length;
  const pay = (payments.data ?? []).filter((x) => x.mode !== "simulated") as { status: PaymentStatus; amount: number; amount_paid: number; amount_refunded: number }[];
  const payByStatus = Object.entries(
    pay.reduce<Record<string, { n: number; amount: number }>>((acc, x) => {
      acc[x.status] = acc[x.status] ?? { n: 0, amount: 0 };
      acc[x.status].n += 1;
      acc[x.status].amount += Number(x.amount);
      return acc;
    }, {}),
  );
  const max = Math.max(1, ...byStatus.map((x) => x.n));

  return (
    <div className="grid gap-6">
      <PageHeader title="Reports" description="Live figures calculated from current records. Simulated payments are excluded." />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Projects by status</CardTitle>
            <CardDescription>
              {p.length} total · {open.length} open · {overdue} overdue
            </CardDescription>
          </CardHeader>
          <CardContent>
            {byStatus.length === 0 ? (
              <p className="text-sm text-muted-foreground">No projects yet.</p>
            ) : (
              <ul className="grid gap-2">
                {byStatus.map(({ s, n }) => (
                  <li key={s} className="grid grid-cols-[150px_1fr_40px] items-center gap-3 text-sm">
                    <Link href={`/projects?status=${s}`} className="truncate hover:underline">
                      {STATUS_LABELS[s]}
                    </Link>
                    <div className="h-2 rounded-full bg-muted">
                      <div className="h-2 rounded-full bg-primary" style={{ width: `${(n / max) * 100}%` }} />
                    </div>
                    <span className="text-right tabular-nums">{n}</span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Developer workload</CardTitle>
            <CardDescription>Active assigned projects (excluding delivered)</CardDescription>
          </CardHeader>
          <CardContent>
            {workload.length === 0 ? (
              <p className="text-sm text-muted-foreground">No active developers.</p>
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
            <CardTitle>Projects by category</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="grid gap-2 text-sm">
              {byCategory.length === 0 && <li className="text-muted-foreground">No projects yet.</li>}
              {byCategory.map(([c, n]) => (
                <li key={c} className="flex justify-between">
                  <span>{CATEGORY_LABELS[c as BusinessCategory]}</span>
                  <span className="tabular-nums">{n}</span>
                </li>
              ))}
            </ul>
          </CardContent>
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
                    {PAYMENT_STATUS_LABELS[s as PaymentStatus]} ({v.n})
                  </Link>
                  <span className="tabular-nums">{formatMoney(v.amount)}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
        {user.role === "founder" && (
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle>Maintenance runs</CardTitle>
              <CardDescription>Latest scheduled cleanup runs. See the README for scheduling.</CardDescription>
            </CardHeader>
            <CardContent>
              {(runs.data ?? []).length === 0 ? (
                <p className="text-sm text-muted-foreground">Cleanup has not run yet.</p>
              ) : (
                <ul className="grid gap-2 text-sm">
                  {(runs.data ?? []).map((r) => (
                    <li key={r.id} className="flex flex-wrap justify-between gap-2 border-b pb-2 last:border-0">
                      <span>
                        {formatDateTime(r.started_at)} · {r.dry_run ? "Dry run" : "Live run"} · {r.status}
                      </span>
                      <code className="text-xs text-muted-foreground">{JSON.stringify(r.summary)}</code>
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
