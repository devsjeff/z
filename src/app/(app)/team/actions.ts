"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { actionUser, dbErrorMessage, fail, ok, type ActionResult } from "@/lib/actions";
import { ROLES } from "@/lib/domain/roles";
import { authEmailRedirect } from "@/lib/app-url";
import { VIEW_AS_COOKIE } from "@/lib/auth/session";

const phone = z
  .string()
  .trim()
  .max(25)
  .refine((v) => v === "" || /^\+?[0-9][0-9 ()-]{6,19}$/.test(v), "Enter a valid phone number.");
const place = z.string().trim().max(80);

/**
 * Same rules as private.check_account_contact: phone for every non-founder
 * account, city + district for developers and sales agents. Checked here too
 * so no login is created (or invitation sent) for an incomplete account.
 */
function contactIssue(v: { role: string; phone: string; city: string; district: string; active?: boolean }): string | null {
  if (v.active === false) return null;
  if (v.role !== "founder" && v.phone === "") return "A phone number is required.";
  if ((v.role === "developer" || v.role === "sales") && (v.city.length < 2 || v.district.length < 2)) {
    return "City and district are required for developers and sales agents.";
  }
  return null;
}

const passwordSchema = z
  .string()
  .min(10, "Use at least 10 characters.")
  .max(72, "Use at most 72 characters.")
  .regex(/[A-Za-z]/, "Include at least one letter.")
  .regex(/[0-9]/, "Include at least one number.");

const uuid = z.uuid();

/**
 * Confirms — in the database, as the signed-in person — that they may manage
 * this role / account. Always called before any Auth admin (service-role) call.
 */
async function assertCanManage(targetRole: string | null, userId: string | null): Promise<string | null> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("assert_can_manage_account", { p_target_role: targetRole, p_user_id: userId });
  return error ? dbErrorMessage(error, "assert_can_manage_account") : null;
}

async function logAccountAction(userId: string, action: string, metadata: Record<string, unknown> = {}) {
  const supabase = await createClient();
  await supabase.rpc("log_account_action", { p_user_id: userId, p_action: action, p_metadata: metadata });
}

const createSchema = z.object({
  fullName: z.string().trim().min(1, "Enter the person's name.").max(120),
  email: z.email("Enter a valid email address.").transform((v) => v.toLowerCase()),
  role: z.enum(ROLES),
  phone,
  city: place.default(""),
  district: place.default(""),
  mode: z.enum(["password", "invite"]),
  password: z.string().optional(),
});

/**
 * Founder: any role. Manager: developer, sales or client.
 * "password" mode creates a ready-to-use login with the password you choose;
 * "invite" mode emails a link so the person sets their own password.
 */
export async function createAccountAction(input: unknown): Promise<ActionResult> {
  const auth = await actionUser("accounts.manage");
  if (auth.error) return auth.error;
  const parsed = createSchema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0].message);
  const { fullName, email, role, phone: phoneValue, city, district, mode, password } = parsed.data;
  const missing = contactIssue({ role, phone: phoneValue, city, district });
  if (missing) return fail(missing);
  if (mode === "password") {
    const pw = passwordSchema.safeParse(password ?? "");
    if (!pw.success) return fail(pw.error.issues[0].message);
  }
  // Role hierarchy + one account (and one invitation) per email, checked as the signed-in caller.
  const supabase = await createClient();
  const { error: denied } = await supabase.rpc("assert_can_create_account", { p_target_role: role, p_email: email });
  if (denied) return fail(dbErrorMessage(denied, "assert_can_create_account"));

  const admin = createAdminClient();
  const created =
    mode === "password"
      ? await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: fullName } })
      : await admin.auth.admin.inviteUserByEmail(email, {
          redirectTo: await authEmailRedirect(),
          data: { full_name: fullName },
        });
  if (created.error || !created.data.user) {
    const msg = created.error?.message?.toLowerCase() ?? "";
    if (msg.includes("already") || created.error?.status === 422) return fail("An account with this email already exists in Supabase Auth.");
    if (msg.includes("password")) return fail("Supabase rejected the password. Use a longer password with letters and numbers.");
    console.error("[team] create account failed", { status: created.error?.status });
    return fail(mode === "invite" ? "The invitation email could not be sent. Check the Supabase email (SMTP) settings, or set a password instead." : "The account could not be created.");
  }

  const { error: profileError } = await admin.rpc("create_staff_profile", {
    p_user_id: created.data.user.id,
    p_email: email,
    p_full_name: fullName,
    p_role: role,
    p_phone: phoneValue || null,
    p_created_by: auth.user.id,
    p_city: city || null,
    p_district: district || null,
  });
  if (profileError) {
    // Roll back the new login — unless a concurrent request already attached a profile to it.
    const { data: attached } = await admin.from("profiles").select("id").eq("id", created.data.user.id).maybeSingle();
    if (!attached) await admin.auth.admin.deleteUser(created.data.user.id);
    return fail(profileError.code === "23505" ? "An account with this email already exists." : dbErrorMessage(profileError, "create_staff_profile"));
  }
  return ok(undefined, mode === "password" ? `Account created. ${email} can sign in now with the password you set.` : `Invitation sent to ${email}.`);
}

