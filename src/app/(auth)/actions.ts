"use server";

import { redirect } from "next/navigation";
import { cookies, headers } from "next/headers";
import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/env";
import { authEmailRedirect, getAppOrigin } from "@/lib/app-url";
import { safeRedirectPath } from "@/lib/domain/urls";
import { clearFirstPasswordFlag } from "@/lib/auth/clear-first-password";
import { mustChangePassword, passwordProblem } from "@/lib/auth/first-password";
import { ACCOUNT_STATUS_COOKIE, signVerifiedAccountStatus, type VerifiedAccountStatus } from "@/lib/auth/verified-account-status";

/** Why a sign-in failed, so the page can say what to do next. */
export type LoginHint = "active_account" | "inactive_account" | "pending_application" | "declined_application" | "none" | "unknown";

export interface AuthFormState {
  error?: string;
  message?: string;
  signInFailed?: boolean;
  hint?: LoginHint;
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
  const {data, error } = await supabase.auth.signInWithPassword(parsed.data);
  if (!error && mustChangePassword(data.user)) {
    await supabase.auth.signOut({scope:"local"});
    redirect("/forgot-password");
  }
  if (error?.code === "email_not_confirmed") {
    return {
      error: "Your account is not activated yet. Ask your manager to set your password again, or to send you a login link on WhatsApp. · आपका अकाउंट अभी चालू नहीं है। मैनेजर से पासवर्ड दोबारा सेट करवाएँ या WhatsApp पर लॉगिन लिंक मँगवाएँ।",
    };
  }
  if (error) {
    return {
      error: "Could not sign in.",
      signInFailed: true,
      // Account and application status is only shown after email ownership is verified.
      hint: "unknown",
    };
  }
  redirect(safeRedirectPath(formData.get("next")?.toString()));
}

const statusEmailSchema = z.email("Enter a valid email address.");
const ACCOUNT_STATUS_SENT =
  "If this email can be checked, we will send a one-time verification link. This message is the same for every address. Check Inbox and Spam. / अगर इस ईमेल की जाँच हो सकती है, तो एक बार इस्तेमाल होने वाला लिंक भेजा जाएगा। हर ईमेल के लिए यही संदेश दिखता है। Inbox और Spam देखें।";

/** Send a one-time link without revealing whether an account or application exists. */
export async function requestAccountStatusAction(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const parsed = statusEmailSchema.safeParse(formData.get("email"));
  if (!parsed.success || !isSupabaseConfigured()) return { message: ACCOUNT_STATUS_SENT };

  const email = parsed.data.trim().toLowerCase();
  const token = randomBytes(32).toString("base64url");
  const tokenHash = createHash("sha256").update(token).digest("hex");
  try {
    const requestHeaders = await headers();
    const rawIp = requestHeaders.get("x-real-ip") ?? requestHeaders.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "";
    const ipHash = rawIp && /^[0-9a-f:.]{3,64}$/i.test(rawIp) ? createHash("sha256").update(rawIp).digest("hex") : null;
    const admin = createAdminClient();
    const { error } = await admin.rpc("issue_account_status_verification", {
      p_email: email,
      p_token_hash: tokenHash,
      p_ip_hash: ipHash,
    });
    if (error) {
      console.error("[account-status] challenge request failed", { code: error.code });
      return { message: ACCOUNT_STATUS_SENT };
    }

    const apiKey = process.env.RESEND_API_KEY;
    const from = process.env.RESEND_FROM_EMAIL;
    if (!apiKey || !from) {
      console.error("[account-status] email delivery is not configured");
      return { message: ACCOUNT_STATUS_SENT };
    }

    const verifyUrl = `${await getAppOrigin()}/account-status/verify?token=${encodeURIComponent(token)}`;
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from,
        to: [email],
        subject: "Verify your email to check your ZEP access",
        html: `<p>Use this one-time link to securely check your ZEP team or application status. It expires in 15 minutes.</p><p><a href="${verifyUrl}">Verify my email and continue</a></p><p>If you did not request this, you can ignore this message.</p>`,
        text: `Use this one-time link to securely check your ZEP team or application status. It expires in 15 minutes.\n\n${verifyUrl}\n\nIf you did not request this, you can ignore this message.`,
      }),
      signal: AbortSignal.timeout(8_000),
    });
    if (!response.ok) console.error("[account-status] email provider error", { status: response.status });
  } catch (error) {
    const code = typeof error === "object" && error !== null && "code" in error ? error.code : undefined;
    console.error("[account-status] request failed", { code });
  }

  return { message: ACCOUNT_STATUS_SENT };
}

