import Link from "next/link";
import { ArrowRight, CheckCircle2, PauseCircle } from "lucide-react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ProjectStatusBadge, ToneBadge } from "@/components/status-badges";
import { CATEGORY_LABELS, type BusinessCategory } from "@/lib/domain/page-templates";
import type { ProjectStatus } from "@/lib/domain/project-status";
import type { Role } from "@/lib/domain/roles";
import {
  FLOW_OWNER_LABELS,
  isMyTurn,
  JOURNEY_STAGES,
  nextStep,
  PAYMENT_STAGE_LABELS,
  PAYMENT_STAGE_TONES,
  type PaymentStage,
} from "@/lib/domain/project-flow";
import type { JourneyCounts } from "@/lib/queries/dashboard";
import { formatDate, isOverdue } from "@/lib/format";

/* ------------------------------------------------------------------ actions */

export interface ActionItem {
  count: number;
  /** Sentence shown next to the number, e.g. "requests to check". */
  title: string;
  detail: string;
  href: string;
  tone?: "warning" | "danger" | "info";
}

/** "Needs you now": only the things the viewer must do, most urgent first. */
export function ActionList({ items, emptyText = "Nothing needs you right now." }: { items: ActionItem[]; emptyText?: string }) {
  const open = items.filter((i) => i.count > 0);
  return (
    <Card>
      <CardHeader>
        <CardTitle>Needs you now</CardTitle>
        <CardDescription>Your to-do list. Each line opens the exact list to work on.</CardDescription>
      </CardHeader>
      <CardContent>
        {open.length === 0 ? (
          <p className="flex items-center gap-2 py-2 text-sm text-muted-foreground">
            <CheckCircle2 className="size-4 text-emerald-600 dark:text-emerald-400" /> {emptyText}
          </p>
        ) : (
          <ul className="grid gap-2">
            {open.map((i) => (
              <li key={i.title}>
                <Link
                  href={i.href}
                  className="flex items-center gap-3 rounded-xl border bg-card p-3 transition hover:border-primary/40 hover:bg-muted/30"
                >
                  <span
                    className={cn(
                      "flex size-10 shrink-0 items-center justify-center rounded-full text-base font-semibold tabular-nums",
                      i.tone === "danger"
                        ? "bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300"
                        : i.tone === "info"
                          ? "bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300"
                          : "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
                    )}
                  >
                    {i.count}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium">{i.title}</span>
                    <span className="block text-xs text-muted-foreground">{i.detail}</span>
                  </span>
                  <ArrowRight className="size-4 shrink-0 text-muted-foreground" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

/* ------------------------------------------------------------------ journey */

/** The six stages every project moves through, with how many projects are in each. */
export function JourneyStrip({ counts, title, description }: { counts: JourneyCounts; title: string; description?: string }) {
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
          {JOURNEY_STAGES.map((s, i) => (
            <li key={s.key}>
              <Link
                href={`/projects?stage=${s.key}`}
                className="relative flex h-full flex-col gap-1 rounded-xl border bg-card p-3 transition hover:border-primary/40 hover:bg-muted/30"
              >
                <span className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">Step {i + 1}</span>
                <span className="text-sm font-medium">{s.label}</span>
                <span className="text-2xl font-semibold tabular-nums">{counts[s.key]}</span>
                <span className="text-xs text-muted-foreground">{s.key === "done" ? "Last 30 days" : s.hint}</span>
              </Link>
            </li>
          ))}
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

/* ------------------------------------------------------------------ projects */

export interface FlowProject {
  id: string;
  reference: string;
  status: ProjectStatus;
  deadline: string | null;
  progress_percent?: number;
  client: { business_name: string; category: BusinessCategory } | null;
  developer?: { full_name: string } | null;
  co_developer?: { full_name: string } | null;
  sales?: { full_name: string } | null;
}

export function PaymentStageBadge({ stage }: { stage: PaymentStage | undefined }) {
  if (!stage) return <span className="text-xs text-muted-foreground">Payment: —</span>;
  return <ToneBadge tone={PAYMENT_STAGE_TONES[stage]}>{PAYMENT_STAGE_LABELS[stage]}</ToneBadge>;
}

/**
 * One row per project: client, stage, payment, and who acts next. Rows where
 * it is the viewer's turn are marked, so nobody has to guess what to do.
 */
export function FlowProjectList({
  title,
  description,
  projects,
  payments,
  role,
  emptyText,
  showPeople = "developer",
  allHref = "/projects",
}: {
  title: string;
  description?: string;
  projects: FlowProject[];
  payments: Record<string, PaymentStage>;
  role: Role;
  emptyText: string;
  showPeople?: "developer" | "both" | "none";
  allHref?: string;
}) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-2">
        <div className="grid gap-1">
          <CardTitle>{title}</CardTitle>
          {description && <CardDescription>{description}</CardDescription>}
        </div>
        <Button variant="ghost" size="sm" asChild>
          <Link href={allHref}>
            See all <ArrowRight />
          </Link>
        </Button>
      </CardHeader>
      <CardContent>
        {projects.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">{emptyText}</p>
        ) : (
          <ul className="divide-y">
            {projects.map((p) => {
              const step = nextStep(p.status, payments[p.id] ?? null);
              const mine = isMyTurn(step, role);
              const late = isOverdue(p.deadline, p.status);
              return (
                <li key={p.id}>
                  <Link
                    href={`/projects/${p.id}`}
                    className={cn("grid gap-2 py-3 hover:bg-muted/40 sm:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1.2fr)_7rem] sm:items-center sm:gap-4 sm:px-2", mine && "bg-primary/5")}
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium">{p.client?.business_name ?? p.reference}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {p.reference}
                        {p.client ? ` · ${CATEGORY_LABELS[p.client.category]}` : ""}
                      </p>
                      {showPeople !== "none" && (
                        <p className="truncate text-xs text-muted-foreground">
                          {showPeople === "both" && `Sales: ${p.sales?.full_name ?? "—"} · `}
                          Developer: {p.developer?.full_name ?? "not assigned"}
                          {p.co_developer?.full_name ? ` + ${p.co_developer.full_name}` : ""}
                        </p>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <ProjectStatusBadge status={p.status} />
                      {p.progress_percent !== undefined && ["in_progress", "revision_requested", "internal_review"].includes(p.status) && (
                        <span className="text-xs text-muted-foreground tabular-nums">{p.progress_percent}%</span>
                      )}
                    </div>
                    <div className="grid justify-items-start gap-1">
                      <PaymentStageBadge stage={payments[p.id]} />
                      <p className={cn("text-xs", mine ? "font-medium text-primary" : "text-muted-foreground")}>
                        {mine ? "Your turn: " : step.owner ? `${FLOW_OWNER_LABELS[step.owner]}: ` : ""}
                        {step.text}
                      </p>
                    </div>
                    <span className={cn("text-sm sm:text-right", late ? "font-medium text-destructive" : "text-muted-foreground")}>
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