export async function setPasswordAction(userId: string, password: string): Promise<ActionResult> {
  const auth = await actionUser("accounts.manage");
  if (auth.error) return auth.error;
  if (!uuid.safeParse(userId).success) return fail("Invalid account.");
  const pw = passwordSchema.safeParse(password);
  if (!pw.success) return fail(pw.error.issues[0].message);
  const denied = await assertCanManage(null, userId);
  if (denied) return fail(denied);

  // Auth's admin password update revokes the target account's other sessions.
  // It also confirms the email: someone who was invited but never opened the
  // email is "unconfirmed", and Supabase refuses their password sign-in.
  const { error } = await createAdminClient().auth.admin.updateUserById(userId, { password: pw.data, email_confirm: true });
  if (error) {
    console.error("[team] set password failed", { status: error.status });
    return fail("Supabase rejected the new password. Try a longer one.");
  }
  await logAccountAction(userId, "account.password_set");
  return ok(undefined, "Password changed. Share it with the person privately.");
}

export async function changeEmailAction(userId: string, email: string): Promise<ActionResult> {
  const auth = await actionUser("accounts.manage");
  if (auth.error) return auth.error;
  const parsed = z.email().safeParse(email.trim().toLowerCase());
  if (!uuid.safeParse(userId).success || !parsed.success) return fail("Enter a valid email address.");
  const denied = await assertCanManage(null, userId);
  if (denied) return fail(denied);

  const admin = createAdminClient();
  const { data: taken } = await admin.from("profiles").select("id").ilike("email", parsed.data).maybeSingle();
  if (taken && taken.id !== userId) return fail("Another account already uses this email.");
  const { error } = await admin.auth.admin.updateUserById(userId, { email: parsed.data, email_confirm: true });
  if (error) return fail("The email could not be changed. It may already be used in Supabase Auth.");
  await admin.rpc("sync_profile_email", { p_user_id: userId, p_email: parsed.data });
  await logAccountAction(userId, "account.email_changed", { email: parsed.data });
  return ok(undefined, `Sign-in email changed to ${parsed.data}.`);
}

const updateSchema = z.object({
  role: z.enum(ROLES),
  isActive: z.boolean(),
  fullName: z.string().trim().min(1).max(120),
  phone,
  city: place.default(""),
  district: place.default(""),
});

export async function updateStaffAction(userId: string, input: unknown): Promise<ActionResult> {
  const auth = await actionUser("accounts.manage");
  if (auth.error) return auth.error;
  const parsed = updateSchema.safeParse(input);
  if (!uuid.safeParse(userId).success || !parsed.success) return fail(parsed.success ? "Invalid account." : parsed.error.issues[0].message);

  const missing = contactIssue({ ...parsed.data, active: parsed.data.isActive });
  if (missing) return fail(missing);

  // Role and status change through a database function that enforces the hierarchy.
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_update_staff", {
    p_user_id: userId,
    p_role: parsed.data.role,
    p_is_active: parsed.data.isActive,
    p_full_name: parsed.data.fullName,
    p_phone: parsed.data.phone || null,
    p_city: parsed.data.city || null,
    p_district: parsed.data.district || null,
  });
  if (error) return fail(dbErrorMessage(error, "admin_update_staff"));

  // The database accepted the change, so the caller is authorised: also block or unblock sign-in.
  const { error: banError } = await createAdminClient().auth.admin.updateUserById(userId, {
    ban_duration: parsed.data.isActive ? "none" : "876000h",
  });
  if (banError) console.error("[team] could not update auth ban state", { status: banError.status });

  const activeProjects = (data as { active_assigned_projects?: number } | null)?.active_assigned_projects ?? 0;
  const note = !parsed.data.isActive && activeProjects > 0 ? ` They still have ${activeProjects} active project(s) — reassign them.` : "";
  return ok(undefined, `Saved.${note}`);
}

/**
 * A one-time "choose your password" link the manager can send on WhatsApp,
 * for when emails do not arrive. It works once and expires (Supabase OTP
 * expiry). Only people the caller may manage; never shown to anyone else.
 */
