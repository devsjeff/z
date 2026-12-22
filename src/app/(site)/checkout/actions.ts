"use server";

import { createHash } from "node:crypto";
import { headers } from "next/headers";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getServerEnv, isSupabaseConfigured } from "@/lib/env";
import { parsePhone } from "@/lib/domain/contact";
import { flagReferralConflict, readReferral } from "@/lib/referral-cookies";
import type { PriceBreakdown } from "@/lib/domain/pricing";
import { quoteLinkPath, QUOTE_TOKEN_PATTERN } from "@/lib/domain/quotes";
import { buildTemplateSnapshot, getTemplate, isTemplateAllowedFor, pagesWithin } from "@/lib/site-templates/catalog";
import { enquiryContactFields, fieldErrorsOf } from "@/lib/validation/enquiry";
import { createLinkForPayment } from "@/lib/payments/service";
import { CUSTOM_DESIGN_ID, CUSTOM_DESIGN_PACKAGES, getWebsitePackage } from "@/lib/domain/website-packages";
import { templateTier } from "@/lib/site-templates/tiers";
import { PUBLIC_ONLINE_CHECKOUT_ENABLED } from "../public-offer";

const selectionSchema = z.object({
  slug: z.string().regex(/^[a-z0-9][a-z0-9-]{1,58}[a-z0-9]$/),
  extraPages: z.number().int().min(0).max(100),
  addons: z.array(z.string().regex(/^[a-z0-9][a-z0-9-]{1,39}$/)).max(20),
});

export type PreviewResult = { ok: true; price: PriceBreakdown } | { ok: false; error: string };

/**
 * Step 1: the price shown for review is calculated by the database from the
 * package record (the browser only says which package, pages and add-ons).
 */
export async function previewCheckoutAction(input: unknown): Promise<PreviewResult> {
  if (!PUBLIC_ONLINE_CHECKOUT_ENABLED) {
    return { ok: false, error: "Online checkout is not enabled for this selection. Please request a written quote instead." };
  }
  const parsed = selectionSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Please check your choices." };
  if (!isSupabaseConfigured()) return { ok: false, error: "Online checkout is not available right now. Please ask us for a quote." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("price_public_package", {
    p_slug: parsed.data.slug,
    p_extra_pages: parsed.data.extraPages,
    p_addons: parsed.data.addons,
  });
  if (error) {
    if (error.code === "P0001" || error.code === "P0002") return { ok: false, error: error.message };
    console.error("[checkout] price preview failed", { code: error.code });
    return { ok: false, error: "We could not calculate the price right now. Please try again." };
  }
  return { ok: true, price: (data as { price: PriceBreakdown }).price };
}

const orderSchema = selectionSchema.extend({
  ...enquiryContactFields,
  templateId: z.string().trim().min(1, "Choose a design for your website.").max(80),
  /** The total the customer reviewed — compared, never charged. */
  expectedTotal: z.number().int().min(1).max(10_000_000_000),
  website: z.string().max(0, "Invalid request."),
  startedAt: z.number(),
});

export type OrderResult = { ok: true; url: string } | { ok: false; error: string; fieldErrors?: Record<string, string>; priceChanged?: boolean };

/**
 * Step 2: place the order. The database re-prices it, refuses a changed price,
 * records an accepted quote, a project and a payment REQUEST. A payment link is
 * created only when the founder pre-approved online payments for the package;
 * nothing is marked paid until a verified Razorpay event arrives.
 */
export async function placeOrderAction(input: unknown): Promise<OrderResult> {
  if (!PUBLIC_ONLINE_CHECKOUT_ENABLED) {
    return { ok: false, error: "Online ordering is not enabled for this selection. Please request a written quote instead." };
  }
  const parsed = orderSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: "Please check the highlighted fields.", fieldErrors: fieldErrorsOf(parsed.error) };
  }
  const v = parsed.data;
  if (Date.now() - v.startedAt < 3000) return { ok: false, error: "Please take a moment to review your order, then try again." };
  if (!isSupabaseConfigured() || !getServerEnv().supabaseSecretKey) {
    return { ok: false, error: "Online checkout is not available right now. Please ask us for a quote." };
  }

  // "custom" = a design made only for this customer; offered only with the custom package.
  const custom = v.templateId === CUSTOM_DESIGN_ID;
  const selectedPackage = getWebsitePackage(v.slug);
  if (!selectedPackage) return { ok: false, error: "That website package is not available. Please choose a current package." };
  if (custom && !CUSTOM_DESIGN_PACKAGES.includes(v.slug)) {
    return { ok: false, error: "Please check the highlighted fields.", fieldErrors: { templateId: "Choose one of our designs for this package." } };
  }
  const template = custom ? null : getTemplate(v.templateId);
  if (!custom && !template) return { ok: false, error: "Please check the highlighted fields.", fieldErrors: { templateId: "Choose a design from the list." } };
  if (template && !selectedPackage.designTiers.includes(templateTier(template))) {
    return {
      ok: false,
      error: "That design does not match the selected website package.",
      fieldErrors: { templateId: `Choose a ${selectedPackage.designTiers.map((tier) => `${tier} tier`).join(" or ")} design, or select a package that includes this design.` },
    };
  }
  if (template && !isTemplateAllowedFor(template, v.category)) {
    return {
      ok: false,
      error: "Please check the highlighted fields.",
      fieldErrors: { templateId: `“${template.name}” is made for a different type of business. Choose a matching design.` },
    };
  }

  // Signed, first-valid-wins referral (see src/lib/referral-token.ts).
  const referral = await readReferral();
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? "";
  const ipHash = ip ? createHash("sha256").update(`zep-enquiry:${new Date().toISOString().slice(0, 10)}:${ip}`).digest("hex") : null;

  const admin = createAdminClient();
  const { data, error } = await admin.rpc("create_instant_order", {
    p_package_slug: v.slug,
    p_extra_pages: v.extraPages,
    p_addons: v.addons,
    p_expected_total: v.expectedTotal,
    p_customer: {
      name: v.name,
      phone: parsePhone(v.phone)?.display ?? v.phone,
      email: v.email,
      business_name: v.businessName,
      category: v.category || template?.category || "other",
      city: v.city,
      message: v.message,
    },
    // The snapshot is built on the server from the curated catalog.
    // Its page list is cut to what the package (plus paid extra pages) includes.
    p_template: template
      ? {
          template_id: template.id,
          template_version: template.version,
          template_snapshot: { ...buildTemplateSnapshot(template), pages: pagesWithin(template.pages, selectedPackage.includedPages + v.extraPages) },
        }
      : {},
    p_referral_code: referral.code,
    p_ip_hash: ipHash,
  });
  if (error) {
    if (error.code === "P0001" || error.code === "P0002") {
      return { ok: false, error: error.message, priceChanged: error.message.includes("price has changed") };
    }
    console.error("[checkout] order failed", { code: error.code });
    return { ok: false, error: "We could not place your order right now. Please try again in a few minutes." };
  }
  const order = data as { token: string; payment_id: string; payment_status: string; project_id?: string };
  if (referral.conflict && order.project_id) {
    const { data: leadRow } = await admin.from("leads").select("reference").eq("project_id", order.project_id).maybeSingle();
    await flagReferralConflict(leadRow?.reference ?? null, referral.conflict);
  }
  if (!QUOTE_TOKEN_PATTERN.test(order.token)) return { ok: false, error: "Something went wrong. Please contact us." };

  // Pre-approved by the founder for this package: create the provider link now.
  // If that fails the order stands; the order page says we will send the link.
  if (order.payment_status === "approved") {
    const link = await createLinkForPayment(order.payment_id, null);
    if (!link.ok) console.error("[checkout] payment link could not be created", { payment: order.payment_id });
  }
  return { ok: true, url: quoteLinkPath(order.token) };
}

