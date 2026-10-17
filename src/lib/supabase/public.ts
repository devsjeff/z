import "server-only";
import { createClient } from "@supabase/supabase-js";
import { getPublicEnv } from "@/lib/env";

/**
 * Cookie-free client for PUBLIC website reads (packages, prices). It runs as
 * the anonymous role, so it can only call functions granted to `anon`, and it
 * does not touch the visitor's session — which lets public pages stay
 * statically cached.
 */
export function createPublicClient() {
  const { supabaseUrl, supabasePublishableKey } = getPublicEnv();
  return createClient(supabaseUrl, supabasePublishableKey, { auth: { persistSession: false, autoRefreshToken: false } });
}