/** Consume a challenge only after the applicant explicitly confirms on the page. */
export async function verifyAccountStatusAction(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const token = formData.get("token");
  if (!isSupabaseConfigured() || typeof token !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(token)) {
    return { error: "This verification link is invalid or expired. Request a new one." };
  }

  try {
    const tokenHash = createHash("sha256").update(token).digest("hex");
    const { data, error } = await createAdminClient().rpc("consume_account_status_verification", { p_token_hash: tokenHash });
    const allowed: VerifiedAccountStatus[] = ["active_account", "inactive_account", "pending_application", "declined_application", "none"];
    if (error || typeof data !== "string" || !allowed.includes(data as VerifiedAccountStatus)) {
      return { error: "This verification link is invalid or expired. Request a new one." };
    }

    const receipt = signVerifiedAccountStatus(data as VerifiedAccountStatus);
    if (!receipt) return { error: "Secure email verification is not configured. Please contact the managing team." };

    (await cookies()).set(ACCOUNT_STATUS_COOKIE, receipt, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 5 * 60,
    });
  } catch (error) {
    const code = typeof error === "object" && error !== null && "code" in error ? error.code : undefined;
    console.error("[account-status] verification failed", { code });
    return { error: "This verification link is invalid or expired. Request a new one." };
  }

  redirect("/account-status/result");
}

export async function requestPasswordResetAction(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  if (!isSupabaseConfigured()) return { error: NOT_CONFIGURED };
  const parsed = z.string().trim().pipe(z.email()).safeParse(formData.get("email"));
  if (!parsed.success) return { error: "Enter a valid email address." };

  const email = parsed.data.toLowerCase();
  if (recentlySent(email)) return { message: RESET_SENT };

  let requestAccepted = false;
  try {
    const redirectTo = await authEmailRedirect();
    // Approved people who never set a password (the invitation was lost or
    // expired) get a fresh invitation; everyone else gets a normal reset link.
    const invited = await resendInvitationIfNeeded(email, redirectTo);
    if (invited) {
      requestAccepted = true;
    } else {
      const supabase = await createClient();
      const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo });
      if (error) {
        console.error("[password-reset] provider error", { status: error.status, code: error.code });
      } else {
        requestAccepted = true;
      }
    }
  } catch (error) {
    const code = typeof error === "object" && error !== null && "code" in error ? error.code : undefined;
    console.error("[password-reset] request failed", { code });
  }

  if (requestAccepted) markSent(email);
  // Keep one response for all addresses so this form cannot expose account membership.
  return { message: RESET_SENT };
}

const RESET_SENT =
  "If an active client or team account matches this email, we sent or resent a secure setup/reset link. Check Inbox and Spam, and use the exact email your Sales representative added to the project. If you are a new client, ask Sales to add this email first. / अगर इस ईमेल से सक्रिय क्लाइंट या टीम अकाउंट जुड़ा है, तो सुरक्षित पासवर्ड लिंक भेजा गया है। Inbox और Spam देखें और वही ईमेल इस्तेमाल करें जो Sales ने प्रोजेक्ट में जोड़ा है।";

/** One email per address every 2 minutes per server (Supabase also limits). */
const lastSent = ((globalThis as { __zepResetSent?: Map<string, number> }).__zepResetSent ??= new Map());
function recentlySent(email: string) {
  return (lastSent.get(email) ?? 0) > Date.now() - 2 * 60_000;
}

