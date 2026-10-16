import Link from "next/link";
import { cn } from "cn";
import { formatMoney } from "@/lib/domain/money";
import type { computePerformance } from "@/lib/reports/performance";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { StatCard } from "@/components/page-header";

type Perf = ReturnType<typeof computePerformance>;

function Th({ children, right }: { children: React.ReactNode; right?: boolean }) {
  return <th className={cn("pb-2 font-normal whitespace-nowrap", right && "text-right")}>{children}</th>;
}
function Td({ children, right, strong }: { children: React.ReactNode; right?: boolean; strong?: boolean }) {
  return <td className={cn("py-2", right && "text-right tabular-nums", strong && "font-medium")}>{children}</td>;
}
const days = (v: number | null) => (v === null ? "—" : `${v} d`);

export function PerformanceSection({
  perf,
  period,
  periods,
  rangeLabel,
}: {
  perf: Perf;
  period: string;
  periods: { id: string; label: string }[];
  rangeLabel: string;
}) {
  const b = perf.business;
  const maxDay = Math.max(1, ...b.completionsPerDay.map((d) => d.n));
  const label = periods.find((p) => p.id === period)?.label ?? "";
  return (
    <section aria-labelledby="perf-title" className="grid gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="perf-title" className="text-lg font-semibold">
            Performance — {label}
          </h2>
          <p className="text-sm text-muted-foreground">{rangeLabel}</p>
        </div>
        <nav aria-label="Reporting period" className="flex flex-wrap gap-1.5">
          {periods.map((p) => (
            <Link
              key={p.id}
              href={`/reports?period=${p.id}`}
              aria-current={p.id === period ? "page" : undefined}
              className={cn(
                "rounded-full border px-3 py-1.5 text-sm transition-colors",
                p.id === period ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted",
              )}
            >
              {p.label}
            </Link>
          ))}
        </nav>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="New enquiries" value={b.leads} href="/leads" hint={b.leadConversion === null ? "No enquiries yet" : `${b.leadConversion}% converted`} />
        <StatCard label="Requests received" value={b.requests} href="/projects" />
        <StatCard label="Projects completed" value={b.completed} href="/projects?status=completed" hint={b.avgDeliveryDays === null ? undefined : `Avg ${b.avgDeliveryDays} days to deliver`} />
        <StatCard label="Money collected" value={formatMoney(b.collected)} href="/payments?status=paid" hint={b.refunded ? `${formatMoney(b.refunded)} refunded` : "Real payments only"} />
        <StatCard label="Work started" value={b.started} href="/projects?status=in_progress" />
        <StatCard label="Cancelled" value={b.cancelled} href="/projects?status=cancelled" />
        <StatCard label="Overdue right now" value={b.overdueNow} href="/projects?overdue=1" tone={b.overdueNow ? "danger" : "default"} />
        <StatCard label="Refunds issued" value={formatMoney(b.refunded)} href="/refunds" />
      </div>

      {b.completionsPerDay.length > 1 && (
        <Card>
          <CardHeader>
            <CardTitle>Projects completed per day</CardTitle>
            <CardDescription>Manager-approved completions, India time.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex h-36 items-end gap-1" role="img" aria-label={`Completions per day: ${b.completionsPerDay.map((d) => `${d.day} ${d.n}`).join(", ")}`}>
              {b.completionsPerDay.map((d) => (
                <div key={d.day} className="group flex flex-1 flex-col items-center justify-end gap-1">
                  <span className="text-[10px] text-muted-foreground opacity-0 group-hover:opacity-100">{d.n}</span>
                  <div className="w-full rounded-t bg-primary/80" style={{ height: `${(d.n / maxDay) * 100}%`, minHeight: d.n ? 4 : 1 }} />
                </div>
              ))}
            </div>
            <div className="mt-1 flex justify-between text-[10px] text-muted-foreground">
              <span>{b.completionsPerDay[0].day}</span>
              <span>{b.completionsPerDay.at(-1)?.day}</span>
            </div>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Developers</CardTitle>
            <CardDescription>Completed = manager-approved, credited to both developers on the project. Current = unfinished projects right now.</CardDescription>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            {perf.developers.length === 0 ? (
              <p className="text-sm text-muted-foreground">No developers yet.</p>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-muted-foreground">
                    <Th>Developer</Th>
                    <Th right>Current</Th>
                    <Th right>Overdue</Th>
                    <Th right>Completed</Th>
                    <Th right>Lifetime</Th>
                    <Th right>Revisions</Th>
                    <Th right>Avg time</Th>
                  </tr>
                </thead>
                <tbody>
                  {perf.developers.map((d) => (
                    <tr key={d.id} className={cn("border-t", !d.active && "text-muted-foreground")}>
                      <Td>
                        <Link href={`/projects?developer=${d.id}&status=active`} className="hover:underline">
                          {d.name}
                        </Link>
                      </Td>
                      <Td right>{d.current}</Td>
                      <Td right>{d.overdue ? <span className="font-medium text-destructive">{d.overdue}</span> : 0}</Td>
                      <Td right strong>{d.completed}</Td>
                      <Td right>{d.lifetimeCompleted}</Td>
                      <Td right>{d.revisions}</Td>
                      <Td right>{days(d.avgDeliveryDays)}</Td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Sales agents</CardTitle>
            <CardDescription>Credited to the agent who filed the request, or who referred the enquiry. Collected = real payments in this period.</CardDescription>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            {perf.sales.length === 0 ? (
              <p className="text-sm text-muted-foreground">No sales agents yet.</p>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-muted-foreground">
                    <Th>Agent</Th>
                    <Th right>Requests</Th>
                    <Th right>Link enquiries</Th>
                    <Th right>Completed</Th>
                    <Th right>Lifetime</Th>
                    <Th right>Collected</Th>
                  </tr>
                </thead>
                <tbody>
                  {perf.sales.map((s) => (
                    <tr key={s.id} className={cn("border-t", !s.active && "text-muted-foreground")}>
                      <Td>
                        <Link href={`/projects?sales=${s.id}`} className="hover:underline">
                          {s.name}
                        </Link>
                      </Td>
                      <Td right>{s.requests}</Td>
                      <Td right>{s.leadsFromLink}</Td>
                      <Td right strong>{s.completed}</Td>
                      <Td right>{s.lifetimeCompleted}</Td>
                      <Td right>{formatMoney(s.collected)}</Td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>
      </div>

      {perf.managers.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Managers</CardTitle>
            <CardDescription>Actions recorded in the project history during this period.</CardDescription>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-muted-foreground">
                  <Th>Name</Th>
                  <Th right>Requests reviewed</Th>
                  <Th right>Assigned</Th>
                  <Th right>Work reviewed</Th>
                  <Th right>Revisions asked</Th>
                  <Th right>Completed</Th>
                </tr>
              </thead>
              <tbody>
                {perf.managers.map((m) => (
                  <tr key={m.id} className="border-t">
                    <Td>
                      {m.name}
                      {m.role === "founder" && <span className="ml-1 text-xs text-muted-foreground">(founder)</span>}
                    </Td>
                    <Td right>{m.reviewed}</Td>
                    <Td right>{m.assigned}</Td>
                    <Td right>{m.reviews}</Td>
                    <Td right>{m.revisions}</Td>
                    <Td right strong>{m.completed}</Td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}
    </section>
  );
}
