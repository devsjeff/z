import "server-only";
import { mustChangePassword } from "./first-password";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/env";
import { can, isRole, type Capability, type Role } from "@/lib/domain/roles";

export interface CurrentUser {
  id: string;
  email: string;
  fullName: string;
  role: Role;
  phone: string | null;
  /** Set when the founder is viewing the portal as this person (read-only). */
  viewedBy?: { id: string; fullName: string };
}

type SessionState =
  | { kind: "signed_out" }
  | { kind: "needs_recovery" }
  | { kind: "no_profile"; id: string }
  | { kind: "inactive"; id: string }
  | { kind: "active"; user: CurrentUser };

export const VIEW_AS_COOKIE = "zep_view_as";
const VIEW_AS_ROLES: Role[] = ["manager", "developer", "sales"];

/**
 * Data Access Layer entry point. Verifies the live Auth session and loads the
 * profile of the signed-in person. Cached per request.
 */
export const getSessionState = cache(async (): Promise<SessionState> => {
  // Session-dependent pages must never be prerendered at build time.
  await connection();
  if (!isSupabaseConfigured()) return { kind: "signed_out" };
  const supabase = await createClient();
  // Unlike local JWT verification, getUser checks that the session still exists
  // on the Auth server, so global sign-out/password changes take effect on the
  // user's next app request even while an old access token has not expired.
  const { data, error } = await supabase.auth.getUser();
  const sub = data.user?.id;
  if (error || !sub) return { kind: "signed_out" };

  if (mustChangePassword(data.user)) return {kind:"needs_recovery"};
  const { data: profile } = await supabase
    .from("profiles")
    .select("id, email, full_name, role, phone, is_active")
    .eq("id", sub)
    .maybeSingle();
  if (!profile || !isRole(profile.role)) return { kind: "no_profile", id: sub };
  if (!profile.is_active) return { kind: "inactive", id: sub };
  return {
    kind: "active",
    user: { id: profile.id, email: profile.email, fullName: profile.full_name, role: profile.role, phone: profile.phone },
  };
});

/**
 * Founder "view as": the founder can see the portal exactly as a manager,
 * developer or sales agent sees it. The cookie only holds a profile id; it is
 * honoured only while the REAL signed-in user is an active founder, and every
 * write is refused while viewing (see actionUser).
 */
export const getViewAsTarget = cache(async (real: CurrentUser): Promise<CurrentUser | null> => {
  if (real.role !== "founder") return null;
  const id = (await cookies()).get(VIEW_AS_COOKIE)?.value;
  if (!id || !/^[0-9a-f-]{36}$/.test(id) || id === real.id) return null;
  const supabase = await createClient();
  const { data } = await supabase.from("profiles").select("id, email, full_name, role, phone, is_active").eq("id", id).maybeSingle();
  if (!data || !data.is_active || !isRole(data.role) || !VIEW_AS_ROLES.includes(data.role)) return null;
  return {
    id: data.id,
    email: data.email,
    fullName: data.full_name,
    role: data.role,
    phone: data.phone,
    viewedBy: { id: real.id, fullName: real.fullName },
  };
});

async function requireSignedIn(): Promise<CurrentUser> {
  const state = await getSessionState();
  if (state.kind === "needs_recovery") redirect("/forgot-password");
  if (state.kind === "signed_out") redirect("/login");
  if (state.kind === "no_profile") redirect("/forbidden?reason=no-profile");
  if (state.kind === "inactive") redirect("/forbidden?reason=inactive");
  return state.user;
}

/**
 * Require an active STAFF member for the internal portal. Client accounts are
 * sent to the client portal. When the founder is viewing as someone, that
 * person is returned (with `viewedBy` set).
 */
export async function requireUser(): Promise<CurrentUser> {
  const real = await requireSignedIn();
  if (real.role === "client") redirect("/portal");
  return (await getViewAsTarget(real)) ?? real;
}

/** The real signed-in person, ignoring "view as". */
export async function requireRealUser(): Promise<CurrentUser> {
  const real = await requireSignedIn();
  if (real.role === "client") redirect("/portal");
  return real;
}

/** Require a client (customer) account for the client portal. */
export async function requireClient(): Promise<CurrentUser> {
  const real = await requireSignedIn();
  if (real.role !== "client") redirect("/dashboard");
  return real;
}

export async function requireCapability(capability: Capability): Promise<CurrentUser> {
  const user = await requireUser();
  if (!can(user.role, capability)) redirect("/forbidden");
  return user;
}

export async function requireRole(...roles: Role[]): Promise<CurrentUser> {
  const user = await requireUser();
  if (!roles.includes(user.role)) redirect("/forbidden");
  return user;
}

/** For Server Actions: the real signed-in user (never the "view as" target), or null. */
export async function getActionUser(): Promise<CurrentUser | null> {
  const state = await getSessionState();
  return state.kind === "active" ? state.user : null;
}

export async function isViewingAs(real: CurrentUser): Promise<boolean> {
  return (await getViewAsTarget(real)) !== null;
}
