import type { Tone } from "@/lib/domain/payments";

export const TICKET_KINDS = ["bug", "query", "remote_support", "change_request", "other"] as const;
export type TicketKind = (typeof TICKET_KINDS)[number];
export const TICKET_KIND_LABELS: Record<TicketKind, string> = {
  bug: "Bug / something broken",
  query: "Question",
  remote_support: "Remote support",
  change_request: "Change request",
  other: "Other",
};
export const TICKET_KIND_SHORT: Record<TicketKind, string> = {
  bug: "Bug",
  query: "Question",
  remote_support: "Remote support",
  change_request: "Change",
  other: "Other",
};

export const TICKET_STATUSES = ["open", "in_progress", "waiting_on_client", "resolved", "closed"] as const;
export type TicketStatus = (typeof TICKET_STATUSES)[number];
export const TICKET_STATUS_LABELS: Record<TicketStatus, string> = {
  open: "Open",
  in_progress: "In progress",
  waiting_on_client: "Waiting on client",
  resolved: "Resolved",
  closed: "Closed",
};
export const TICKET_STATUS_TONE: Record<TicketStatus, Tone> = {
  open: "danger",
  in_progress: "info",
  waiting_on_client: "warning",
  resolved: "success",
  closed: "muted",
};

export const OPEN_TICKET_STATUSES: TicketStatus[] = ["open", "in_progress", "waiting_on_client"];

export interface TicketRow {
  id: string;
  reference: string;
  project_id: string;
  kind: TicketKind;
  title: string;
  description: string;
  priority: "low" | "normal" | "high" | "urgent";
  status: TicketStatus;
  preferred_time: string | null;
  created_by: string | null;
  assigned_to: string | null;
  resolved_at: string | null;
  closed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface TicketMessageRow {
  id: string;
  body: string;
  internal: boolean;
  created_at: string;
  author_id: string | null;
  author: { id: string; full_name: string; role: string } | null;
}
