"use server";

import { z } from "zod";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { actionUser, dbErrorMessage, fail, ok, type ActionResult } from "@/lib/actions";
import { authEmailRedirect } from "@/lib/app-url";
import { clearFirstPasswordFlag } from "@/lib/auth/clear-first-password";
import { PRIORITIES } from "@/lib/validation/intake";
import { isValidUpiFormat, normalizeUpi } from "@/lib/domain/upi";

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
  await clearFirstPasswordFlag(auth.user.id);
  // Revoke every device session, including the session making this request.
  const { error: signOutError } = await supabase.auth.signOut({ scope: "global" });
  if (signOutError) console.error("[settings] global sign-out failed after password change", { status: signOutError.status });
  redirect("/login?passwordChanged=1");
}

/**
 * Staff: add or change their own payout UPI ID. The browser must send the
 * explicit confirmation from the wrong-UPI warning; the database checks the
 * format again, records an audit event (masked), resets verification and
 * starts the cooling-off period.
 */
export async function setMyUpiAction(upiId: string, accountName: string, confirmed: boolean): Promise<ActionResult> {
  const auth = await actionUser();
  if (auth.error) return auth.error;
  if (confirmed !== true) return fail("Please read the warning and confirm that the UPI ID is correct and belongs to you.");
  const upi = normalizeUpi(String(upiId ?? ""));
  if (!isValidUpiFormat(upi)) return fail("Enter a UPI ID like name@bank (letters, numbers, dot, dash or underscore before the @).");
  const name = String(accountName ?? "").trim();
  if (name.length < 2 || name.length > 120) return fail("Enter the account holder name exactly as your bank shows it.");
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_my_payout_upi", { p_upi_id: upi, p_account_name: name, p_confirmed: true });
  if (error) return fail(dbErrorMessage(error, "set_my_payout_upi"));
  return ok(undefined, "UPI ID saved. Payouts start after it is verified.");
}