function markSent(email: string) {
  const now = Date.now();
  lastSent.set(email, now);
  if (lastSent.size > 5000) {
    for (const [key, sentAt] of lastSent) {
      if (sentAt <= now - 2 * 60_000) lastSent.delete(key);
    }
    if (lastSent.size > 5000) {
      const oldest = lastSent.keys().next();
      if (!oldest.done) lastSent.delete(oldest.value);
    }
  }
}

/** Re-send the invitation to an active client or team member who has not confirmed their email. */
async function resendInvitationIfNeeded(email: string, redirectTo: string): Promise<boolean> {
  try {
    const admin = createAdminClient();
    const { data: profile, error: profileError } = await admin.from("profiles").select("id, full_name, is_active").ilike("email", email.replace(/[\\%_]/g, "\\$&")).maybeSingle();
    if (profileError) {
      console.error("[password-reset] profile lookup failed", { code: profileError.code });
      return false;
    }
    if (!profile?.is_active) return false;
    const { data, error: userError } = await admin.auth.admin.getUserById(profile.id);
    if (userError) {
      console.error("[password-reset] auth user lookup failed", { status: userError.status });
      return false;
    }
    if (!data.user || data.user.email_confirmed_at || data.user.last_sign_in_at) return false;
    const { error } = await admin.auth.admin.inviteUserByEmail(email, { redirectTo, data: { full_name: profile.full_name } });
    if (error) {
      console.error("[password-reset] invitation resend failed", { status: error.status });
      return false;
    }
    return true;
  } catch (error) {
    const code = typeof error === "object" && error !== null && "code" in error ? error.code : undefined;
    console.error("[password-reset] invitation resend request failed", { code });
    return false;
  }
}

const passwordSchema = z
  .object({
    password: z
      .string(),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, { message: "The passwords do not match.", path: ["confirm"] });

export async function updatePasswordAction(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  if (!isSupabaseConfigured()) return { error: NOT_CONFIGURED };
  const parsed = passwordSchema.safeParse({ password: formData.get("password"), confirm: formData.get("confirm") });
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const supabase = await createClient();
  const { data: {user}, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return { error: "Your link has expired. Request a new password reset link." };
  const legacy = mustChangePassword(user);
  if (legacy) {
    const { data } = await supabase.auth.getClaims();
    const claims = data?.claims;
    if (claims?.sub !== user.id || !claims.amr?.some((item) => ["otp","recovery"].includes(typeof item === "string" ? item : item.method))) {
      return { error: "Use the reset link sent to your email to choose a new password." };
    }
  }
  const { data: profile, error: profileError } = await supabase.from("profiles").select("role, is_active").eq("id", user.id).maybeSingle();
  if (profileError || !profile?.is_active) return { error: "Account access is unavailable. Ask the team to check your invitation." };
  const problem = passwordProblem(parsed.data.password);
  if (problem) return { error: problem };
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    return { error: error.message.includes("same") ? "Choose a password different from the old one." : "Could not update the password. Request a new link and try again." };
  }
  if (legacy) await clearFirstPasswordFlag(user.id);
  // Global scope revokes refresh tokens on every device and clears this recovery session too.
  const { error: signOutError } = await supabase.auth.signOut({ scope: "global" });
  const signInAgain = profile.role === "client" ? "/login?for=client&passwordChanged=1" : "/login?passwordChanged=1";
  if (signOutError) {
    console.error("[password-reset] global sign-out failed", { status: signOutError.status });
    redirect(signInAgain);
  }
  const email = user.email;
  if (!profile?.is_active || typeof email !== "string" || !email) redirect(signInAgain);

  const { error: signInError } = await supabase.auth.signInWithPassword({ email, password: parsed.data.password });
  if (signInError) {
    console.error("[password-reset] sign-in after reset failed", { status: signInError.status, code: signInError.code });
    redirect(signInAgain);
  }
  redirect(profile.role === "client" ? "/portal" : "/dashboard");
}

export async function signOutAction() {
  if (isSupabaseConfigured()) {
    const supabase = await createClient();
    await supabase.auth.signOut();
  }
  redirect("/login");
}
