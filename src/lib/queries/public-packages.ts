import "server-only";
import { unstable_cache } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createPublicClient } from "@/lib/supabase/public";
import { isSupabaseConfigured } from "@/lib/env";
import type { PublicPackage, PublicQuote } from "@/lib/domain/quotes";
import { QUOTE_TOKEN_PATTERN } from "@/lib/domain/quotes";

/**
 * Public website reads. These run as the visitor (anonymous or signed in)
 * through SECURITY DEFINER functions that return only customer-safe fields —
 * no service-role key is involved.
 */

/** Active packages, or null when the catalogue cannot be loaded right now. */
const getCachedPublicPackages = unstable_cache(
  async (): Promise<PublicPackage[] | null> => {
    if (!isSupabaseConfigured()) return null;
    const { data, error } = await createPublicClient().rpc("get_public_packages");
    if (error) {
      // PGRST202/PGRST205: the packages migration is not applied yet — expected, the site falls back.
      if (error.code !== "PGRST202" && error.code !== "PGRST205")
        console.error("[pricing] could not load packages", { code: error.code });
      return null;
    }
    return (data ?? []) as PublicPackage[];
  },
  ["zep-public-packages-v1"],
  { revalidate: 60, tags: ["public-packages"] },
);

/** Public-only package data; short cache, invalidated immediately by founder edits. */
export async function getPublicPackages(): Promise<PublicPackage[] | null> {
  return getCachedPublicPackages();
}

export async function getPublicPackage(slug: string): Promise<PublicPackage | null> {
  if (!/^[a-z0-9][a-z0-9-]{1,58}[a-z0-9]$/.test(slug)) return null;
  const packages = await getPublicPackages();
  return packages?.find((p) => p.slug === slug) ?? null;
}

export type PublicQuoteResult = { ok: true; quote: PublicQuote } | { ok: false; reason: "invalid" | "unavailable" };

export async function getPublicQuote(token: string): Promise<PublicQuoteResult> {
  if (!QUOTE_TOKEN_PATTERN.test(token)) return { ok: false, reason: "invalid" };
  if (!isSupabaseConfigured()) return { ok: false, reason: "unavailable" };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_public_quote", { p_token: token });
  if (error) {
    if (error.code === "P0002") return { ok: false, reason: "invalid" };
    console.error("[proposal] could not load quote", { code: error.code });
    return { ok: false, reason: "unavailable" };
  }
  return { ok: true, quote: data as PublicQuote };
}
