"use server";

import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { actionUser, dbErrorMessage, fail, ok, type ActionResult } from "@/lib/actions";
import { ANNOUNCEMENT_AUDIENCES, CALL_OUTCOMES, NOTE_LIMITS, TASK_AUDIENCES } from "@/lib/domain/workspace";

const uuid = z.uuid();

/* ------------------------------------------------------------------ notes */

export async function addNoteAction(body: string, kind: "note" | "todo" = "todo"): Promise<ActionResult> {
  const auth = await actionUser();
  if (auth.error) return auth.error;
  const text = String(body ?? "").trim();
  if (text.length < 2 || text.length > NOTE_LIMITS.maxLength) return fail(`Write between 2 and ${NOTE_LIMITS.maxLength} characters.`);
  const supabase = await createClient();
  const { error } = await supabase.rpc("add_my_note", { p_body: text, p_kind: kind === "note" ? "note" : "todo" });
  if (error) return fail(dbErrorMessage(error, "add_my_note"));
  return ok(undefined, "Added");
}

export async function setNoteDoneAction(noteId: string, done: boolean): Promise<ActionResult> {
  const auth = await actionUser();
  if (auth.error) return auth.error;
  if (!uuid.safeParse(noteId).success) return fail("Invalid note.");
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_my_note_done", { p_note_id: noteId, p_done: Boolean(done) });
  if (error) return fail(dbErrorMessage(error, "set_my_note_done"));
  return ok(undefined, done ? "Done ✓" : "Marked not done");
}

export async function deleteNoteAction(noteId: string): Promise<ActionResult> {
  const auth = await actionUser();
  if (auth.error) return auth.error;
  if (!uuid.safeParse(noteId).success) return fail("Invalid note.");
  const supabase = await createClient();
  const { error } = await supabase.rpc("delete_my_note", { p_note_id: noteId });
  if (error) return fail(dbErrorMessage(error, "delete_my_note"));
  return ok(undefined, "Deleted");
}

/* ------------------------------------------------------------------ tasks */

const taskSchema = z
  .object({
    title: z.string().trim().min(3, "Give the task a short title.").max(140),
    details: z.string().trim().max(1000),
    audience: z.enum(TASK_AUDIENCES),
    assigneeId: z.union([uuid, z.literal("")]),
    dueOn: z.union([z.iso.date(), z.literal("")]),
    priority: z.enum(["normal", "high"]),
  })
  .refine((v) => v.audience !== "person" || v.assigneeId !== "", { message: "Choose the person.", path: ["assigneeId"] });

export async function createTaskAction(input: z.input<typeof taskSchema>): Promise<ActionResult> {
  const auth = await actionUser("tasks.assign");
  if (auth.error) return auth.error;
  const parsed = taskSchema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Please check the task.");
  const d = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("create_task", {
    p_title: d.title,
    p_details: d.details,
    p_audience: d.audience,
    p_assignee_id: d.audience === "person" ? d.assigneeId : null,
    p_due_on: d.dueOn || null,
    p_priority: d.priority,
    p_project_id: null,
  });
  if (error) return fail(dbErrorMessage(error, "create_task"));
  return ok(undefined, "Task sent");
}

export async function setTaskDoneAction(taskId: string, done: boolean): Promise<ActionResult> {
  const auth = await actionUser();
  if (auth.error) return auth.error;
  if (!uuid.safeParse(taskId).success) return fail("Invalid task.");
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_task_done", { p_task_id: taskId, p_done: Boolean(done) });
  if (error) return fail(dbErrorMessage(error, "set_task_done"));
  return ok(undefined, done ? "Task done ✓" : "Task reopened");
}

export async function cancelTaskAction(taskId: string): Promise<ActionResult> {
  const auth = await actionUser("tasks.assign");
  if (auth.error) return auth.error;
  if (!uuid.safeParse(taskId).success) return fail("Invalid task.");
  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_task", { p_task_id: taskId });
  if (error) return fail(dbErrorMessage(error, "cancel_task"));
  return ok(undefined, "Task cancelled");
}

/* ------------------------------------------------------------------ announcements */

const announcementSchema = z
  .object({
    title: z.string().trim().min(3, "Write a short headline.").max(120),
    body: z.string().trim().max(1500),
    audience: z.enum(ANNOUNCEMENT_AUDIENCES),
    personId: z.union([uuid, z.literal("")]),
    important: z.boolean(),
    showDays: z.number().int().min(1).max(60),
  })
  .refine((v) => v.audience !== "person" || v.personId !== "", { message: "Choose the person.", path: ["personId"] });

export async function createAnnouncementAction(input: z.input<typeof announcementSchema>): Promise<ActionResult> {
  const auth = await actionUser("announcements.post");
  if (auth.error) return auth.error;
  const parsed = announcementSchema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Please check the announcement.");
  const d = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("create_announcement", {
    p_title: d.title,
    p_body: d.body,
    p_audience: d.audience,
    p_person_id: d.audience === "person" ? d.personId : null,
    p_important: d.important,
    p_show_days: d.showDays,
  });
  if (error) return fail(dbErrorMessage(error, "create_announcement"));
  return ok(undefined, "Announcement sent");
}

export async function withdrawAnnouncementAction(id: string): Promise<ActionResult> {
  const auth = await actionUser("announcements.post");
  if (auth.error) return auth.error;
  if (!uuid.safeParse(id).success) return fail("Invalid announcement.");
  const supabase = await createClient();
  const { error } = await supabase.rpc("withdraw_announcement", { p_announcement_id: id });
  if (error) return fail(dbErrorMessage(error, "withdraw_announcement"));
  return ok(undefined, "Announcement removed from dashboards");
}

/** Everyone, clients included: "Got it" on an announcement. */
export async function markAnnouncementReadAction(id: string): Promise<ActionResult> {
  const auth = await actionUser(undefined, { allowClient: true });
  if (auth.error) return auth.error;
  if (!uuid.safeParse(id).success) return fail("Invalid announcement.");
  const supabase = await createClient();
  const { error } = await supabase.rpc("mark_announcement_read", { p_announcement_id: id });
  if (error) return fail(dbErrorMessage(error, "mark_announcement_read"));
  return ok(undefined, "Got it");
}

/* ------------------------------------------------------------------ calls */

const callSchema = z.object({
  leadId: uuid,
  outcome: z.enum(CALL_OUTCOMES),
  note: z.string().trim().max(500),
  callbackAt: z.union([z.iso.datetime({ offset: true }), z.literal("")]),
});

export async function recordCallAction(input: z.input<typeof callSchema>): Promise<ActionResult<{ status: string }>> {
  const auth = await actionUser("leads.view");
  if (auth.error) return auth.error;
  const parsed = callSchema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Please check the call details.");
  const d = parsed.data;
  if (d.outcome === "call_back" && !d.callbackAt) return fail("Choose when to call back.");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("record_lead_call", {
    p_lead_id: d.leadId,
    p_outcome: d.outcome,
    p_note: d.note || null,
    p_callback_at: d.callbackAt || null,
  });
  if (error) return fail(dbErrorMessage(error, "record_lead_call"));
  return ok({ status: String(data) }, "Saved ✓");
}
