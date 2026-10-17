import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

export interface PublicLeadInput {
  p_name: string;
  p_phone: string;
  p_email: string;
  p_business_name: string;
  p_category: string;
  p_city: string;
  p_service: string;
  p_template_id: string;
  p_message: string;
  p_referral_code: string | null;
  p_ip_hash: string | null;
  p_package_slug?: string | null;
}

/**
 * Saves a public enquiry with the service-role client (submit_public_lead is
 * service-only and rate limited in the database). The package argument only
 * exists after the packages migration, so it is sent only when set and the
 * call is retried without it on an older database.
 */
export async function submitPublicLead(input: PublicLeadInput) {
  const admin = createAdminClient();
  const { p_package_slug, ...base } = input;
  if (p_package_slug) {
    const withPackage = await admin.rpc("submit_public_lead", { ...base, p_package_slug });
    if (withPackage.error?.code !== "PGRST202") return withPackage;
  }
  return admin.rpc("submit_public_lead", base);
}
