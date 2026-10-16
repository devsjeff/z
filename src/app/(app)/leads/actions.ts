"use server";

import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { actionUser, dbErrorMessage, fail, ok, type ActionResult } from "@/lib/actions";

const uuid = z.uuid();
const LEAD_STATUSES = ["new", "contacted", "qualified", "lost"] as const;

export async function updateLeadAction(leadId: string, input: { status?: string | null; assignedTo?: string | null; note?: string | null }): Promise<ActionResult> {
  const auth = await actionUser("leads.view");
  if (auth.error) return auth.error;
  if (!uuid.safeParse(leadId).success) return fail("Invalid enquiry.");
  const status = input.status && (LEAD_STATUSES as readonly string[]).includes(input.status) ? input.status : null;
  const assignedTo = input.assignedTo && uuid.safeParse(input.assignedTo).success ? input.assignedTo : null;
  const supabase = await createClient();
  const { error } = await supabase.rpc("update_lead", {
    p_lead_id: leadId,
    p_status: status,
    p_assigned_to: assignedTo,
    p_internal_note: typeof input.note === "string" ? input.note.slice(0, 2000) : null,
  });
  if (error) return fail(dbErrorMessage(error, "update_lead"));
  return ok(undefined, "Enquiry updated");
}

export async function convertLeadAction(leadId: string): Promise<ActionResult<{ projectId: string }>> {
  const auth = await actionUser("leads.view");
  if (auth.error) return auth.error;
  if (!uuid.safeParse(leadId).success) return fail("Invalid enquiry.");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("convert_lead_to_project", { p_lead_id: leadId });
  if (error) return fail(dbErrorMessage(error, "convert_lead_to_project"));
  return ok({ projectId: data as string }, "Draft request created from the enquiry");
}

export async function setAttributionAction(projectId: string, acquisition: string, agentId: string | null): Promise<ActionResult> {
  const auth = await actionUser("project.attribution");
  if (auth.error) return auth.error;
  if (!uuid.safeParse(projectId).success || !["agent", "direct", "agent_referral"].includes(acquisition)) return fail("Invalid request.");
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_project_acquisition", {
    p_project_id: projectId,
    p_acquisition: acquisition,
    p_agent_id: acquisition === "direct" ? null : agentId,
  });
  if (error) return fail(dbErrorMessage(error, "set_project_acquisition"));
  return ok(undefined, "Attribution updated");
}
