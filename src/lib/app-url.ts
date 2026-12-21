import "server-only";
import { headers } from "next/headers";

/**
 * The public origin of this app (scheme + host), used in links we send by
 * email or to payment providers: password recovery, invitations, payment
 * callbacks and referral links.
 *
 * Order of preference:
 *   1. NEXT_PUBLIC_APP_URL (the configured canonical URL)
 *   2. On Vercel production: VERCEL_PROJECT_PRODUCTION_URL (custom domain or *.vercel.app)
 *   3. On other Vercel deployments: VERCEL_URL
 *   4. The current request's host in development only
 *   5. http://localhost:3000 — local development only
 *
 * On a Vercel deployment, http:// and localhost/loopback candidates are
 * ignored, so production links can never point at localhost.
 */
export interface OriginInputs {
  appUrl?: string;
  production?: boolean;
  vercelEnv?: string;
  vercelProductionUrl?: string;
  vercelUrl?: string;
  requestOrigin?: string | null;
}

const LOOPBACK = /^(localhost|127(?:\.\d{1,3}){3}|\[::1\]|0\.0\.0\.0)$/i;

function normalize(candidate: string | null | undefined, deployed: boolean): string | null {
  const raw = (candidate ?? "").trim();
  if (!raw) return null;
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  if (url.username || url.password) return null;
  if (deployed && (url.protocol !== "https:" || LOOPBACK.test(url.hostname))) return null;
  return url.origin;
}

export function resolveAppOrigin(inputs: OriginInputs): string {
  // Protect production deployments on non-Vercel hosts too. NEXT_PUBLIC_APP_URL
  // is often copied from .env.local; never let that make a production email
  // link point back to a developer's localhost.
  const deployed = inputs.production === true || Boolean(inputs.vercelEnv);
  const candidates = [
    inputs.appUrl,
    inputs.vercelEnv === "production" ? inputs.vercelProductionUrl : undefined,
    inputs.vercelUrl,
    deployed ? undefined : inputs.requestOrigin,
  ];
  for (const c of candidates) {
    const origin = normalize(c, deployed);
    if (origin) return origin;
  }
  if (!deployed) return "http://localhost:3000";
  throw new Error("Cannot determine the public app URL. Set NEXT_PUBLIC_APP_URL to your https:// address.");
}

async function requestOrigin(): Promise<string | null> {
  try {
    const h = await headers();
    const host = h.get("x-forwarded-host") ?? h.get("host");
    if (!host) return null;
    const proto = h.get("x-forwarded-proto")?.split(",")[0]?.trim() ?? (host.startsWith("localhost") ? "http" : "https");
    return `${proto}://${host}`;
  } catch {
    return null; // outside a request (scripts, build)
  }
}

export async function getAppOrigin(): Promise<string> {
  return resolveAppOrigin({
    appUrl: process.env.NEXT_PUBLIC_APP_URL,
    production: process.env.NODE_ENV === "production",
    vercelEnv: process.env.VERCEL_ENV,
    vercelProductionUrl: process.env.VERCEL_PROJECT_PRODUCTION_URL,
    vercelUrl: process.env.VERCEL_URL,
    requestOrigin: await requestOrigin(),
  });
}

/**
 * Where Supabase sends people from invitation and recovery emails. The email
 * templates append `?token_hash=…&type=…&next=/update-password`.
 */
export async function authEmailRedirect(): Promise<string> {
  return `${await getAppOrigin()}/auth/confirm`;
}
