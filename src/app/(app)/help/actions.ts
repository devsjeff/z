"use server";

import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { actionUser, dbErrorMessage, fail, ok, type ActionResult } from "@/lib/actions";
import { FEEDBACK_KEYS } from "@/lib/domain/workspace";

const schema = z.object({
  answers: z.partialRecord(z.enum(FEEDBACK_KEYS), z.enum(["yes", "no", "unsure"])),
  missing: z.string().trim().max(1000),
  easier: z.string().trim().max(1000),
});

export async function submitFeedbackAction(input: z.input<typeof schema>): Promise<ActionResult> {
  const auth = await actionUser();
  if (auth.error) return auth.error;
  const parsed = schema.safeParse(input);
  if (!parsed.success) return fail("Please check your answers.");
  const supabase = await createClient();
  const { error } = await supabase.rpc("submit_app_feedback", {
    p_answers: parsed.data.answers,
    p_missing: parsed.data.missing,
    p_easier: parsed.data.easier,
  });
  if (error) return fail(dbErrorMessage(error, "submit_app_feedback"));
  return ok(undefined, "Thank you! Your feedback was sent.");
}
