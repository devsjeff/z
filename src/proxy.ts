import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { REFERRAL_CONFLICT_COOKIE, REFERRAL_COOKIE, REFERRAL_MAX_AGE_SECONDS, referralDecision, signReferral, verifyReferral } from "@/lib/referral-token";

/** Paths that work without a session. Everything else requires sign-in. */
const PUBLIC_PATHS = [
  "/login",
  "/forgot-password",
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

/** Ask the database whether a referral code belongs to an active agent. null = could not check. */
async function referralCodeIsActive(code: string): Promise<boolean | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return null;
  try {
    const res = await fetch(`${url}/rest/v1/rpc/check_referral_code`, {
      method: "POST",
      headers: { apikey: key, authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify({ p_code: code }),
      signal: AbortSignal.timeout(2000),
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
  if (pathname !== "/auth/confirm" && (sp.has("token_hash") || (sp.has("code") && (pathname === "/" || pathname === "/login")))) {
    const confirm = request.nextUrl.clone();
    confirm.pathname = "/auth/confirm";
    return NextResponse.redirect(confirm);
  }

  if (!url || !key) {
    if (isPublic(pathname)) return await withReferral(request, response);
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

  // Check the live Auth session so global sign-out/password changes are
  // honored even when a previously issued access token has not expired.
  const { data } = await supabase.auth.getUser();
  const signedIn = Boolean(data.user?.id);

  if (!signedIn && !isPublic(pathname)) {
    const login = request.nextUrl.clone();
    login.pathname = "/login";
    login.search = `?next=${encodeURIComponent(pathname + search)}`;
    return NextResponse.redirect(login);
  }
  if (signedIn && pathname === "/login") {
    const dashboard = request.nextUrl.clone();
    dashboard.pathname = "/dashboard";
    dashboard.search = "";
    return NextResponse.redirect(dashboard);
  }
  return await withReferral(request, response);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
