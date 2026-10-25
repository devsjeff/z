"use server";

import { z } from "zod";
import { revalidatePath, revalidateTag } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { actionUser, dbErrorMessage, fail, ok, type ActionResult } from "@/lib/actions";
import { parseMajorToSubunits } from "@/lib/domain/money";
import { addonCode, GST_MODES, PACKAGE_MODES } from "@/lib/domain/pricing";

/** Rupee amount that may be zero ("0", "" → 0). */
function rupeesToPaise(value: string): number | null {
  const v = value.trim();
  if (v === "" || /^0+(\.0{1,2})?$/.test(v)) return 0;
  return parseMajorToSubunits(v);
}

const int = (label: string, min: number, max: number) =>
  z.number({ error: `${label} must be a number.` }).int(`${label} must be a whole number.`).min(min, `${label} must be at least ${min}.`).max(max, `${label} must be at most ${max}.`);

const packageSchema = z.object({
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9][a-z0-9-]{1,58}[a-z0-9]$/, "Web address: 3–60 lowercase letters, numbers or dashes."),
  name: z.string().trim().min(1, "Give the package a name.").max(80),
  description: z.string().trim().max(1000),
  mode: z.enum(PACKAGE_MODES),
  basePrice: z.string(),
  includedPages: int("Included pages", 1, 100),
  features: z.string().max(4000),
  addons: z
    .array(z.object({ code: z.string().max(40), name: z.string().trim().min(1, "Every add-on needs a name.").max(80), price: z.string() }))
    .max(20, "Add at most 20 add-ons."),
  extraPagePrice: z.string(),
  maxExtraPages: int("Maximum extra pages", 0, 100),
  gstMode: z.enum(GST_MODES),
  gstRatePercent: z.string().regex(/^\d{1,2}(\.\d{1,2})?$/, "Enter the GST rate as a percentage, e.g. 18."),
  deliveryDays: int("Delivery estimate", 1, 365),
  terms: z.string().trim().max(4000),
  isActive: z.boolean(),
  checkoutPreapproved: z.boolean(),
  sortOrder: int("Display order", 0, 1000),
});

export type PackageFormInput = z.input<typeof packageSchema>;

/** Founder only. The database function re-checks the role and every rule. */
export async function savePackageAction(packageId: string | null, input: unknown): Promise<ActionResult<{ id: string }>> {
  const auth = await actionUser("packages.manage");
  if (auth.error) return auth.error;
  if (packageId !== null && !z.uuid().safeParse(packageId).success) return fail("Invalid package.");
  const parsed = packageSchema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0].message);
  const v = parsed.data;

  const basePrice = rupeesToPaise(v.basePrice);
  if (basePrice === null) return fail("Enter a valid base price in rupees, e.g. 14999.");
  const extraPagePrice = rupeesToPaise(v.extraPagePrice);
  if (extraPagePrice === null) return fail("Enter a valid extra-page price in rupees.");
  const gstRateBp = Math.round(Number(v.gstRatePercent) * 100);
  if (gstRateBp > 2800) return fail("GST rate must be 28% or less.");

  const codes: string[] = [];
  const addons = [];
  for (const a of v.addons) {
    const price = rupeesToPaise(a.price);
    if (price === null) return fail(`Enter a valid price for “${a.name}”.`);
    // Keep existing codes so quotes that refer to them stay readable.
    const code = /^[a-z0-9][a-z0-9-]{1,39}$/.test(a.code) && !codes.includes(a.code) ? a.code : addonCode(a.name, codes);
    codes.push(code);
    addons.push({ code, name: a.name, price });
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("save_service_package", {
    p_package_id: packageId,
    p_package: {
      slug: v.slug,
      name: v.name,
      description: v.description,
      mode: v.mode,
      base_price: basePrice,
      included_pages: v.includedPages,
      features: v.features
        .split("\n")
        .map((f) => f.trim())
        .filter(Boolean),
      addons,
      extra_page_price: extraPagePrice,
      max_extra_pages: v.maxExtraPages,
      gst_mode: v.gstMode,
      gst_rate_bp: v.gstMode === "none" ? 0 : gstRateBp,
      delivery_days: v.deliveryDays,
      terms: v.terms,
      is_active: v.isActive,
      checkout_preapproved: v.mode === "instant" && v.checkoutPreapproved,
      sort_order: v.sortOrder,
    },
  });
  if (error) return fail(dbErrorMessage(error, "save_service_package"));
  revalidateTag("public-packages", { expire: 0 });
  for (const path of ["/", "/pricing", "/designs", "/services-overview", "/careers", "/checkout/[slug]"]) revalidatePath(path);
  return ok({ id: data as string }, packageId ? "Package saved" : "Package created");
}