export async function createLoginLinkAction(userId: string): Promise<ActionResult<{ link: string }>> {
  const auth = await actionUser("accounts.manage");
  if (auth.error) return auth.error;
  if (!uuid.safeParse(userId).success) return fail("Invalid account.");
  const denied = await assertCanManage(null, userId);
  if (denied) return fail(denied);
  const supabase = await createClient();
  const { data: profile } = await supabase.from("profiles").select("email, is_active").eq("id", userId).maybeSingle();
  if (!profile) return fail("Account not found.");
  if (!profile.is_active) return fail("Reactivate this person before creating a login link.");

  const admin = createAdminClient();
  // An invited-but-unconfirmed account could not use the link otherwise.
  const { error: confirmError } = await admin.auth.admin.updateUserById(userId, { email_confirm: true });
  if (confirmError) console.error("[team] could not confirm email before login link", { status: confirmError.status });
  const { data, error } = await admin.auth.admin.generateLink({ type: "recovery", email: profile.email });
  const tokenHash = data?.properties?.hashed_token;
  if (error || !tokenHash) {
    console.error("[team] login link failed", { status: error?.status });
    return fail("The login link could not be created. Set a password instead.");
  }
  await logAccountAction(userId, "account.login_link_created");
  const link = `${await authEmailRedirect()}?token_hash=${encodeURIComponent(tokenHash)}&type=recovery`;
  return ok({ link }, "Login link copied. Send it to the person on WhatsApp — it works once.");
}

/** Email a secure "set your password" link. */
export async function sendAccessLinkAction(userId: string): Promise<ActionResult> {
  const auth = await actionUser("accounts.manage");
  if (auth.error) return auth.error;
  if (!uuid.safeParse(userId).success) return fail("Invalid account.");
  const denied = await assertCanManage(null, userId);
  if (denied) return fail(denied);
  const supabase = await createClient();
  const { data: profile } = await supabase.from("profiles").select("email, is_active").eq("id", userId).maybeSingle();
  if (!profile) return fail("Account not found.");
  if (!profile.is_active) return fail("Reactivate this person before sending an access link.");

  const admin = createAdminClient();
  const { error } = await admin.auth.resetPasswordForEmail(profile.email, {
    redirectTo: await authEmailRedirect(),
  });
  if (error) return fail("The email could not be sent. Check the Supabase email (SMTP) settings, or set a password instead.");
  await admin.rpc("mark_staff_invited", { p_user_id: userId, p_actor: auth.user.id });
  return ok(undefined, `Access link sent to ${profile.email}`);
}

/**
 * Re-send the onboarding email to an account that has never signed in.
 * Invited accounts get a fresh invitation; accounts created with a password
 * get a "choose your password" link. Nobody's password is ever emailed.
 */
export async function resendInvitationAction(userId: string): Promise<ActionResult> {
  const auth = await actionUser("accounts.manage");
  if (auth.error) return auth.error;
  if (!uuid.safeParse(userId).success) return fail("Invalid account.");

  // Hierarchy, active, never signed in and a short cooldown — checked as the signed-in caller.
  const supabase = await createClient();
  const { data: target, error: denied } = await supabase.rpc("assert_can_resend_invitation", { p_user_id: userId });
  if (denied) return fail(dbErrorMessage(denied, "assert_can_resend_invitation"));
  const { email, full_name: fullName } = target as { email: string; full_name: string };

  const admin = createAdminClient();
  const { data: authUser, error: lookupError } = await admin.auth.admin.getUserById(userId);
  if (lookupError || !authUser.user) return fail("This login was not found in Supabase Auth.");
  if (authUser.user.last_sign_in_at) return fail(`${fullName} has already signed in. Use “Link” to send a password link instead.`);

  const redirectTo = await authEmailRedirect();
  const { error: sendError } = authUser.user.email_confirmed_at
    ? await admin.auth.resetPasswordForEmail(email, { redirectTo })
    : await admin.auth.admin.inviteUserByEmail(email, { redirectTo, data: { full_name: fullName } });
  if (sendError) {
    console.error("[team] resend invitation failed", { status: sendError.status });
    return fail("The email could not be sent. Check the Supabase email (SMTP) settings, or set a password instead.");
  }

  const { error: recordError } = await supabase.rpc("record_invitation_resent", { p_user_id: userId });
  if (recordError) console.error("[team] could not record resent invitation", { code: recordError.code });
  return ok(undefined, `Invitation re-sent to ${email}.`);
}

/**
 * Revoke an invitation that was never accepted: the account is deactivated
 * (audited, in the database) and its Auth login is banned, so the emailed
 * link can no longer be used to sign in.
 */
