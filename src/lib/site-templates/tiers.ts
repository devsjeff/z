import type { BusinessCategory } from "@/lib/domain/page-templates";
import { getWebsitePackage, type DesignTier } from "@/lib/domain/website-packages";
import type { SiteTemplate } from "./types";

/**
 * Design tier and style metadata. Business CATEGORY (restaurant, clinic…) and
 * design TIER (simple / standard / premium) are separate: a restaurant can
 * have a simple, a standard and a premium design. Packages recommend tiers
 * (see WebsitePackage.designTiers).
 *
 * Existing designs are mapped here so their ids, versions and saved project
 * snapshots stay untouched. New designs set `tier` on the definition itself.
 */
const TIER_BY_ID: Record<string, DesignTier> = {
  // Simple — affordable, focused, fast to launch
  "gym-bright-local": "basic",
  "restaurant-family": "basic",
  "catering-local-party": "basic",
  "salon-unisex": "basic",
  "edu-kids": "basic",
  "hotel-budget": "basic",
  "retail-kirana": "basic",
  "services-repair": "basic",
  "services-cleaning": "basic",
  "realestate-broker": "basic",
  "auto-bike": "basic",
  "event-birthday": "basic",
  // Standard — complete multi-section business sites
  "gym-dark-studio": "standard",
  "cafe-casual": "standard",
  "clinic-modern": "standard",
  "clinic-multispeciality": "standard",
  "catering-corporate": "standard",
  "spa-wellness": "standard",
  "edu-coaching": "standard",
  "edu-competitive": "standard",
  "travel-agency": "standard",
  "retail-electronics": "standard",
  "realestate-builder": "standard",
  "photo-portrait": "standard",
  "photo-product": "standard",
  "auto-service": "standard",
  "auto-showroom": "standard",
  "interior-modular": "standard",
  "interior-office": "standard",
  // Premium — editorial, luxury, brand-led
  "gym-premium-pt": "premium",
  "restaurant-premium": "premium",
  "clinic-doctor-led": "premium",
  "catering-wedding": "premium",
  "salon-luxe": "premium",
  "hotel-heritage": "premium",
  "retail-boutique": "premium",
  "services-professional": "premium",
  "realestate-premium": "premium",
  "photo-wedding": "premium",
  "interior-luxury": "premium",
  "event-wedding-planner": "premium",
  "event-corporate": "premium",
};

export function templateTier(t: SiteTemplate): DesignTier {
  return t.tier ?? TIER_BY_ID[t.id] ?? "standard";
}

export function hasExplicitTier(t: SiteTemplate): boolean {
  return Boolean(t.tier ?? TIER_BY_ID[t.id]);
}

export const STYLE_TAGS = ["minimal", "modern", "editorial", "luxury", "bold", "playful", "corporate", "warm", "colorful", "neon", "monochrome", "clean", "heritage"] as const;
export type StyleTag = (typeof STYLE_TAGS)[number];

export const STYLE_LABELS: Record<StyleTag, string> = {
  minimal: "Clean & minimal",
  modern: "Modern",
  editorial: "Editorial",
  luxury: "Luxury",
  bold: "Bold & dark",
  playful: "Friendly & playful",
  corporate: "Corporate",
  warm: "Warm & traditional",
  colorful: "Pop & colorful",
  neon: "Neon",
  monochrome: "Monochrome",
  clean: "Simple & clean",
  heritage: "Indian heritage",
};

const STYLE_RULES: [StyleTag, RegExp][] = [
  ["luxury", /luxur|elegan|glamor|premium|gold|champagne|brass|rose gold/i],
  ["editorial", /editorial|serif/i],
  ["bold", /dark|bold|condensed|neon|electric|racing|asphalt/i],
  ["playful", /playful|rounded|cheerful|candy|friendly|chunky/i],
  ["minimal", /clean|minimal|airy|calm|crisp|monochrome/i],
  ["corporate", /corporate|business|institutional|structured|grid|document/i],
  ["warm", /warm|cos[iy]|terracotta|festive|maroon|marigold|turmeric|earthy/i],
  ["colorful", /colorful|colourful|pop color|vibrant|candy|rainbow/i],
  ["neon", /neon|electric|fluorescent|cyber|glow/i],
  ["monochrome", /monochrome|black and white|grayscale|greyscale/i],
  ["clean", /clean|minimal|airy|crisp|simple/i],
  ["heritage", /heritage|traditional|craft|handloom|indian|saffron|marigold/i],
];

/** Style tags derived from the design's own style description (plus explicit tags on new designs). */
export function templateStyles(t: SiteTemplate): StyleTag[] {
  const tags = new Set<StyleTag>(t.styleTags ?? []);
  if (t.visualLook) tags.add(t.visualLook);
  for (const [tag, re] of STYLE_RULES) if (re.test(t.style)) tags.add(tag);
  if (tags.size === 0) tags.add("modern");
  return STYLE_TAGS.filter((s) => tags.has(s));
}

/** Designs that suit a package (by tier) and optionally a business category. */
export function templatesForPackage(templates: readonly SiteTemplate[], packageSlug: string | null | undefined, category?: BusinessCategory | ""): SiteTemplate[] {
  const pkg = getWebsitePackage(packageSlug);
  return templates.filter(
    (t) => (!pkg || pkg.designTiers.includes(templateTier(t))) && (!category || category === "other" || t.category === category),
  );
}

/** Homepage "latest designs": explicit `addedOn` date, newest first, then the catalog order. */
export function latestTemplates(templates: readonly SiteTemplate[], count: number): SiteTemplate[] {
  return [...templates]
    .map((t, i) => ({ t, i }))
    .sort((a, b) => (b.t.addedOn ?? "").localeCompare(a.t.addedOn ?? "") || a.i - b.i)
    .slice(0, count)
    .map((x) => x.t);
}
