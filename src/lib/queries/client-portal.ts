import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { ProjectStatus } from "@/lib/domain/project-status";
import type { PaymentKind, PaymentStatus } from "@/lib/domain/payments";

/** Customer-safe project data returned by public.get_client_projects / get_client_project. */
export interface ClientProject {
  id: string;
  reference: string;
  title: string;
  business_name: string;
  status: ProjectStatus;
  progress_percent: number;
  deadline: string | null;
  preview_url: string | null;
  live_url: string | null;
  updated_at: string;
  package_name: string;
  quote_amount: number | null;
  design: { name: string; slug?: string | null } | null;
  open_tickets: number;
  payment_summary?: {
    total: number | null;
    paid: number;
    balance: number;
    next_payment: { kind: PaymentKind; amount: number; status: PaymentStatus; pay_url: string | null } | null;
  };
  pages?: string[];
  timeline?: { status: ProjectStatus; at: string }[];
  payments?: {
    reference: string;
    kind: PaymentKind;
    amount: number;
    amount_paid: number;
    amount_refunded: number;
    currency: string;
    status: PaymentStatus;
    mode: string | null;
    pay_url: string | null;
  }[];
}

export async function getClientProjects(): Promise<{ projects: ClientProject[]; error: { code?: string } | null }> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_client_projects");
  return { projects: (data ?? []) as ClientProject[], error };
}

export async function getClientProject(id: string): Promise<{ project: ClientProject | null; error: { code?: string } | null }> {
  if (!/^[0-9a-f-]{36}$/.test(id)) return { project: null, error: null };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_client_project", { p_project_id: id });
  return { project: (data as ClientProject | null) ?? null, error: error?.code === "P0002" ? null : error };
}
