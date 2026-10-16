"use server";

import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { actionUser, dbErrorMessage, fail, ok, type ActionResult } from "@/lib/actions";

/**
 * Confidential payment-concern reports (e.g. "someone asked me to pay a
 * personal UPI ID"). Anyone signed in may report; only the founder can read
 * them. The database enforces both.
 */
const reportSchema = z.object({
  message: z.string().trim().min(10, "Please describe what happened (at least 10 characters).").max(2000, "Keep it under 2000 characters."),
  projectId: z.union([z.uuid(), z.literal("")]).default(""),
});

export async function reportPaymentConcernAction(input: unknown): Promise<ActionResult<{ reference: string }>> {
  const auth = await actionUser(undefined, { allowClient: true });
  if (auth.error) return auth.error;
  const parsed = reportSchema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0].message);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("report_payment_concern", {
    p_message: parsed.data.message,
    p_project_id: parsed.data.projectId || null,
  });
  if (error) return fail(dbErrorMessage(error, "report_payment_concern"));
  return ok({ reference: String(data) }, `Sent privately to the founder (reference ${String(data)}).`);
}

const updateSchema = z.object({
  id: z.uuid(),
  status: z.enum(["open", "investigating", "resolved"]),
  note: z.string().trim().max(2000).default(""),
});

export async function updatePaymentConcernAction(input: unknown): Promise<ActionResult> {
  const auth = await actionUser("audit.view");
  if (auth.error) return auth.error;
  const parsed = updateSchema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0].message);
  const supabase = await createClient();
  const { error } = await supabase.rpc("update_payment_concern", {
    p_id: parsed.data.id,
    p_status: parsed.data.status,
    p_note: parsed.data.note || null,
  });
  if (error) return fail(dbErrorMessage(error, "update_payment_concern"));
  return ok(undefined, "Report updated");
}
