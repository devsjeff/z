import type { BusinessCategory } from "@/lib/domain/page-templates";

export const LEAD_SERVICES = ["website", "ecommerce", "custom_software", "redesign", "maintenance", "other"] as const;
export type LeadService = (typeof LEAD_SERVICES)[number];

export const SERVICE_LABELS: Record<LeadService, string> = {
  website: "Business website",
  ecommerce: "Online store (e-commerce)",
  custom_software: "Custom business software",
  redesign: "Redesign my current website",
  maintenance: "Website maintenance / support",
  other: "Something else",
};

export const LEAD_STATUS_LABELS: Record<string, string> = {
  new: "New",
  contacted: "Contacted",
  qualified: "Qualified",
  converted: "Converted",
  lost: "Lost",
};

export const LEAD_STATUS_TONE: Record<string, "danger" | "info" | "warning" | "success" | "muted"> = {
  new: "danger",
  contacted: "info",
  qualified: "warning",
  converted: "success",
  lost: "muted",
};

export interface LeadRow {
  id: string;
  reference: string;
  name: string;
  phone: string;
  email: string;
  business_name: string;
  category: BusinessCategory | null;
  city: string;
  service: LeadService;
  template_id: string | null;
  message: string;
  source: "direct" | "agent_link";
  referred_by: string | null;
  status: string;
  assigned_to: string | null;
  project_id: string | null;
  internal_note: string;
  created_at: string;
  agent?: { full_name: string } | null;
  assignee?: { full_name: string } | null;
}

/** Referral codes are 8 upper-case letters/digits (see profiles.referral_code). */
export const REFERRAL_CODE_PATTERN = /^[A-Z0-9]{8}$/;
export const REFERRAL_COOKIE = "zep_ref";