export async function revokeInvitationAction(userId: string): Promise<ActionResult> {
  const auth = await actionUser("accounts.manage");
  if (auth.error) return auth.error;
  if (!uuid.safeParse(userId).success) return fail("Invalid account.");

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("revoke_account_invitation", { p_user_id: userId });
  if (error) return fail(dbErrorMessage(error, "revoke_account_invitation"));
  const { email } = data as { email: string };

  // The database accepted the revoke, so the caller is authorised: invalidate the login too.
  const { error: banError } = await createAdminClient().auth.admin.updateUserById(userId, { ban_duration: "876000h" });
  if (banError) {
    console.error("[team] could not ban revoked invitation", { status: banError.status });
    return ok(undefined, `Invitation to ${email} revoked. The account is deactivated, but Supabase Auth could not be updated — try again later.`);
  }
  return ok(undefined, `Invitation to ${email} revoked.`);
}

/** Permanently remove a previously deactivated account, preserving linked history. */
export async function deleteStaffAccountAction(userId: string): Promise<ActionResult> {
  const auth = await actionUser("accounts.manage");
  if (auth.error) return auth.error;
  if (auth.user.role !== "founder") return fail("Only the founder can permanently delete an account. Deactivate it instead.");
  if (!uuid.safeParse(userId).success || userId === auth.user.id) return fail("Choose a different account to delete.");

  const supabase = await createClient();
  const { data: target, error: checkError } = await supabase.rpc("assert_staff_account_deletable", { p_user_id: userId });
  if (checkError) return fail(dbErrorMessage(checkError, "assert_staff_account_deletable"));
  const snapshot = target as { role: (typeof ROLES)[number]; email: string };

  const admin = createAdminClient();
  const { data: authData, error: authLookupError } = await admin.auth.admin.getUserById(userId);
  if (authLookupError) {
    console.error("[team] delete account auth lookup failed", { status: authLookupError.status });
    return fail("Could not verify this account in Supabase Auth. Nothing was deleted; try again.");
  }
  if (authData.user) {
    const { error: deleteAuthError } = await admin.auth.admin.deleteUser(userId);
    if (deleteAuthError) {
      console.error("[team] delete auth account failed", { status: deleteAuthError.status });
      return fail("Supabase could not permanently delete this login. The database account was kept.");
    }
  }

  // Supabase Auth deletion cascades the profile in the same database
  // transaction; protected project/payment/audit references block it.
  const { error: auditError } = await supabase.rpc("record_staff_account_deleted", {
    p_user_id: userId,
    p_role: snapshot.role,
    p_email: snapshot.email,
  });
  if (auditError) {
    console.error("[team] account deleted but audit record failed", { code: auditError.code });
    return ok(undefined, "Account deleted. The audit record could not be written; please notify the founder.");
  }
  return ok(undefined, "Account permanently deleted.");
}

export async function grantClientAccessAction(userId: string, projectId: string): Promise<ActionResult> {
  const auth = await actionUser("accounts.manage");
  if (auth.error) return auth.error;
  if (!uuid.safeParse(userId).success || !uuid.safeParse(projectId).success) return fail("Choose a project.");
  const supabase = await createClient();
  const { error } = await supabase.rpc("grant_client_project_access", { p_user_id: userId, p_project_id: projectId });
  if (error) return fail(dbErrorMessage(error, "grant_client_project_access"));
  return ok(undefined, "Access granted — the client can now follow this project.");
}

export async function revokeClientAccessAction(userId: string, projectId: string): Promise<ActionResult> {
  const auth = await actionUser("accounts.manage");
  if (auth.error) return auth.error;
  if (!uuid.safeParse(userId).success || !uuid.safeParse(projectId).success) return fail("Invalid request.");
  const supabase = await createClient();
  const { error } = await supabase.rpc("revoke_client_project_access", { p_user_id: userId, p_project_id: projectId });
  if (error) return fail(dbErrorMessage(error, "revoke_client_project_access"));
  return ok(undefined, "Access removed.");
}

// ---------------------------------------------------------------- founder "view as"

export async function startViewAsAction(userId: string): Promise<ActionResult> {
  const auth = await actionUser("staff.viewAs", { allowWhileViewing: true });
  if (auth.error) return auth.error;
  if (!uuid.safeParse(userId).success || userId === auth.user.id) return fail("Choose a manager, developer or sales agent.");
  const supabase = await createClient();
  const { data } = await supabase.from("profiles").select("role, is_active, full_name").eq("id", userId).maybeSingle();
  if (!data || !data.is_active || !["manager", "developer", "sales"].includes(data.role)) {
    return fail("You can view as active managers, developers and sales agents.");
  }
  try {
    (await cookies()).set(VIEW_AS_COOKIE, userId, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 4,
    });
  } catch {
    return fail("Could not start view mode. Please try again.");
  }
  return ok(undefined, `Now viewing as ${data.full_name} (read-only).`);
}

export async function stopViewAsAction(): Promise<void> {
  (await cookies()).delete(VIEW_AS_COOKIE);
  redirect("/dashboard");
}
