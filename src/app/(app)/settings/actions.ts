"use server";

import { z } from "zod";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { actionUser, dbErrorMessage, fail, ok, type ActionResult } from "@/lib/actions";
import { authEmailRedirect } from "@/lib/app-url";
import { PRIORITIES } from "@/lib/validation/intake";

export async function updateProfileAction(fullName: string, phone: string, city = "", district = ""): Promise<ActionResult> {
  const auth = await actionUser(undefined, { allowClient: true });
  if (auth.error) return auth.error;
  const supabase = await createClient();
  const { error } = await supabase.rpc("update_my_profile", {
    p_full_name: fullName.slice(0, 120),
    p_phone: phone.slice(0, 25),
    p_city: city.trim().slice(0, 80) || null,
    p_district: district.trim().slice(0, 80) || null,
  });
  if (error) return fail(dbErrorMessage(error, "update_my_profile"));
  return ok(undefined, "Profile saved");
}

export async function sendMyPasswordLinkAction(): Promise<ActionResult> {
  const auth = await actionUser(undefined, { allowClient: true });
  if (auth.error) return auth.error;
  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(auth.user.email, {
    redirectTo: await authEmailRedirect(),
  });
  if (error) return fail("The email could not be sent. Please try again later.");
  return ok(undefined, `A password link was sent to ${auth.user.email}`);
}

const settingsSchema = z.object({
  agencyName: z.string().trim().min(1, "Enter the agency name.").max(120),
  defaultDeadlineDays: z.number().int().min(1).max(365),
  defaultPriority: z.enum(PRIORITIES),
  commissionPercent: z.number().min(0, "Commission must be 0–50%.").max(50, "Commission must be 0–50%."),
  discountPercent: z.number().min(0, "Discount must be 0–50%.").max(50, "Discount must be 0–50%."),
  developerCapacity: z.number().int("Use a whole number.").min(1, "Capacity must be 1–20.").max(20, "Capacity must be 1–20."),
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
    // Internal only: never shown on the public website.
    ["agent_commission_percent", parsed.data.commissionPercent],
    ["direct_discount_percent", parsed.data.discountPercent],
    ["developer_capacity", parsed.data.developerCapacity],
  ] as const) {
    const { error } = await supabase.rpc("update_app_setting", { p_key: key, p_value: value });
    if (error?.message === "Unknown setting.") {
      return fail("Some settings were saved. The rest need the latest database update — ask the founder to run: npx supabase db push");
    }
    if (error) return fail(dbErrorMessage(error, "update_app_setting"));
  }
  return ok(undefined, "Business settings saved");
}

export async function markAllNotificationsReadAction(): Promise<ActionResult> {
  const auth = await actionUser(undefined, { allowClient: true });
  if (auth.error) return auth.error;
  const supabase = await createClient();
  const { error } = await supabase.rpc("mark_all_notifications_read");
  if (error) return fail(dbErrorMessage(error, "mark_all_notifications_read"));
  return ok(undefined, "All caught up");
}

const newPasswordSchema = z
  .string()
  .min(10, "Use at least 10 characters.")
  .max(72, "Use at most 72 characters.")
  .regex(/[A-Za-z]/, "Include at least one letter.")
  .regex(/[0-9]/, "Include at least one number.");

/** Change your own password while signed in. */
export async function changeOwnPasswordAction(password: string, confirm: string): Promise<ActionResult> {
  const auth = await actionUser(undefined, { allowClient: true });
  if (auth.error) return auth.error;
  const parsed = newPasswordSchema.safeParse(password);
  if (!parsed.success) return fail(parsed.error.issues[0].message);
  if (password !== confirm) return fail("The two passwords do not match.");
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: parsed.data });
  if (error) {
    const msg = error.message.toLowerCase();
    if (msg.includes("reauthentication") || msg.includes("recent")) return fail("For security, sign out and sign in again, then change your password.");
    if (msg.includes("same")) return fail("Choose a password different from your current one.");
    return fail("The password could not be changed. Try a longer password, or use the email link.");
  }
  // Revoke every device session, including the session making this request.
  const { error: signOutError } = await supabase.auth.signOut({ scope: "global" });
  if (signOutError) console.error("[settings] global sign-out failed after password change", { status: signOutError.status });
  redirect("/login?passwordChanged=1");
}
