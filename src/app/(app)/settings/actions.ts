"use server";

import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { actionUser, dbErrorMessage, fail, ok, type ActionResult } from "@/lib/actions";
import { getPublicEnv } from "@/lib/env";
import { PRIORITIES } from "@/lib/validation/intake";

export async function updateProfileAction(fullName: string, phone: string): Promise<ActionResult> {
  const auth = await actionUser();
  if (auth.error) return auth.error;
  const supabase = await createClient();
  const { error } = await supabase.rpc("update_my_profile", { p_full_name: fullName.slice(0, 120), p_phone: phone.slice(0, 25) });
  if (error) return fail(dbErrorMessage(error, "update_my_profile"));
  return ok(undefined, "Profile saved");
}

export async function sendMyPasswordLinkAction(): Promise<ActionResult> {
  const auth = await actionUser();
  if (auth.error) return auth.error;
  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(auth.user.email, {
    redirectTo: `${getPublicEnv().appUrl}/auth/confirm?next=/update-password`,
  });
  if (error) return fail("The email could not be sent. Please try again later.");
  return ok(undefined, `A password link was sent to ${auth.user.email}`);
}

const settingsSchema = z.object({
  agencyName: z.string().trim().min(1, "Enter the agency name.").max(120),
  defaultDeadlineDays: z.number().int().min(1).max(365),
  defaultPriority: z.enum(PRIORITIES),
});

export async function updateBusinessSettingsAction(input: unknown): Promise<ActionResult> {
  const auth = await actionUser("settings.manage");
  if (auth.error) return auth.error;
  const parsed = settingsSchema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0].message);
  const supabase = await createClient();
  for (const [key, value] of [
    ["agency_name", parsed.data.agencyName],
    ["default_deadline_days", parsed.data.defaultDeadlineDays],
    ["default_priority", parsed.data.defaultPriority],
  ] as const) {
    const { error } = await supabase.rpc("update_app_setting", { p_key: key, p_value: value });
    if (error) return fail(dbErrorMessage(error, "update_app_setting"));
  }
  return ok(undefined, "Business settings saved");
}

export async function markAllNotificationsReadAction(): Promise<ActionResult> {
  const auth = await actionUser();
  if (auth.error) return auth.error;
  const supabase = await createClient();
  const { error } = await supabase.rpc("mark_all_notifications_read");
  if (error) return fail(dbErrorMessage(error, "mark_all_notifications_read"));
  return ok(undefined, "All caught up");
}
