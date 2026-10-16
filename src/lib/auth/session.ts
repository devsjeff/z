import "server-only";
import { cache } from "react";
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
}

type SessionState =
  | { kind: "signed_out" }
  | { kind: "no_profile"; id: string }
  | { kind: "inactive"; id: string }
  | { kind: "active"; user: CurrentUser };

/**
 * Data Access Layer entry point. Verifies the session JWT (getClaims) and
 * loads the staff profile. Cached per request.
 */
export const getSessionState = cache(async (): Promise<SessionState> => {
  // Session-dependent pages must never be prerendered at build time.
  await connection();
  if (!isSupabaseConfigured()) return { kind: "signed_out" };
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  const sub = data?.claims?.sub;
  if (error || !sub) return { kind: "signed_out" };

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, email, full_name, role, phone, is_active")
    .eq("id", sub)
    .maybeSingle();
  if (!profile || !isRole(profile.role)) return { kind: "no_profile", id: sub };
  if (!profile.is_active) return { kind: "inactive", id: sub };
  return {
    kind: "active",
    user: {
      id: profile.id,
      email: profile.email,
      fullName: profile.full_name,
      role: profile.role,
      phone: profile.phone,
    },
  };
});

/** Require an active staff member. Redirects otherwise. */
export async function requireUser(): Promise<CurrentUser> {
  const state = await getSessionState();
  if (state.kind === "signed_out") redirect("/login");
  if (state.kind === "no_profile") redirect("/forbidden?reason=no-profile");
  if (state.kind === "inactive") redirect("/forbidden?reason=inactive");
  return state.user;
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

/** For Server Actions: returns the user or null instead of redirecting. */
export async function getActionUser(): Promise<CurrentUser | null> {
  const state = await getSessionState();
  return state.kind === "active" ? state.user : null;
}
