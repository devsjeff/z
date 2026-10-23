import Link from "next/link";
import { ArrowRight, Hand } from "lucide-react";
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
  journeyStageOf,
  nextStep,
  PAYMENT_STAGE_LABELS,
  PAYMENT_STAGE_TONES,
  type PaymentStage,
} from "@/lib/domain/project-flow";
import { formatDate, isOverdue } from "@/lib/format";

export { ActionList, DashboardHero, HeroSkeleton, JourneyStrip, PaymentMix, SectionSkeleton } from "./overview";
export type { ActionItem, ActionKind, HeroStat } from "./overview";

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
                    className={cn("grid gap-2 px-2 py-3 hover:bg-muted/40 sm:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1.2fr)_7rem] sm:items-center sm:gap-4", mine && "border-l-2 border-primary bg-primary/5")}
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
                    <div className="grid justify-items-start gap-1.5">
                      <ProjectStatusBadge status={p.status} />
                      {p.progress_percent !== undefined && journeyStageOf(p.status) === "building" && (
                        <span className="flex w-full max-w-40 items-center gap-2" title={`${p.progress_percent}% built`}>
                          <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                            <span className="block h-full rounded-full bg-gradient-to-r from-sky-400 to-violet-400" style={{ width: `${p.progress_percent}%` }} />
                          </span>
                          <span className="text-xs text-muted-foreground tabular-nums">{p.progress_percent}%</span>
                        </span>
                      )}
                    </div>
                    <div className="grid justify-items-start gap-1">
                      <PaymentStageBadge stage={payments[p.id]} />
                      {mine ? (
                        <p className="flex items-center gap-1 rounded-full bg-primary/15 px-2 py-0.5 text-xs font-medium text-primary">
                          <Hand className="size-3" /> Your turn: {step.text}
                        </p>
                      ) : (
                        <p className="text-xs text-muted-foreground">
                          {step.owner ? `${FLOW_OWNER_LABELS[step.owner]}: ` : ""}
                          {step.text}
                        </p>
                      )}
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
