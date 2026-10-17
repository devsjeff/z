import "server-only";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

export interface AuthAccountInfo {
  lastSignInAt: string | null;
  /** Created with a password (confirmed without an invitation email). */
  hasOwnSignIn: boolean;
}

const PER_PAGE = 1000;
const MAX_PAGES = 20;

/**
 * Last sign-in per account, read from Supabase Auth with the service-role
 * client — but only after the database confirmed (as the signed-in user) that
 * the caller is a founder or manager. Returns null when that check fails or
 * Auth cannot be reached, so the page shows "unknown" instead of guessing.
 * Only the two fields the Team page needs leave this function.
 */
export async function getAuthAccountInfo(): Promise<Map<string, AuthAccountInfo> | null> {
  const supabase = await createClient();
  const { error: denied } = await supabase.rpc("assert_can_manage_account", { p_target_role: null, p_user_id: null });
  if (denied) return null;

  try {
    const admin = createAdminClient();
    const info = new Map<string, AuthAccountInfo>();
    for (let page = 1; page <= MAX_PAGES; page++) {
      const { data, error } = await admin.auth.admin.listUsers({ page, perPage: PER_PAGE });
      if (error) {
        console.error("[team] could not list auth users", { status: error.status });
        return null;
      }
      for (const u of data.users) {
        info.set(u.id, {
          lastSignInAt: u.last_sign_in_at ?? null,
          hasOwnSignIn: !u.invited_at && Boolean(u.email_confirmed_at),
        });
      }
      if (data.users.length < PER_PAGE) break;
    }
    return info;
  } catch (error) {
    console.error("[team] auth admin unavailable", { message: (error as Error).message.slice(0, 200) });
    return null;
  }
}
