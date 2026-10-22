"use server";

import { createHash } from "node:crypto";
import { headers } from "next/headers";
import { z } from "zod";
import { submitPublicLead } from "@/lib/queries/submit-lead";
import { getServerEnv, isSupabaseConfigured } from "@/lib/env";
import { parsePhone } from "@/lib/domain/contact";
import { composeEnquiryMessage, enquiryContactFields, fieldErrorsOf } from "@/lib/validation/enquiry";
import { flagReferralConflict, readReferral } from "@/lib/referral-cookies";
import { getTemplate } from "@/lib/site-templates/catalog";
import { PUBLIC_ENQUIRY_SERVICES } from "./public-offer";

export interface EnquiryState {
  ok?: boolean;
  reference?: string;
  error?: string;
  fieldErrors?: Record<string, string>;
}

const schema = z.object({
  ...enquiryContactFields,
  service: z.enum(PUBLIC_ENQUIRY_SERVICES, { error: "Choose an available website service." }),
  templateId: z.string().trim().max(80),
  packageSlug: z.string().max(60),
  // Custom projects: extra requirement details (all optional).
  referenceSites: z.string().trim().max(600, "Keep reference links under 600 characters."),
  budget: z.string().trim().max(60),
  deadline: z.string().trim().max(60),
});


/**
 * Public "Get a free quote" form. No login. Protected by a honeypot field, a
 * minimum fill time and database-side rate limits. If the visitor arrived via
 * a sales agent's referral link, the enquiry is credited to that agent —
 * nothing about this is shown to the visitor.
 */
export async function submitEnquiryAction(_prev: EnquiryState, formData: FormData): Promise<EnquiryState> {
  // Bots usually fill every field (honeypot) or submit instantly.
  const startedAt = Number(formData.get("startedAt"));
  if (String(formData.get("website") ?? "") !== "" || !Number.isFinite(startedAt) || Date.now() - startedAt < 2500) {
    return { ok: true, reference: "RECEIVED" };
  }
  const parsed = schema.safeParse({
    name: formData.get("name") ?? "",
    phone: formData.get("phone") ?? "",
    email: formData.get("email") ?? "",
    businessName: formData.get("businessName") ?? "",
    category: formData.get("category") ?? "",
    city: formData.get("city") ?? "",
    service: formData.get("service") ?? "",
    templateId: formData.get("templateId") ?? "",
    message: formData.get("message") ?? "",
    consent: formData.get("consent") ?? "",
    packageSlug: formData.get("packageSlug") ?? "",
    referenceSites: formData.get("referenceSites") ?? "",
    budget: formData.get("budget") ?? "",
    deadline: formData.get("deadline") ?? "",
  });
  if (!parsed.success) {
    return { error: "Please check the highlighted fields.", fieldErrors: fieldErrorsOf(parsed.error) };
  }
  if (!isSupabaseConfigured() || !getServerEnv().supabaseSecretKey) {
    return { error: "We could not send your request right now. Please try again later." };
  }

  const v = parsed.data;
  // Signed, first-valid-wins referral (see src/lib/referral-token.ts).
  const referral = await readReferral();
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? "";
  const ipHash = ip ? createHash("sha256").update(`zep-enquiry:${new Date().toISOString().slice(0, 10)}:${ip}`).digest("hex") : null;

  const { data, error } = await submitPublicLead({
    p_name: v.name,
    p_phone: parsePhone(v.phone)?.display ?? v.phone,
    p_email: v.email,
    p_business_name: v.businessName,
    p_category: v.category,
    p_city: v.city,
    p_service: v.service,
    p_template_id: getTemplate(v.templateId) ? v.templateId : "",
    p_message: composeEnquiryMessage(v),
    p_referral_code: referral.code,
    p_ip_hash: ipHash,
    // Unknown or inactive packages are ignored by the database.
    p_package_slug: /^[a-z0-9][a-z0-9-]{1,58}[a-z0-9]$/.test(v.packageSlug) ? v.packageSlug : null,
  });
  if (error) {
    if (error.code === "P0001") return { error: error.message };
    console.error("[enquiry] could not save", { code: error.code });
    return { error: "We could not send your request right now. Please try again in a few minutes." };
  }
  await flagReferralConflict(String(data), referral.conflict);
  return { ok: true, reference: String(data) };
}
