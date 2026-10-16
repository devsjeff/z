"use server";

import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { actionUser, dbErrorMessage, fail, ok, type ActionResult } from "@/lib/actions";
import { ROLES } from "@/lib/domain/roles";
import { getPublicEnv } from "@/lib/env";

const phone = z
  .string()
  .trim()
  .max(25)
  .refine((v) => v === "" || /^\+?[0-9][0-9 ()-]{6,19}$/.test(v), "Enter a valid phone number or leave it empty.");

const inviteSchema = z.object({
  email: z.email("Enter a valid email address.").transform((v) => v.toLowerCase()),
  fullName: z.string().trim().min(1, "Enter the person's name.").max(120),
  role: z.enum(ROLES),
  phone,
});

/**
 * Founder-only: create an auth account via an email invitation and attach a
 * staff profile with the chosen role. The person sets their own password from
 * the email link; nobody else ever sees it.
 */
export async function inviteStaffAction(input: unknown): Promise<ActionResult> {
  const auth = await actionUser("staff.manage");
  if (auth.error) return auth.error;
  const parsed = inviteSchema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0].message);
  const { email, fullName, role, phone: phoneValue } = parsed.data;

  const admin = createAdminClient();
  const { data: existing } = await admin.from("profiles").select("id").ilike("email", email).maybeSingle();
  if (existing) return fail("A staff member with this email already exists.");

  const { data, error } = await admin.auth.admin.inviteUserByEmail(email, {
    redirectTo: `${getPublicEnv().appUrl}/auth/confirm?next=/update-password`,
    data: { full_name: fullName },
  });
  if (error || !data.user) {
    const msg = error?.message?.toLowerCase() ?? "";
    if (msg.includes("already") || error?.status === 422) return fail("An account with this email already exists in Supabase Auth.");
    console.error("[team] invite failed", { status: error?.status });
    return fail("The invitation email could not be sent. Check the Supabase email (SMTP) settings.");
  }

  const { error: profileError } = await admin.rpc("create_staff_profile", {
    p_user_id: data.user.id,
    p_email: email,
    p_full_name: fullName,
    p_role: role,
    p_phone: phoneValue || null,
    p_created_by: auth.user.id,
  });
  if (profileError) {
    // Roll back the just-created, never-used auth account so no orphan login exists.
    await admin.auth.admin.deleteUser(data.user.id);
    return fail(dbErrorMessage(profileError, "create_staff_profile"));
  }
  return ok(undefined, `Invitation sent to ${email}`);
}

const updateSchema = z.object({
  role: z.enum(ROLES),
  isActive: z.boolean(),
  fullName: z.string().trim().min(1).max(120),
  phone,
});

export async function updateStaffAction(userId: string, input: unknown): Promise<ActionResult> {
  const auth = await actionUser("staff.manage");
  if (auth.error) return auth.error;
  const parsed = updateSchema.safeParse(input);
  if (!z.uuid().safeParse(userId).success || !parsed.success) return fail(parsed.success ? "Invalid staff member." : parsed.error.issues[0].message);

  // Role and status change through a founder-checked database function.
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_update_staff", {
    p_user_id: userId,
    p_role: parsed.data.role,
    p_is_active: parsed.data.isActive,
    p_full_name: parsed.data.fullName,
    p_phone: parsed.data.phone || null,
  });
  if (error) return fail(dbErrorMessage(error, "admin_update_staff"));

  // Also block (or unblock) sign-in at the Auth level. Data access is already
  // blocked by RLS the moment is_active is false.
  const admin = createAdminClient();
  const { error: banError } = await admin.auth.admin.updateUserById(userId, {
    ban_duration: parsed.data.isActive ? "none" : "876000h",
  });
  if (banError) console.error("[team] could not update auth ban state", { status: banError.status });

  const activeProjects = (data as { active_assigned_projects?: number } | null)?.active_assigned_projects ?? 0;
  const note = !parsed.data.isActive && activeProjects > 0 ? ` They still have ${activeProjects} active project(s) — reassign them.` : "";
  return ok(undefined, `Saved.${note}`);
}

/** Email a secure "set your password" link. Works for locked-out staff and unaccepted invites. */
export async function sendAccessLinkAction(userId: string): Promise<ActionResult> {
  const auth = await actionUser("staff.manage");
  if (auth.error) return auth.error;
  if (!z.uuid().safeParse(userId).success) return fail("Invalid staff member.");
  const supabase = await createClient();
  const { data: profile } = await supabase.from("profiles").select("email, is_active").eq("id", userId).maybeSingle();
  if (!profile) return fail("Staff member not found.");
  if (!profile.is_active) return fail("Reactivate this person before sending an access link.");

  const admin = createAdminClient();
  const { error } = await admin.auth.resetPasswordForEmail(profile.email, {
    redirectTo: `${getPublicEnv().appUrl}/auth/confirm?next=/update-password`,
  });
  if (error) {
    console.error("[team] access link failed", { status: error.status });
    return fail("The email could not be sent. Check the Supabase email (SMTP) settings or try again later.");
  }
  await admin.rpc("mark_staff_invited", { p_user_id: userId, p_actor: auth.user.id });
  return ok(undefined, `Access link sent to ${profile.email}`);
}
