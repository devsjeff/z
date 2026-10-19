import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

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

const REFERRAL_COOKIE = "zep_ref";

/**
 * Remember a sales agent's referral code (?ref=ABCD1234) for 30 days so a
 * later quote request is credited to them. Silent: nothing is shown to visitors.
 */
function withReferral(request: NextRequest, response: NextResponse) {
  const ref = request.nextUrl.searchParams.get("ref")?.toUpperCase();
  if (ref && /^[A-Z0-9]{8}$/.test(ref)) {
    response.cookies.set(REFERRAL_COOKIE, ref, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });
  }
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
    if (isPublic(pathname)) return withReferral(request, response);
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
  return withReferral(request, response);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
