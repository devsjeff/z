import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { REFERRAL_CONFLICT_COOKIE, REFERRAL_COOKIE, REFERRAL_MAX_AGE_SECONDS, referralDecision, signReferral, verifyReferral } from "@/lib/referral-token";

/** Paths that work without a session. Everything else requires sign-in. */
const PUBLIC_PATHS = [
  "/login",
  "/forgot-password",
  "/create-account",
  "/account-status",
  "/auth/",
  "/pay/",
  "/api/",
  "/forbidden",
  "/demo/",
  // Public ZEP website
  "/designs",
  "/support-centre",
  "/about",
  "/services",
  "/services-overview",
  "/work",
  "/contact",
  "/privacy",
  "/terms",
  "/refund-policy",
  "/pricing",
  "/checkout",
  "/proposal",
  "/careers",
  "/how-we-work",
  // Metadata routes
  "/robots.txt",
  "/sitemap.xml",
  "/manifest.webmanifest",
  "/opengraph-image",
  "/apple-icon",
];

function isPublic(pathname: string) {
  return pathname === "/" || PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(p.endsWith("/") ? p : `${p}/`));
}

/**
 * Recent referral-code answers, so agent links do not wait for the database
 * on every visit. Short-lived: a deactivated agent's code stops being stored
 * within minutes, and the database re-checks the code on every enquiry anyway.
 */
// Kept on globalThis: the proxy module can be re-evaluated between requests.
const referralCache = ((globalThis as { __zepReferralCache?: Map<string, { active: boolean; until: number }> }).__zepReferralCache ??= new Map());
const REFERRAL_CACHE_MS = { active: 10 * 60_000, inactive: 60_000, unknown: 60_000 };

/** Ask the database whether a referral code belongs to an active agent. null = could not check. */
async function referralCodeIsActive(code: string): Promise<boolean | null> {
  const cached = referralCache.get(code);
  if (cached && cached.until > Date.now()) return cached.active;
  const active = await fetchReferralCodeIsActive(code);
  if (referralCache.size > 500) referralCache.clear();
  // "Could not check" (e.g. database update not applied yet) is remembered briefly as
  // accepted, so visitors do not wait for a failing call; the database re-checks on submit.
  referralCache.set(code, {
    active: active ?? true,
    until: Date.now() + (active === null ? REFERRAL_CACHE_MS.unknown : active ? REFERRAL_CACHE_MS.active : REFERRAL_CACHE_MS.inactive),
  });
  return active;
}

async function fetchReferralCodeIsActive(code: string): Promise<boolean | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return null;
  try {
    const res = await fetch(`${url}/rest/v1/rpc/check_referral_code`, {
      method: "POST",
      headers: { apikey: key, authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify({ p_code: code }),
      signal: AbortSignal.timeout(1500),
    });
    if (!res.ok) return null; // e.g. migration not applied yet — the database re-checks on submit
    return (await res.json()) === true;
  } catch {
    return null;
  }
}

/**
 * Remember a sales agent's referral link (?ref=ABCD1234) for 30 days in a
 * signed cookie. First valid referral wins: a later, different agent link is
 * kept aside as a conflict for the team to review. Codes the database says
 * are unknown or inactive are ignored. Silent: nothing is shown to visitors.
 */
async function withReferral(request: NextRequest, response: NextResponse) {
  const ref = request.nextUrl.searchParams.get("ref")?.toUpperCase();
  if (!ref || !/^[A-Z0-9]{8}$/.test(ref)) return response;
  const existing = await verifyReferral(request.cookies.get(REFERRAL_COOKIE)?.value);
  const decision = referralDecision(existing, ref);
  if (decision === "keep") return response;
  if ((await referralCodeIsActive(ref)) === false) return response;
  const cookie = {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: REFERRAL_MAX_AGE_SECONDS,
  };
  if (decision === "conflict") {
    // Remember only the first conflicting link.
    if (!(await verifyReferral(request.cookies.get(REFERRAL_CONFLICT_COOKIE)?.value))) {
      const token = await signReferral(ref);
      if (token) response.cookies.set(REFERRAL_CONFLICT_COOKIE, token, cookie);
    }
    return response;
  }
  const token = await signReferral(ref);
  if (token) response.cookies.set(REFERRAL_COOKIE, token, cookie);
  return response;
}

/**
 * Refreshes the Supabase session cookie on every navigation and sends
 * signed-out visitors to /login. This is a convenience layer only: every page,
 * Server Action and the database itself re-check authorisation.
 */
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const { pathname, search } = request.nextUrl;

  // Email links that landed on the site root (Supabase falls back to the Site
  // URL when the redirect is not allow-listed) are finished by /auth/confirm.
  const sp = request.nextUrl.searchParams;
  if (request.method === "GET" && pathname !== "/auth/confirm" && (sp.has("token_hash") || (sp.has("code") && (pathname === "/" || pathname === "/login")))) {
    const confirm = request.nextUrl.clone();
    confirm.pathname = "/auth/confirm";
    return NextResponse.redirect(confirm);
  }

  // Login and account switching must work even with stale cookies. Never
  // prefetch, refresh or redirect the previous user's session during sign-in.
  if (isPublic(pathname)) return await withReferral(request, response);

  if (!url || !key) {
    const login = request.nextUrl.clone();
    login.pathname = "/login";
    login.search = "";
    return NextResponse.redirect(login);
  }

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        Object.entries(headers ?? {}).forEach(([k, v]) => response.headers.set(k, v));
      },
    },
  });

  // Protected pages also verify the live user and the active profile in the DAL.
  const signedIn = Boolean((await supabase.auth.getClaims()).data?.claims?.sub);
  if (!signedIn) {
    const login = request.nextUrl.clone();
    login.pathname = "/login";
    login.search = `?next=${encodeURIComponent(pathname + search)}`;
    const redirect = NextResponse.redirect(login, 303);
    // Preserve expired-session cookie deletions on redirect.
    for (const cookie of response.cookies.getAll()) redirect.cookies.set(cookie);
    redirect.headers.set("Cache-Control", "private, no-store");
    return redirect;
  }
  return await withReferral(request, response);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
