import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { getAppOrigin } from "@/lib/app-url";
import { formatPackagePrice, WEBSITE_PACKAGES } from "@/lib/domain/website-packages";

export interface SalesKit {
  /** Design gallery with the person's referral code (null when they have no code). */
  designsLink: string | null;
  city: string;
  /** Lowest fixed package price, e.g. "₹4,000". */
  fromPrice: string;
}

/** The person's own profile row, read once per request (shared by dashboard sections). */
export const getOwnProfileRow = cache(async (userId: string) => {
  const supabase = await createClient();
  // select("*") keeps working before newer profile columns exist.
  const { data } = await supabase.from("profiles").select("*").eq("id", userId).maybeSingle();
  return data as { referral_code?: string | null; city?: string | null } | null;
});

/** Everything the sales kit needs for one person, read once per request. */
export const getSalesKit = cache(async (userId: string): Promise<SalesKit> => {
  const profile = await getOwnProfileRow(userId);
  const code = profile?.referral_code && /^[A-Z0-9]{8}$/.test(profile.referral_code) ? profile.referral_code : null;
  const fixed = WEBSITE_PACKAGES.filter((p) => p.mode !== "quote").map((p) => p.price);
  return {
    designsLink: code ? `${await getAppOrigin()}/designs?ref=${code}` : null,
    city: profile?.city?.trim() ?? "",
    fromPrice: formatPackagePrice(fixed.length ? Math.min(...fixed) : 400000),
  };
});
