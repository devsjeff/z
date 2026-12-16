"use server";

import { upiBlockMessage } from "@/lib/payouts/upi-gate";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { actionUser, dbErrorMessage, fail, ok, type ActionResult } from "@/lib/actions";
import { parsePhone, PHONE_HELP } from "@/lib/domain/contact";
import { BUSINESS_CATEGORIES } from "@/lib/domain/page-templates";
import { LEAD_SERVICES, LEAD_STATUSES, LOGGABLE_ACTIVITY_KINDS, type LeadDuplicate } from "@/lib/domain/leads";
import { getTemplate } from "@/lib/site-templates/catalog";

const uuid = z.uuid();
const isoDate = z.iso.date();
const note = z.string().trim().max(2000).nullish();
const optionalDate = z.union([isoDate, z.literal("")]).nullish().transform((v) => v || null);

/** Notify management only after Sales explicitly confirms the client asked for a call. */
export async function requestLeadDiscussionAction(leadId: string, reason?: string): Promise<ActionResult> {
  const auth = await actionUser("leads.view");
  if (auth.error) return auth.error;
  if (auth.user.role !== "sales") return fail("Only the Sales owner can request this callback.");
  const parsed = z.object({ leadId: uuid, reason: z.string().trim().max(500) }).safeParse({ leadId, reason: reason ?? "" });
  if (!parsed.success) return fail("Check the callback note and try again.");
  const supabase = await createClient();
  const { error } = await supabase.rpc("request_lead_discussion", {
    p_lead_id: parsed.data.leadId,
    p_note: parsed.data.reason || null,
  });
  if (error) return fail(dbErrorMessage(error, "request_lead_discussion"));
  revalidatePath(`/leads/${parsed.data.leadId}`);
  revalidatePath("/leads");
  revalidatePath("/dashboard");
  return ok(undefined, "Management has been asked to call this client.");
}

export async function setLeadStatusAction(leadId: string, status: string, reason?: string | null): Promise<ActionResult> {
  const auth = await actionUser("leads.view");
  if (auth.error) return auth.error;
  const parsed = z.object({ leadId: uuid, status: z.enum(LEAD_STATUSES), reason: note }).safeParse({ leadId, status, reason });
  if (!parsed.success) return fail("Invalid request.");
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_lead_status", { p_lead_id: leadId, p_status: parsed.data.status, p_note: parsed.data.reason ?? null });
  if (error) return fail(dbErrorMessage(error, "set_lead_status"));
  return ok(undefined, "Status updated");
}

export async function assignLeadAction(leadId: string, ownerId: string | null, reason?: string | null): Promise<ActionResult> {
  const auth = await actionUser("leads.manage");
  if (auth.error) return auth.error;
  const parsed = z.object({ leadId: uuid, ownerId: uuid.nullable(), reason: note }).safeParse({ leadId, ownerId: ownerId || null, reason });
  if (!parsed.success) return fail("Invalid request.");
  const supabase = await createClient();
  const { error } = await supabase.rpc("assign_lead", { p_lead_id: leadId, p_owner: parsed.data.ownerId, p_note: parsed.data.reason ?? null });
  if (error) return fail(dbErrorMessage(error, "assign_lead"));
  return ok(undefined, parsed.data.ownerId ? "Owner changed" : "Enquiry unassigned");
}

export async function setFollowUpAction(leadId: string, date: string | null, reason?: string | null): Promise<ActionResult> {
  const auth = await actionUser("leads.view");
  if (auth.error) return auth.error;
  const parsed = z.object({ leadId: uuid, date: optionalDate, reason: note }).safeParse({ leadId, date, reason });
  if (!parsed.success) return fail("Choose a valid date.");
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_lead_follow_up", { p_lead_id: leadId, p_follow_up_on: parsed.data.date, p_note: parsed.data.reason ?? null });
  if (error) return fail(dbErrorMessage(error, "set_lead_follow_up"));
  return ok(undefined, parsed.data.date ? "Follow-up planned" : "Follow-up cleared");
}

export async function logLeadActivityAction(leadId: string, input: { kind: string; body: string; followUpOn?: string | null }): Promise<ActionResult> {
  const auth = await actionUser("leads.view");
  if (auth.error) return auth.error;
  const parsed = z
    .object({ leadId: uuid, kind: z.enum(LOGGABLE_ACTIVITY_KINDS), body: z.string().trim().max(2000, "Keep it under 2000 characters."), followUpOn: optionalDate })
    .safeParse({ leadId, ...input });
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Invalid request.");
  if (parsed.data.kind === "note" && parsed.data.body === "") return fail("Please write the note.");
  const supabase = await createClient();
  const { error } = await supabase.rpc("log_lead_activity", {
    p_lead_id: leadId,
    p_kind: parsed.data.kind,
    p_body: parsed.data.body,
    p_follow_up_on: parsed.data.followUpOn,
  });
  if (error) return fail(dbErrorMessage(error, "log_lead_activity"));
  return ok(undefined, "Added to the history");
}

