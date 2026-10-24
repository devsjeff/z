import type { BusinessCategory } from "@/lib/domain/page-templates";

export const LEAD_SERVICES = ["website", "ecommerce", "custom_software", "redesign", "maintenance", "other"] as const;
export type LeadService = (typeof LEAD_SERVICES)[number];

export const LEAD_REQUEST_TYPES = ["project", "discussion"] as const;
export type LeadRequestType = (typeof LEAD_REQUEST_TYPES)[number];
export const LEAD_REQUEST_TYPE_LABELS: Record<LeadRequestType, string> = {
  project: "Website project",
  discussion: "Call requested",
};

export const SERVICE_LABELS: Record<LeadService, string> = {
  website: "Business website",
  ecommerce: "Online store (e-commerce)",
  custom_software: "Custom business software",
  redesign: "Redesign my current website",
  maintenance: "Website maintenance / support",
  other: "Something else",
};

/** CRM pipeline, in order. Same list as leads_status_check (SQL). */
export const LEAD_STATUSES = ["new", "contacted", "qualified", "quote_sent", "won", "lost"] as const;
export type LeadStatus = (typeof LEAD_STATUSES)[number];
export const OPEN_LEAD_STATUSES: readonly LeadStatus[] = ["new", "contacted", "qualified", "quote_sent"];

export const LEAD_STATUS_LABELS: Record<string, string> = {
  new: "New",
  contacted: "Contacted",
  qualified: "Qualified",
  quote_sent: "Quote sent",
  won: "Won",
  lost: "Lost",
};

/** Sales-facing language for the same CRM stages. */
export const SALES_LEAD_STATUS_LABELS: Record<string, string> = {
  new: "New contact",
  contacted: "Interested",
  qualified: "Ready to discuss",
  quote_sent: "Quote sent",
  won: "Project started",
  lost: "Closed",
};

export const LEAD_STATUS_TONE: Record<string, "danger" | "info" | "warning" | "success" | "muted" | "neutral"> = {
  new: "danger",
  contacted: "info",
  qualified: "warning",
  quote_sent: "neutral",
  won: "success",
  lost: "muted",
};

/** Plain-language meaning + next action for each enquiry stage. */
export const LEAD_STATUS_HELP: Record<LeadStatus, { meaning: string; next: string }> = {
  new: { meaning: "This enquiry just arrived. Nobody has spoken to the customer yet.", next: "Call or WhatsApp them, then move to Contacted." },
  contacted: { meaning: "Someone on the team has already reached the customer.", next: "Confirm they need a website and can pay, then mark Qualified." },
  qualified: { meaning: "They have a real need and look ready to buy.", next: "Prepare and send a quote, then mark Quote sent." },
  quote_sent: { meaning: "They have our price. We are waiting for a yes or no.", next: "Follow up on the date you set. If they agree, convert to a project (Won)." },
  won: { meaning: "They agreed. A project should exist (or be created from this enquiry).", next: "Open the project and keep it moving. This stage is final." },
  lost: { meaning: "They said no, went quiet, or chose someone else.", next: "You can reopen later if they come back. A short reason is required when marking Lost." },
};

/**
 * Allowed pipeline moves. Mirrors private.lead_transition_allowed (SQL);
 * tests/db/leads-crm.test.ts fails if they diverge. "Won" is final.
 */
export const LEAD_TRANSITIONS: Record<LeadStatus, readonly LeadStatus[]> = {
  new: ["contacted", "qualified", "quote_sent", "won", "lost"],
  contacted: ["qualified", "quote_sent", "won", "lost"],
  qualified: ["contacted", "quote_sent", "won", "lost"],
  quote_sent: ["qualified", "won", "lost"],
  won: [],
  lost: ["contacted", "qualified", "quote_sent"],
};

export function leadTransitionAllowed(from: string, to: string): boolean {
  return (LEAD_TRANSITIONS[from as LeadStatus] ?? []).includes(to as LeadStatus);
}

export function isOpenLead(status: string): boolean {
  return (OPEN_LEAD_STATUSES as readonly string[]).includes(status);
}

export function salesNotebookCounts(rows: Pick<LeadRow, "status" | "follow_up_on">[], today: string) {
  const open = rows.filter((lead) => isOpenLead(lead.status));
  return {
    pending: open.filter((lead) => !lead.follow_up_on || lead.follow_up_on <= today).length,
    contactLater: open.filter((lead) => Boolean(lead.follow_up_on && lead.follow_up_on > today)).length,
    completed: rows.filter((lead) => lead.status === "won").length,
  };
}

/** Activity kinds a person can log by hand (the rest are written by the system). */
export const LOGGABLE_ACTIVITY_KINDS = ["call", "whatsapp", "email", "meeting", "note"] as const;
export type LoggableActivityKind = (typeof LOGGABLE_ACTIVITY_KINDS)[number];

export const ACTIVITY_LABELS: Record<string, string> = {
  created: "Enquiry received",
  note: "Note",
  call: "Call",
  whatsapp: "WhatsApp",
  email: "Email",
  meeting: "Meeting",
  status_change: "Status changed",
  assignment: "Owner changed",
  follow_up: "Follow-up planned",
  converted: "Converted to project",
};

export const SOURCE_LABELS: Record<string, string> = {
  direct: "Website (direct)",
  agent_link: "Agent referral link",
  staff_entry: "Added by staff",
};

export type FollowUpState = "overdue" | "today" | "upcoming";

/** Where a follow-up date stands relative to today (YYYY-MM-DD strings). */
export function followUpState(followUpOn: string | null | undefined, status: string, today: string): FollowUpState | null {
  if (!followUpOn || !isOpenLead(status)) return null;
  if (followUpOn < today) return "overdue";
  if (followUpOn === today) return "today";
  return "upcoming";
}

/** Same key as leads.phone_key (SQL): the last 10 digits. */
export function phoneKey(phone: string | null | undefined): string {
  return (phone ?? "").replace(/\D/g, "").slice(-10);
}

export interface LeadRow {
  id: string;
  reference: string;
  name: string;
  phone: string;
  phone_key?: string;
  email: string;
  business_name: string;
  category: BusinessCategory | null;
  city: string;
  service: LeadService;
  template_id: string | null;
  request_type?: LeadRequestType;
  message: string;
  source: "direct" | "agent_link" | "staff_entry";
  referred_by: string | null;
  created_by?: string | null;
  status: string;
  assigned_to: string | null;
  project_id: string | null;
  internal_note: string;
  follow_up_on?: string | null;
  last_activity_at?: string | null;
  status_changed_at?: string | null;
  lost_reason?: string;
  created_at: string;
  agent?: { full_name: string } | null;
  assignee?: { full_name: string } | null;
  creator?: { full_name: string } | null;
}

export interface LeadActivityRow {
  id: string;
  kind: string;
  body: string;
  from_status: string | null;
  to_status: string | null;
  follow_up_on: string | null;
  created_at: string;
  actor: { full_name: string } | null;
  from_owner_profile: { full_name: string } | null;
  to_owner_profile: { full_name: string } | null;
}

export interface LeadDuplicate {
  id: string | null;
  reference: string | null;
  name: string | null;
  status: string | null;
  owner_name: string | null;
  created_at: string;
  visible: boolean;
}

/** Referral codes are 8 upper-case letters/digits (see profiles.referral_code). */
export const REFERRAL_CODE_PATTERN = /^[A-Z0-9]{8}$/;
export const REFERRAL_COOKIE = "zep_ref";
