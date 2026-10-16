import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { safeRedirectPath } from "@/lib/domain/urls";
import { isSupabaseConfigured } from "@/lib/env";

const ALLOWED_TYPES: EmailOtpType[] = ["invite", "recovery", "email", "email_change"];

/**
 * Landing point for invitation and password-recovery emails. Supports both
 * link styles Supabase can produce:
 *   - `?token_hash=…&type=…` (this repo's email templates), verified with verifyOtp
 *   - `?code=…` (Supabase's default templates with the PKCE flow), exchanged for a session
 * Either way the session cookie is created server-side and the user is sent
 * to choose a password. Redirects are same-origin only.
 */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const tokenHash = searchParams.get("token_hash");
  const code = searchParams.get("code");
  const type = searchParams.get("type") as EmailOtpType | null;
  const next = safeRedirectPath(searchParams.get("next"), "/update-password");
  const fail = (reason: "expired" | "invalid") => NextResponse.redirect(new URL(`/login?reason=${reason}`, request.url));

  // Supabase reports expired/used links on the redirect itself.
  if (searchParams.get("error_code") === "otp_expired") return fail("expired");
  if (searchParams.get("error")) return fail("invalid");

  if (!isSupabaseConfigured()) return fail("invalid");
  const supabase = await createClient();
  if (tokenHash && type) {
    if (!ALLOWED_TYPES.includes(type)) return fail("invalid");
    const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
    return error ? fail("expired") : NextResponse.redirect(new URL(next, request.url));
  }
  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    return error ? fail("expired") : NextResponse.redirect(new URL(next, request.url));
  }
  return fail("invalid");
}