const newLeadSchema = z.object({
  name: z.string().trim().min(1, "Enter the customer's name.").max(120),
  phone: z.string().trim().refine((v) => parsePhone(v) !== null, PHONE_HELP),
  email: z
    .string()
    .trim()
    .max(254)
    .refine((v) => v === "" || z.email().safeParse(v).success, "Enter a valid email address."),
  businessName: z.string().trim().max(160),
  category: z.union([z.enum(BUSINESS_CATEGORIES), z.literal("")]),
  city: z.string().trim().max(120),
  businessLinks: z.string().trim().max(1000, "Keep business links under 1000 characters."),
  service: z.enum(LEAD_SERVICES, { error: "Choose the service the customer needs." }),
  message: z.string().trim().max(2000),
  ownerId: z.union([uuid, z.literal("")]),
  followUpOn: z.union([isoDate, z.literal("")]),
  templateId: z.string().trim().max(80),
  status: z.enum(["new", "contacted", "qualified"]),
  requestType: z.enum(["project", "discussion"]),
}).superRefine((value, ctx) => {
  if (value.requestType === "project" && value.email === "") {
    ctx.addIssue({ code: "custom", path: ["email"], message: "Client email is required for account setup and project updates." });
  }
  if (value.message.length + value.businessLinks.length + (value.businessLinks ? 19 : 0) > 2000) {
    ctx.addIssue({ code: "custom", path: ["businessLinks"], message: "Shorten the notes or links so they fit in the enquiry record." });
  }
});
export type NewLeadInput = z.input<typeof newLeadSchema>;

export async function createLeadAction(input: NewLeadInput): Promise<ActionResult<{ id: string }>> {
  const auth = await actionUser("leads.view");
  if (auth.error) return auth.error;
  const blocked = await upiBlockMessage(auth.user);
  if (blocked) return fail(blocked);
  const parsed = newLeadSchema.safeParse(input);
  if (!parsed.success) {
    const fieldErrors = Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), i.message]));
    return fail("Please check the highlighted fields.", fieldErrors);
  }
  const d = parsed.data;
  if (d.templateId && !getTemplate(d.templateId)) return fail("Choose a design from the template gallery.");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_lead", {
    p_lead: {
      name: d.name,
      phone: parsePhone(d.phone)?.display ?? d.phone,
      email: d.email,
      business_name: d.businessName,
      category: d.category,
      city: d.city,
      service: d.requestType === "discussion" ? "other" : d.service,
      request_type: d.requestType,
      template_id: d.templateId || null,
      message: [d.message, d.businessLinks && `Business links:\n${d.businessLinks}`].filter(Boolean).join("\n\n"),
      // The database ignores owner_id unless the caller is a manager or founder.
      owner_id: d.ownerId,
      follow_up_on: d.followUpOn,
      status: d.status,
    },
  });
  if (error) return fail(dbErrorMessage(error, "create_lead"));
  const id = data as string;
  if (d.requestType === "discussion" && auth.user.role === "sales") {
    const { error: discussionError } = await supabase.rpc("request_lead_discussion", {
      p_lead_id: id,
      p_note: d.message || null,
    });
    if (discussionError) {
      return ok({ id }, "Contact saved privately, but management was not notified. Open the record and choose ‘Ask management to call’ to retry.");
    }
    revalidatePath("/leads");
    revalidatePath("/dashboard");
    return ok({ id }, "Management callback requested. Your referral stays attached.");
  }
  return ok({ id }, "Enquiry added");
}

export async function findDuplicatesAction(phone: string, excludeId?: string | null): Promise<ActionResult<LeadDuplicate[]>> {
  const auth = await actionUser("leads.view", { allowWhileViewing: true });
  if (auth.error) return auth.error;
  if (typeof phone !== "string" || phone.length > 30 || (excludeId && !uuid.safeParse(excludeId).success)) return fail("Invalid request.");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("find_lead_duplicates", { p_phone: phone, p_exclude: excludeId || null });
  if (error) return fail(dbErrorMessage(error, "find_lead_duplicates"));
  return ok((data ?? []) as LeadDuplicate[]);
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

export async function setAttributionAction(projectId: string, acquisition: string, agentId: string | null, reason: string): Promise<ActionResult> {
  const auth = await actionUser("project.attribution");
  if (auth.error) return auth.error;
  if (!uuid.safeParse(projectId).success || !["agent", "direct", "agent_referral"].includes(acquisition)) return fail("Invalid request.");
  if (reason.trim().length < 10) return fail("Explain why the attribution is being changed (at least 10 characters).");
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_project_acquisition", {
    p_project_id: projectId,
    p_acquisition: acquisition,
    p_agent_id: acquisition === "direct" ? null : agentId,
    p_reason: reason.trim().slice(0, 1000),
  });
  if (error) return fail(dbErrorMessage(error, "set_project_acquisition"));
  return ok(undefined, "Attribution updated");
}

export async function resolveAttributionReviewAction(reviewId: string, status: "resolved" | "dismissed", resolution: string): Promise<ActionResult> {
  const auth = await actionUser("project.attribution");
  if (auth.error) return auth.error;
  if (!uuid.safeParse(reviewId).success || !["resolved", "dismissed"].includes(status)) return fail("Invalid request.");
  if (resolution.trim().length < 5) return fail("Write what was decided.");
  const supabase = await createClient();
  const { error } = await supabase.rpc("resolve_attribution_review", {
    p_review_id: reviewId,
    p_status: status,
    p_resolution: resolution.trim().slice(0, 1000),
  });
  if (error) return fail(dbErrorMessage(error, "resolve_attribution_review"));
  return ok(undefined, status === "resolved" ? "Marked as resolved" : "Dismissed");
}
