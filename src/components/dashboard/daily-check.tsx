import Link from "next/link";
import { ArrowRight, CheckCircle2, PhoneCall, Timer } from "lucide-react";
import { cn } from "cn";
import { dailyCheckSteps, salesWithoutCalls, type DailyCheck } from "@/lib/domain/daily-check";
import { formatMoney } from "@/lib/domain/money";
import { formatRelative } from "@/lib/format";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

/**
 * Founder / manager: the whole business in a few rows. Each row is either
 * clear (green tick) or says what is waiting, with one button to it.
 */
export function DailyCheckCard({ check, founder }: { check: DailyCheck; founder: boolean }) {
  const steps = dailyCheckSteps(check.today, founder, check.payoutsReady ?? 0);
  const open = steps.filter((s) => s.count > 0).length;
  const { today, yesterday } = check;
  const idle = salesWithoutCalls(today);
  const stats = [
    { label: "Calls today", now: today.calls, before: yesterday.calls },
    { label: "New clients saved", now: today.new_leads, before: yesterday.new_leads },
    { label: "Interested", now: today.interested, before: yesterday.interested },
  ];
  return (
    <Card className={cn("border-2", open === 0 ? "border-emerald-500/50" : "border-amber-500/50")}>
      <CardHeader className="pb-3">
        <CardTitle className="flex flex-wrap items-center gap-2 text-xl font-black">
          <Timer className="size-6 text-primary" /> Your 5-minute check
          <span
            className={cn(
              "rounded-full px-2.5 py-0.5 text-sm font-extrabold",
              open === 0 ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400" : "bg-amber-500/15 text-amber-700 dark:text-amber-300",
            )}
          >
            {open === 0 ? "All clear" : `${steps.length - open} of ${steps.length} clear`}
          </span>
        </CardTitle>
        <CardDescription>
          Go top to bottom. Green means nothing to do. The rest runs on its own: bookings from approved quotes and final payments get their links automatically, and everyone gets a morning reminder.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-5">
        <ol className="grid gap-2">
          {steps.map((s, i) => {
            const clear = s.count === 0;
            return (
              <li key={s.key}>
                <Link
                  href={s.href}
                  className={cn(
                    "flex min-h-16 items-center gap-3 rounded-2xl border-2 p-3 transition hover:border-primary/60",
                    clear ? "border-border bg-card" : "border-amber-500/40 bg-amber-500/5",
                  )}
                >
                  {clear ? (
                    <CheckCircle2 className="size-8 shrink-0 text-emerald-500" aria-label="Clear" />
                  ) : (
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-amber-500 text-base font-black text-white tabular-nums">{s.count}</span>
                  )}
                  <span className="grid min-w-0 flex-1">
                    <span className="text-base font-extrabold">
                      {i + 1}. {s.title}
                    </span>
                    <span className="text-sm text-muted-foreground">{s.detail}</span>
                  </span>
                  {!clear && <ArrowRight className="size-5 shrink-0 text-primary" aria-hidden />}
                </Link>
              </li>
            );
          })}
        </ol>

        <div className="grid gap-3 rounded-2xl border-2 bg-muted/30 p-3">
          <p className="flex items-center gap-2 text-base font-extrabold">
            <PhoneCall className="size-5 text-primary" /> Sales today
          </p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {stats.map((s) => (
              <div key={s.label} className="rounded-xl border bg-card p-2.5">
                <p className="text-2xl font-black tabular-nums">{s.now}</p>
                <p className="text-xs font-bold">{s.label}</p>
                <span className="text-xs font-semibold text-muted-foreground">yesterday {s.before}</span>
              </div>
            ))}
            {founder && (
              <div className="rounded-xl border bg-card p-2.5">
                <p className="text-2xl font-black tabular-nums">{formatMoney(today.money_in)}</p>
                <p className="text-xs font-bold">Received today</p>
                <span className="text-xs font-semibold text-muted-foreground">yesterday {formatMoney(yesterday.money_in)}</span>
              </div>
            )}
          </div>
          {today.sales.length > 0 && (
            <ul className="grid gap-1.5">
              {today.sales.slice(0, 8).map((s) => (
                <li key={s.id} className="flex items-center justify-between gap-2 rounded-xl bg-card px-3 py-2 text-sm">
                  <span className="min-w-0 truncate font-bold">{s.name}</span>
                  <span className={cn("shrink-0 tabular-nums", s.calls === 0 && "font-bold text-red-600 dark:text-red-400")}>
                    {s.calls === 0 ? `No calls yet · seen ${formatRelative(s.active_at)}` : `${s.calls} calls · ${s.interested} interested · ${s.new_leads} new`}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {idle.length > 0 && (
            <p className="text-xs text-muted-foreground">
              {idle.length} sales {idle.length === 1 ? "person has" : "people have"} not called anyone today. A quick WhatsApp from you or a manager helps — they also got a morning reminder.
            </p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
