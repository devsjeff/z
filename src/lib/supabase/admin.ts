import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getPublicEnv, getServerEnv } from "@/lib/env";

/**
 * Service-role client. BYPASSES Row Level Security — only use it after the
 * caller has been authorised in server code, and only for: staff invitations,
 * signed upload URLs, verified webhook processing and maintenance jobs.
 * Never import this module from a Client Component.
 */
export function createAdminClient(): SupabaseClient {
  const { supabaseUrl } = getPublicEnv();
  const { supabaseSecretKey } = getServerEnv();
  if (!supabaseUrl || !supabaseSecretKey) {
    throw new Error("Server is missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SECRET_KEY.");
  }
  return createClient(supabaseUrl, supabaseSecretKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
