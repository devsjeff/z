import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/env";
import { cleanLoginEmail, loginIssue, type LoginIssue } from "@/lib/auth/login";
import { mustChangePassword } from "@/lib/auth/first-password";
import { safeRedirectPath } from "@/lib/domain/urls";

const noStore = { "Cache-Control": "private, no-store" };

function redirectTo(path: string) {
  // A relative 303 is safe for native HTML forms too. Never replay a password POST.
  return new NextResponse(null, { status: 303, headers: { ...noStore, Location: path } });
}

function sameOrigin(request: NextRequest) {
  const source = request.headers.get("origin") ?? request.headers.get("referer");
  const site = request.headers.get("sec-fetch-site");
  if (!source || (site && site !== "same-origin")) return false;
  try {
    const origin = new URL(source);
    return origin.host === request.headers.get("host") && origin.protocol === request.nextUrl.protocol;
  } catch {
    return false;
  }
}

// Use a stable endpoint so a tab opened before a new deployment can still submit.
export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return new NextResponse(null, { status: 403, headers: noStore });
  if (request.headers.get("content-type")?.split(";")[0] !== "application/x-www-form-urlencoded") {
    return new NextResponse(null, { status: 415, headers: noStore });
  }
  if (Number(request.headers.get("content-length")) > 8192) {
    return new NextResponse(null, { status: 413, headers: noStore });
  }
  const enhanced = request.headers.get("accept") === "application/json";
  const retry = new URLSearchParams();
  const fail = (issue: LoginIssue) => {
    if (enhanced) return NextResponse.json({ issue }, { headers: noStore, status: 400 });
    retry.set("issue", issue);
    return redirectTo("/login?" + retry);
  };
  const done = (path: string) => (enhanced ? NextResponse.json({ path }, { headers: noStore }) : redirectTo(path));

  if (!isSupabaseConfigured()) return fail("unavailable");
  try {
    const form = await request.formData();
    const next = safeRedirectPath(form.get("next")?.toString());
    if (form.get("for") === "client") retry.set("for", "client");
    if (form.get("next")) retry.set("next", next);
    const email = cleanLoginEmail(String(form.get("email") ?? ""));
    const password = form.get("password");
    if (!z.email().safeParse(email).success) return fail("email");
    if (typeof password !== "string" || !password.length) return fail("password");

    const supabase = await createClient();
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) return fail(loginIssue(error));
    if (!data.user || !data.session) return fail("unavailable");
    if (mustChangePassword(data.user)) {
      await supabase.auth.signOut({ scope: "local" });
      return done("/forgot-password");
    }
    // First make a fresh browser request with the new cookies. A blocked cookie
    // should produce a useful message instead of silently bouncing back to login.
    return done("/auth/sign-in?" + new URLSearchParams({ next }));
  } catch {
    return fail("unavailable");
  }
}

export async function GET(request: NextRequest) {
  const next = safeRedirectPath(request.nextUrl.searchParams.get("next"));
  const login = (issue: LoginIssue) => redirectTo("/login?" + new URLSearchParams({ issue, next }));
  if (!isSupabaseConfigured()) return login("unavailable");
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.getUser();
    if (error?.name === "AuthSessionMissingError") return login("session");
    if (error && (!error.status || error.status >= 500 || error.status === 429)) return login(loginIssue(error));
    if (error || !data.user) return login("session");
    if (mustChangePassword(data.user)) return redirectTo("/forgot-password");
    // Normalize paths before writing a Location header. Never redirect to a protocol-relative URL.
    const destination = new URL(next, request.url);
    return redirectTo(safeRedirectPath(destination.pathname + destination.search + destination.hash));
  } catch {
    return login("unavailable");
  }
}
