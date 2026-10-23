import Link from "next/link";
import {
  ArrowRight,
  BadgeCheck,
  CalendarClock,
  CheckCircle2,
  ChevronRight,
  CircleDollarSign,
  ClipboardCheck,
  Eye,
  FileText,
  Hammer,
  Headset,
  Inbox,
  type LucideIcon,
  PauseCircle,
  Rocket,
  ShieldAlert,
  Trophy,
  UserPlus,
  Wallet,
} from "lucide-react";
import { cn } from "cn";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { JOURNEY_STAGES, type JourneyStageKey, type PaymentStage } from "@/lib/domain/project-flow";
import type { JourneyCounts } from "@/lib/queries/dashboard";
import { QuickViewRow, type QuickViewEntry } from "./quick-view";

/* ------------------------------------------------------------------ actions */

export type ActionKind = "payment" | "review" | "assign" | "deadline" | "lead" | "support" | "issue" | "build" | "handover" | "people" | "info";

const KIND_ICONS: Record<ActionKind, LucideIcon> = {
  payment: CircleDollarSign,
  review: Eye,
  assign: UserPlus,
  deadline: CalendarClock,
  lead: Inbox,
  support: Headset,
  issue: ShieldAlert,
  build: Hammer,
  handover: Rocket,
  people: ClipboardCheck,
  info: BadgeCheck,
};

export interface ActionItem {
  count: number;
  /** Shown after the number, e.g. "previews to review". */
  title: string;
  detail: string;
  href: string;
  tone?: "warning" | "danger" | "info";
  kind?: ActionKind;
  /** When set, the row opens a side panel listing these projects. */
  preview?: QuickViewEntry[];
}

const TONE_STYLES = {
  warning: { chip: "bg-amber-500/15 text-amber-300 ring-amber-500/30", bar: "bg-amber-400" },
  danger: { chip: "bg-red-500/15 text-red-300 ring-red-500/30", bar: "bg-red-400" },
  info: { chip: "bg-sky-500/15 text-sky-300 ring-sky-500/30", bar: "bg-sky-400" },
} as const;