/** Customer accepts or declines a quote they received by link. */
export async function respondToQuoteAction(input: unknown): Promise<{ ok: true } | { ok: false; error: string }> {
  const parsed = z
    .object({
      token: z.string().regex(QUOTE_TOKEN_PATTERN),
      version: z.number().int().min(1),
      accept: z.boolean(),
      name: z.string().trim().max(120),
      reason: z.string().trim().max(1000),
    })
    .safeParse(input);
  if (!parsed.success) return { ok: false, error: "Please check your answer." };
  if (!isSupabaseConfigured()) return { ok: false, error: "This is not available right now. Please contact us." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("respond_to_quote", {
    p_token: parsed.data.token,
    p_version: parsed.data.version,
    p_accept: parsed.data.accept,
    p_name: parsed.data.name,
    p_reason: parsed.data.reason || null,
  });
  if (error) {
    if (error.code === "P0001" || error.code === "P0002") return { ok: false, error: error.message };
    console.error("[proposal] response failed", { code: error.code });
    return { ok: false, error: "We could not save your answer. Please try again." };
  }
  if (parsed.data.accept) await prepareBookingLink(parsed.data.token);
  return { ok: true };
}

/**
 * After an online acceptance: if the project is ready, the database approves
 * the booking request by its rules and we create the secure link straight
 * away, so the quote page shows "Pay booking" without waiting for staff.
 * Failures never undo the acceptance; staff can still send the link.
 */
async function prepareBookingLink(token: string) {
  try {
    const admin = createAdminClient();
    const { data: paymentId, error } = await admin.rpc("prepare_booking_after_acceptance", { p_token: token });
    if (error) {
      if (error.code !== "PGRST202") console.error("[proposal] booking not prepared", { code: error.code });
      return;
    }
    if (typeof paymentId === "string") {
      const link = await createLinkForPayment(paymentId, null);
      if (!link.ok) console.error("[proposal] booking link could not be created", { payment: paymentId });
    }
  } catch (e) {
    console.error("[proposal] booking preparation failed", { message: (e as Error).message.slice(0, 200) });
  }
}
