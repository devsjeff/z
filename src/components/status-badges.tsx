import { cn } from "cn";
import { CLIENT_STATUS_LABELS, STATUS_LABELS, type ProjectStatus } from "@/lib/domain/project-status";
import {
  ISSUE_STATUS_LABELS,
  PAYMENT_STATUS_LABELS,
  PAYMENT_STATUS_TONE,
  REFUND_STATUS_LABELS,
  type IssueStatus,
  type PaymentStatus,
  type RefundStatus,
  type Tone,
} from "@/lib/domain/payments";
import { PRIORITY_LABELS, type Priority } from "@/lib/validation/intake";

const TONE_CLASSES: Record<Tone, string> = {
  neutral: "bg-slate-100 text-slate-700 ring-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:ring-slate-700",
  info: "bg-blue-50 text-blue-700 ring-blue-200 dark:bg-blue-950 dark:text-blue-300 dark:ring-blue-900",
  success: "bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-950 dark:text-emerald-300 dark:ring-emerald-900",
  warning: "bg-amber-50 text-amber-800 ring-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:ring-amber-900",
  danger: "bg-red-50 text-red-700 ring-red-200 dark:bg-red-950 dark:text-red-300 dark:ring-red-900",
  muted: "bg-muted text-muted-foreground ring-border",
};

export function ToneBadge({ tone, children, className }: { tone: Tone; children: React.ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ring-1 ring-inset",
        TONE_CLASSES[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

const PROJECT_TONE: Record<ProjectStatus, Tone> = {
  draft: "muted",
  submitted: "info",
  manager_review: "info",
  awaiting_assignment: "warning",
  assigned: "info",
  in_progress: "info",
  internal_review: "warning",
  revision_requested: "danger",
  ready_for_delivery: "success",
  delivered: "success",
  completed: "neutral",
  on_hold: "warning",
  cancelled: "muted",
};

export function ProjectStatusBadge({ status }: { status: ProjectStatus }) {
  return <ToneBadge tone={PROJECT_TONE[status]}>{STATUS_LABELS[status]}</ToneBadge>;
}

export function ClientProjectStatusBadge({ status }: { status: ProjectStatus }) {
  return <ToneBadge tone={PROJECT_TONE[status]}>{CLIENT_STATUS_LABELS[status]}</ToneBadge>;
}

const PRIORITY_TONE: Record<Priority, Tone> = { low: "muted", normal: "neutral", high: "warning", urgent: "danger" };

export function PriorityBadge({ priority }: { priority: Priority }) {
  return <ToneBadge tone={PRIORITY_TONE[priority]}>{PRIORITY_LABELS[priority]}</ToneBadge>;
}

export function PaymentStatusBadge({ status }: { status: PaymentStatus }) {
  return <ToneBadge tone={PAYMENT_STATUS_TONE[status]}>{PAYMENT_STATUS_LABELS[status]}</ToneBadge>;
}

const REFUND_TONE: Record<RefundStatus, Tone> = {
  requested: "warning",
  approved: "info",
  rejected: "muted",
  processing: "info",
  processed: "success",
  failed: "danger",
};

export function RefundStatusBadge({ status }: { status: RefundStatus }) {
  return <ToneBadge tone={REFUND_TONE[status]}>{REFUND_STATUS_LABELS[status]}</ToneBadge>;
}

const ISSUE_TONE: Record<IssueStatus, Tone> = {
  open: "danger",
  investigating: "warning",
  waiting_for_founder: "warning",
  waiting_for_provider: "info",
  resolved: "success",
  closed: "muted",
};

export function IssueStatusBadge({ status }: { status: IssueStatus }) {
  return <ToneBadge tone={ISSUE_TONE[status]}>{ISSUE_STATUS_LABELS[status]}</ToneBadge>;
}

export function ModeBadge({ mode }: { mode: "simulated" | "test" | "live" | null }) {
  if (!mode) return null;
  if (mode === "simulated") return <ToneBadge tone="warning">SIMULATED — no real money</ToneBadge>;
  if (mode === "test") return <ToneBadge tone="info">Razorpay test mode</ToneBadge>;
  return <ToneBadge tone="success">Live</ToneBadge>;
}