/** "Needs you now": only the things the viewer must do, most urgent first. */
export function ActionList({ items, emptyText = "Nothing needs you right now." }: { items: ActionItem[]; emptyText?: string }) {
  const open = items.filter((i) => i.count > 0);
  return (
    <Card>
      <CardHeader>
        <CardTitle>Needs you now</CardTitle>
        <CardDescription>Your to-do list. Tap a line to see the exact projects and open one.</CardDescription>
      </CardHeader>
      <CardContent>
        {open.length === 0 ? (
          <p className="flex items-center gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm">
            <CheckCircle2 className="size-5 text-emerald-400" /> {emptyText}
          </p>
        ) : (
          <ul className="grid gap-2 md:grid-cols-2">
            {open.map((i) => {
              const tone = TONE_STYLES[i.tone ?? "warning"];
              const Icon = KIND_ICONS[i.kind ?? "info"];
              const row =
                "group relative flex w-full items-center gap-3 overflow-hidden rounded-xl border bg-card p-3 pl-4 text-left transition hover:-translate-y-0.5 hover:border-primary/50 hover:shadow-lg hover:shadow-primary/10 motion-reduce:hover:translate-y-0";
              const inner = (
                <>
                  <span className={cn("absolute inset-y-0 left-0 w-1", tone.bar)} aria-hidden />
                  <span className={cn("relative flex size-11 shrink-0 items-center justify-center rounded-xl ring-1", tone.chip)}>
                    <Icon className="size-5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium">
                      <span className="mr-1 text-base font-bold tabular-nums">{i.count}</span>
                      {i.title}
                    </span>
                    <span className="block text-xs text-muted-foreground">{i.detail}</span>
                  </span>
                  <ArrowRight className="size-4 shrink-0 text-muted-foreground transition group-hover:translate-x-0.5 group-hover:text-primary" />
                </>
              );
              return (
                <li key={i.title}>
                  {i.preview && i.preview.length > 0 ? (
                    <QuickViewRow title={`${i.count} ${i.title}`} detail={i.detail} entries={i.preview} fullHref={i.href} className={row}>
                      {inner}
                    </QuickViewRow>
                  ) : (
                    <Link href={i.href} className={row}>
                      {inner}
                    </Link>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

/* ------------------------------------------------------------------ hero */

export interface HeroStat {
  label: string;
  value: number;
  href: string;
  tone?: "default" | "warning" | "danger" | "success";
}

const STAT_TONE = {
  default: { border: "", text: "" },
  warning: { border: "border-amber-500/40", text: "text-amber-300" },
  danger: { border: "border-red-500/40", text: "text-red-300" },
  success: { border: "border-emerald-500/40", text: "text-emerald-300" },
} as const;

/** Colourful greeting banner: the headline number plus a few quick stats. */
export function DashboardHero({ todo, stats }: { todo: number; stats: HeroStat[] }) {
  return (
    <section className="relative overflow-hidden rounded-3xl border bg-[radial-gradient(circle_at_10%_10%,rgba(124,58,237,0.45),transparent_55%),radial-gradient(circle_at_95%_90%,rgba(37,99,235,0.35),transparent_50%)] p-5 sm:p-7">
      <div aria-hidden className="pointer-events-none absolute -top-16 -right-10 size-56 rounded-full bg-[#c6f432]/10 blur-3xl" />
      <div className="relative flex flex-wrap items-center justify-between gap-5">
        <div className="flex items-center gap-4">
          <span
            className={cn(
              "flex size-16 shrink-0 items-center justify-center rounded-2xl text-3xl font-black tabular-nums shadow-lg",
              todo ? "bg-amber-400 text-amber-950 shadow-amber-500/30" : "bg-emerald-400 text-emerald-950 shadow-emerald-500/30",
            )}
          >
            {todo ? todo : <Trophy className="size-8" />}
          </span>
          <div>
            <p className="text-xl font-bold sm:text-2xl">{todo ? `${todo === 1 ? "thing needs" : "things need"} you today` : "You're all caught up"}</p>
            <p className="text-sm text-muted-foreground">{todo ? "Start with the list below — most urgent first." : "Nice work. New tasks will show up here."}</p>
          </div>
        </div>
        <ul className="flex flex-wrap gap-2">
          {stats.map((s) => {
            const tone = STAT_TONE[s.tone ?? "default"];
            return (
              <li key={s.label}>
                <Link
                  href={s.href}
                  className={cn("flex min-w-28 flex-col rounded-2xl border bg-background/60 px-4 py-2.5 backdrop-blur transition hover:border-primary/50", s.value > 0 && tone.border)}
                >
                  <span className={cn("text-2xl font-bold tabular-nums", s.value > 0 && tone.text)}>{s.value}</span>
                  <span className="text-xs text-muted-foreground">{s.label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ journey */

const STAGE_LOOK: Record<JourneyStageKey, { icon: LucideIcon; ring: string; fill: string }> = {
  request: { icon: FileText, ring: "bg-slate-500/20 text-slate-200", fill: "bg-slate-400" },
  setup: { icon: Wallet, ring: "bg-violet-500/20 text-violet-200", fill: "bg-violet-400" },
  building: { icon: Hammer, ring: "bg-sky-500/20 text-sky-200", fill: "bg-sky-400" },
  preview: { icon: Eye, ring: "bg-amber-500/20 text-amber-200", fill: "bg-amber-400" },
  handover: { icon: Rocket, ring: "bg-fuchsia-500/20 text-fuchsia-200", fill: "bg-fuchsia-400" },
  done: { icon: Trophy, ring: "bg-emerald-500/20 text-emerald-200", fill: "bg-emerald-400" },
};

/** The six steps every project moves through, with how many projects are in each. */
export function JourneyStrip({ counts, title, description }: { counts: JourneyCounts; title: string; description?: string }) {
  const max = Math.max(1, ...JOURNEY_STAGES.map((s) => counts[s.key]));
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>
          {description ??
            "Every website moves left to right. The booking payment must be confirmed before building starts, and the final payment before the live handover."}
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-3">
        <ol className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          {JOURNEY_STAGES.map((s, i) => {
            const look = STAGE_LOOK[s.key];
            const Icon = look.icon;
            return (
              <li key={s.key} className="relative">
                <Link
                  href={`/projects?stage=${s.key}`}
                  className="flex h-full flex-col gap-2 rounded-xl border bg-card p-3 transition hover:-translate-y-0.5 hover:border-primary/50 motion-reduce:hover:translate-y-0"
                  title={`${counts[s.key]} in “${s.label}” — ${s.hint}`}
                >
                  <span className="flex items-center justify-between">
                    <span className={cn("flex size-9 items-center justify-center rounded-lg", look.ring)}>
                      <Icon className="size-4" />
                    </span>
                    <span className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">Step {i + 1}</span>
                  </span>
                  <span className="text-sm font-medium">{s.label}</span>
                  <span className="text-2xl font-semibold tabular-nums">{counts[s.key]}</span>
                  {/* One-hue bar per step: how busy it is compared with the busiest step. */}
                  <span className="h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
                    <span className={cn("block h-full rounded-full", look.fill)} style={{ width: `${(counts[s.key] / max) * 100}%` }} />
                  </span>
                  <span className="text-xs text-muted-foreground">{s.key === "done" ? "Last 30 days" : s.hint}</span>
                </Link>
                {i < JOURNEY_STAGES.length - 1 && (
                  <ChevronRight className="absolute top-1/2 -right-2.5 z-10 hidden size-4 -translate-y-1/2 text-muted-foreground lg:block" aria-hidden />
                )}
              </li>
            );
          })}
        </ol>
        {counts.on_hold > 0 && (
          <Link href="/projects?status=on_hold" className="flex w-fit items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
            <PauseCircle className="size-4" /> {counts.on_hold} on hold
          </Link>
        )}
      </CardContent>
    </Card>
  );
}

/* ------------------------------------------------------------------ payment mix */

/**
 * Part-of-whole: how open projects stand on payment, in payment order.
 * Colours were checked with the dataviz palette validator against the card
 * surface (#1c1331): lightness band, chroma, colour-blind and normal-vision
 * separation and contrast all pass. Every segment also has a label and count
 * in the legend, so colour never carries meaning alone.
 */
export const PAYMENT_GROUPS = [
  { key: "none", label: "No payment yet", color: "#6b6480", stages: ["not_requested", "no_total"] },
  { key: "dispute", label: "Refund / dispute", color: "#d03b3b", stages: ["under_review"] },
  { key: "founder", label: "Waiting for founder", color: "#9b7bf7", stages: ["awaiting_approval"] },
  { key: "customer", label: "Link sent, not paid", color: "#bf820a", stages: ["link_sent"] },
  { key: "booking", label: "Booking paid", color: "#4f8ff7", stages: ["booking_paid", "part_paid"] },
  { key: "paid", label: "Paid in full", color: "#0ca30c", stages: ["fully_paid", "paid"] },
] as const satisfies readonly { key: string; label: string; color: string; stages: readonly PaymentStage[] }[];

export function PaymentMix({ payments, title, description }: { payments: PaymentStage[]; title: string; description: string }) {
  const total = payments.length;
  const groups = PAYMENT_GROUPS.map((g) => ({ ...g, count: payments.filter((p) => (g.stages as readonly string[]).includes(p)).length }));
  const shown = groups.filter((g) => g.count > 0);
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        {total === 0 ? (
          <p className="py-4 text-sm text-muted-foreground">No open projects yet.</p>
        ) : (
          <>
            <div
              role="img"
              aria-label={`Payment status of ${total} open projects: ${shown.map((g) => `${g.count} ${g.label.toLowerCase()}`).join(", ")}.`}
              className="flex h-5 w-full gap-0.5"
            >
              {shown.map((g, i) => (
                <span
                  key={g.key}
                  className={cn("group relative h-full", i === 0 && "rounded-l-[4px]", i === shown.length - 1 && "rounded-r-[4px]")}
                  style={{ width: `${(g.count / total) * 100}%`, backgroundColor: g.color, minWidth: 8 }}
                >
                  {/* Hover layer: bigger invisible hit area + tooltip. */}
                  <span className="absolute -inset-y-2 inset-x-0" aria-hidden />
                  <span className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-2 hidden -translate-x-1/2 rounded-md border bg-popover px-2 py-1 text-xs whitespace-nowrap text-popover-foreground shadow group-hover:block">
                    {g.label}: <strong>{g.count}</strong> ({Math.round((g.count / total) * 100)}%)
                  </span>
                </span>
              ))}
            </div>
            <ul className="grid gap-2 sm:grid-cols-2">
              {groups.map((g) => (
                <li key={g.key} className={cn("flex items-center gap-2 text-sm", g.count === 0 && "opacity-50")}>
                  <span className="size-3 shrink-0 rounded-[3px]" style={{ backgroundColor: g.color }} aria-hidden />
                  <span className="flex-1 text-muted-foreground">{g.label}</span>
                  <span className="font-semibold tabular-nums">{g.count}</span>
                </li>
              ))}
            </ul>
          </>
        )}
      </CardContent>
    </Card>
  );
}

/* ------------------------------------------------------------------ skeletons */

/** Shown while a dashboard section is still loading in the background. */
export function SectionSkeleton({ rows = 3, tall = false }: { rows?: number; tall?: boolean }) {
  return (
    <div className="grid gap-3 rounded-xl border bg-card p-5" aria-busy="true" aria-label="Loading">
      <div className="h-5 w-40 animate-pulse rounded bg-muted" />
      <div className="h-3 w-64 animate-pulse rounded bg-muted/70" />
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className={cn("animate-pulse rounded-xl bg-muted/50", tall ? "h-24" : "h-14")} />
      ))}
    </div>
  );
}

export function HeroSkeleton() {
  return (
    <div
      className="h-32 animate-pulse rounded-3xl border bg-[radial-gradient(circle_at_10%_10%,rgba(124,58,237,0.25),transparent_55%)]"
      aria-busy="true"
      aria-label="Loading"
    />
  );
}
