"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/env";
import { authEmailRedirect } from "@/lib/app-url";
import { safeRedirectPath } from "@/lib/domain/urls";

/** Why a sign-in failed, so the page can say what to do next. */
export type LoginHint = "active_account" | "inactive_account" | "pending_application" | "declined_application" | "none" | "unknown";

export interface AuthFormState {
  error?: string;
  message?: string;
  signInFailed?: boolean;
  hint?: LoginHint;
}

async function loginHint(email: string): Promise<LoginHint> {
  try {
    const { data, error } = await createAdminClient().rpc("get_login_hint", { p_email: email });
    if (error || typeof data !== "string") return "unknown";
    return data as LoginHint;
  } catch {
    return "unknown"; // e.g. server key missing or database update not applied yet
  }
}

const credentialsSchema = z.object({
  email: z.email("Enter a valid email address."),
  password: z.string().min(1, "Enter your password."),
});

const NOT_CONFIGURED = "Sign-in is not available: Supabase is not configured on this server yet. See the README.";

export async function signInAction(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  if (!isSupabaseConfigured()) return { error: NOT_CONFIGURED };
  const parsed = credentialsSchema.safeParse({ email: formData.get("email"), password: formData.get("password") });
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) {
    return {
      error: "Could not sign in.",
      signInFailed: true,
      hint: await loginHint(parsed.data.email),
    };
  }
  redirect(safeRedirectPath(formData.get("next")?.toString()));
}

export async function requestPasswordResetAction(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  if (!isSupabaseConfigured()) return { error: NOT_CONFIGURED };
  const parsed = z.email().safeParse(formData.get("email"));
  if (!parsed.success) return { error: "Enter a valid email address." };

  const email = parsed.data.toLowerCase();
  const redirectTo = await authEmailRedirect();
  if (recentlySent(email)) return { message: RESET_SENT };

  // Approved people who never set a password (the invitation was lost or
  // expired) get a fresh invitation; everyone else gets a normal reset link.
  const invited = await resendInvitationIfNeeded(email, redirectTo);
  if (!invited) {
    const supabase = await createClient();
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo });
    if (error && error.status !== 400) {
      console.error("[password-reset] provider error", { status: error.status });
    }
  }
  // Always the same response, so the form cannot be used to discover accounts.
  return { message: RESET_SENT };
}

const RESET_SENT =
  "If you are on the team, an email with a link is on its way. Check Inbox and Spam. Not received in 10 minutes? Ask the managing team. / अगर आप टीम में हैं, तो लिंक वाला ईमेल आ रहा है। Inbox और Spam देखें। 10 मिनट में न आए तो मैनेजिंग टीम से पूछें।";

/** One email per address every 2 minutes per server (Supabase also limits). */
const lastSent = ((globalThis as { __zepResetSent?: Map<string, number> }).__zepResetSent ??= new Map());
function recentlySent(email: string) {
  const now = Date.now();
  if ((lastSent.get(email) ?? 0) > now - 2 * 60_000) return true;
  lastSent.set(email, now);
  if (lastSent.size > 5000) lastSent.clear();
  return false;
}

/** Re-send the invitation to an active team member who has never confirmed their email. */
async function resendInvitationIfNeeded(email: string, redirectTo: string): Promise<boolean> {
  try {
    const admin = createAdminClient();
    const { data: profile } = await admin.from("profiles").select("id, full_name, is_active").ilike("email", email.replace(/[\\%_]/g, "\\$&")).maybeSingle();
    if (!profile?.is_active) return false;
    const { data } = await admin.auth.admin.getUserById(profile.id);
    if (!data.user || data.user.email_confirmed_at || data.user.last_sign_in_at) return false;
    const { error } = await admin.auth.admin.inviteUserByEmail(email, { redirectTo, data: { full_name: profile.full_name } });
    if (error) {
      console.error("[password-reset] invitation resend failed", { status: error.status });
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

const passwordSchema = z
  .object({
    password: z
      .string()
      .min(10, "Use at least 10 characters.")
      .max(72, "Use at most 72 characters.")
      .regex(/[A-Za-z]/, "Include at least one letter.")
      .regex(/[0-9]/, "Include at least one number."),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, { message: "The passwords do not match.", path: ["confirm"] });

export async function updatePasswordAction(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  if (!isSupabaseConfigured()) return { error: NOT_CONFIGURED };
  const parsed = passwordSchema.safeParse({ password: formData.get("password"), confirm: formData.get("confirm") });
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims?.sub) return { error: "Your link has expired. Request a new password reset link." };
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    return { error: error.message.includes("same") ? "Choose a password different from the old one." : "Could not update the password. Request a new link and try again." };
  }
  // Global scope revokes refresh tokens on every device and clears this recovery session too.
  const { error: signOutError } = await supabase.auth.signOut({ scope: "global" });
  if (signOutError) console.error("[password-reset] global sign-out failed", { status: signOutError.status });
  redirect("/login?passwordChanged=1");
}

export async function signOutAction() {
  if (isSupabaseConfigured()) {
    const supabase = await createClient();
    await supabase.auth.signOut();
  }
  redirect("/login");
}
