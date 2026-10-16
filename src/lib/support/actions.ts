"use server";

import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { actionUser, dbErrorMessage, fail, ok, type ActionResult } from "@/lib/actions";
import { TICKET_KINDS, TICKET_STATUSES } from "@/lib/domain/support";
import { PRIORITIES } from "@/lib/validation/intake";

/** Support requests: shared by staff (support desk) and clients (portal). The database checks access. */

const ticketSchema = z.object({
  projectId: z.uuid({ error: "Choose a project." }),
  kind: z.enum(TICKET_KINDS, { error: "Choose the type of request." }),
  title: z.string().trim().min(3, "Give it a short title (at least 3 characters).").max(200),
  description: z.string().trim().max(5000, "Keep the description under 5000 characters."),
  priority: z.enum(PRIORITIES).default("normal"),
  preferredTime: z.string().trim().max(200).default(""),
});

export async function createTicketAction(input: unknown): Promise<ActionResult<{ ticketId: string }>> {
  const auth = await actionUser(undefined, { allowClient: true });
  if (auth.error) return auth.error;
  const parsed = ticketSchema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0].message);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_support_ticket", {
    p_project_id: parsed.data.projectId,
    p_kind: parsed.data.kind,
    p_title: parsed.data.title,
    p_description: parsed.data.description,
    // Clients cannot mark their own requests urgent; staff triage priority.
    p_priority: auth.user.role === "client" && parsed.data.priority === "urgent" ? "high" : parsed.data.priority,
    p_preferred_time: parsed.data.preferredTime || null,
  });
  if (error) return fail(dbErrorMessage(error, "create_support_ticket"));
  return ok({ ticketId: data as string }, "Request sent. You will be notified when the team replies.");
}

export async function addTicketMessageAction(ticketId: string, body: string, internal: boolean): Promise<ActionResult> {
  const auth = await actionUser(undefined, { allowClient: true });
  if (auth.error) return auth.error;
  if (!z.uuid().safeParse(ticketId).success) return fail("Invalid request.");
  const text = body.trim();
  if (!text) return fail("Write a message first.");
  const supabase = await createClient();
  const { error } = await supabase.rpc("add_ticket_message", {
    p_ticket_id: ticketId,
    p_body: text.slice(0, 5000),
    p_internal: auth.user.role === "client" ? false : internal,
  });
  if (error) return fail(dbErrorMessage(error, "add_ticket_message"));
  return ok(undefined, internal ? "Internal note added" : "Reply sent");
}

const updateSchema = z.object({
  status: z.enum(TICKET_STATUSES).nullable(),
  priority: z.enum(PRIORITIES).nullable(),
  assignedTo: z.uuid().nullable(),
});

export async function updateTicketAction(ticketId: string, input: unknown): Promise<ActionResult> {
  const auth = await actionUser(undefined, { allowClient: true });
  if (auth.error) return auth.error;
  const parsed = updateSchema.safeParse(input);
  if (!z.uuid().safeParse(ticketId).success || !parsed.success) return fail("Invalid update.");
  const supabase = await createClient();
  const { error } = await supabase.rpc("update_support_ticket", {
    p_ticket_id: ticketId,
    p_status: parsed.data.status,
    p_priority: parsed.data.priority,
    p_assigned_to: parsed.data.assignedTo,
  });
  if (error) return fail(dbErrorMessage(error, "update_support_ticket"));
  return ok(undefined, "Request updated");
}
