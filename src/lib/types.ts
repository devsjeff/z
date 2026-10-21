/**
 * Row shapes returned by the Supabase queries in this app. Hand-written to
 * match supabase/migrations; regenerate full types with `npm run db:types`
 * once a Supabase project is linked.
 */
import type { Role } from "@/lib/domain/roles";
import type { ProjectStatus } from "@/lib/domain/project-status";
import type { BusinessCategory } from "@/lib/domain/page-templates";
import type { IssueStatus, PaymentKind, PaymentStatus, RefundStatus } from "@/lib/domain/payments";
import type { Priority } from "@/lib/validation/intake";
import type { AssetKind } from "@/lib/domain/uploads";
import type { TemplateSnapshot } from "@/lib/site-templates/types";

export interface ProfileRow {
  id: string;
  email: string;
  full_name: string;
  role: Role;
  phone: string | null;
  is_active: boolean;
  created_at: string;
  last_invited_at: string | null;
  invite_revoked_at?: string | null;
  deactivated_at: string | null;
}

export interface PersonRef {
  id: string;
  full_name: string;
}

export interface ClientRow {
  id: string;
  contact_name: string;
  business_name: string;
  phone: string;
  email: string;
  category: BusinessCategory;
  city: string;
  state: string;
  pincode: string;
  address: string;
  reference_url: string | null;
}

export interface ProjectRow {
  id: string;
  reference: string;
  client_id: string;
  title: string;
  requirements: string;
  package_name: string;
  budget_estimate: number | null;
  quote_amount: number | null;
  /** 0 = existing contract retained its old payment rules; 1 = staged plan. */
  payment_plan_version?: 0 | 1;
  reference_urls: string[];
  page_mode: "default" | "custom";
  confirmed: boolean;
  original_submission: ProjectSnapshot | null;
  design_mode: "template" | "custom" | null;
  template_id: string | null;
  template_version: number | null;
  template_snapshot: TemplateSnapshot | null;
  sales_agent_id: string;
  developer_id: string | null;
  /** Optional second developer (20261019 migration). */
  co_developer_id?: string | null;
  /** Website enquiry this project came from (20261018 migration). */
  lead_id?: string | null;
  manager_id: string | null;
  status: ProjectStatus;
  status_before_hold: ProjectStatus | null;
  priority: Priority;
  deadline: string | null;
  progress_percent: number;
  /** Internal company GitHub repository; never returned by client portal RPCs. */
  repo_url: string | null;
  preview_url: string | null;
  live_url: string | null;
  created_at: string;
  updated_at: string;
  submitted_at: string | null;
  delivered_at: string | null;
  completed_at: string | null;
  last_activity_at: string;
}

export interface ProjectSnapshot {
  client: Omit<ClientRow, "id" | "state" | "pincode" | "address"> & Partial<Pick<ClientRow, "state" | "pincode" | "address">>;
  design?: { mode: string | null; template_id: string | null; template_version: number | null; template_name: string | null };
  title: string;
  requirements: string;
  package_name: string;
  budget_estimate: number | null;
  quote_amount?: number | null;
  reference_urls: string[];
  deadline: string | null;
  priority: Priority;
  page_mode: string;
  pages: string[];
}

export interface ProjectPageRow {
  id: string;
  name: string;
  slug: string;
  sort_order: number;
  is_default: boolean;
}

export interface ProjectAssetRow {
  id: string;
  kind: AssetKind;
  original_name: string;
  mime_type: string;
  size_bytes: number;
  created_at: string;
  uploaded_by: string;
}

export interface ProjectUpdateRow {
  id: string;
  kind: "progress" | "comment" | "blocker" | "revision_request" | "review_note" | "requirement_change" | "delivery";
  visibility: "everyone" | "internal";
  body: string;
  created_at: string;
  author: PersonRef | null;
}

export interface StatusHistoryRow {
  id: string;
  from_status: ProjectStatus | null;
  to_status: ProjectStatus;
  note: string | null;
  created_at: string;
  changed_by_profile: PersonRef | null;
}

export interface RequirementChangeRow {
  id: string;
  reason: string;
  before: Record<string, unknown>;
  after: Record<string, unknown>;
  created_at: string;
  changed_by_profile: PersonRef | null;
}

export interface PaymentRow {
  id: string;
  reference: string;
  project_id: string;
  kind: PaymentKind;
  description: string;
  amount: number;
  currency: string;
  status: PaymentStatus;
  mode: "simulated" | "test" | "live" | null;
  requested_by: string;
  approved_by: string | null;
  approved_at: string | null;
  rejected_at: string | null;
  rejection_reason: string | null;
  notify_customer: boolean;
  razorpay_payment_link_id: string | null;
  razorpay_order_id: string | null;
  razorpay_payment_id: string | null;
  payment_link_url: string | null;
  link_expires_at: string | null;
  amount_paid: number;
  amount_refunded: number;
  paid_at: string | null;
  last_event_at: string | null;
  last_error: string | null;
  created_at: string;
}

export interface RefundRow {
  id: string;
  reference: string;
  payment_id: string;
  project_id: string;
  amount: number;
  reason: string;
  status: RefundStatus;
  requested_by: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  review_note: string | null;
  razorpay_refund_id: string | null;
  submitted_at: string | null;
  processed_at: string | null;
  failure_reason: string | null;
  external: boolean;
  created_at: string;
}

export interface WebhookEventRow {
  id: string;
  provider_event_id: string;
  event_type: string;
  status: "received" | "processed" | "ignored" | "failed";
  outcome: string | null;
  summary: Record<string, unknown>;
  received_at: string;
  processed_at: string | null;
}

export interface IssueRow {
  id: string;
  reference: string;
  project_id: string;
  payment_id: string | null;
  title: string;
  description: string;
  priority: Priority;
  status: IssueStatus;
  source: "manual" | "system";
  assigned_to: string | null;
  created_by: string | null;
  updated_by: string | null;
  technical_resolved_at: string | null;
  technical_resolved_by: string | null;
  resolution_summary: string | null;
  resolved_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface NotificationRow {
  id: string;
  title: string;
  body: string;
  link: string | null;
  read_at: string | null;
  created_at: string;
}

export interface AuditRow {
  id: string;
  action: string;
  entity_type: string;
  entity_id: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
  actor: PersonRef | null;
}
