import { BUSINESS_CATEGORIES, CATEGORY_LABELS, type BusinessCategory, type PageEntry } from "@/lib/domain/page-templates";
import { CATERING_TEMPLATES, CLINIC_TEMPLATES, GYM_TEMPLATES, RESTAURANT_TEMPLATES } from "./catalog/core";
import { EDUCATION_TEMPLATES, HOTEL_TEMPLATES, RETAIL_TEMPLATES, SALON_TEMPLATES, SERVICES_TEMPLATES } from "./catalog/extended";
import { AUTOMOBILE_TEMPLATES, EVENT_TEMPLATES, INTERIOR_TEMPLATES, PHOTOGRAPHY_TEMPLATES, REAL_ESTATE_TEMPLATES } from "./catalog/more";
import { PREMIUM_TEMPLATES } from "./catalog/premium";
import { INDIA_PREMIUM_TEMPLATES } from "./catalog/india-premium";
import { LATEST_TEMPLATES } from "./catalog/latest";
import { SPECIALTY_TEMPLATES } from "./catalog/specialty";
import type { SectionConfig, SectionKind, SiteTemplate, TemplateCategory, TemplateSnapshot, VisualLook, WebsiteTier } from "./types";
import { templateTier } from "./tiers";
export { templateTier };

function expandedSections(template: SiteTemplate): SectionConfig[] {
  const sections = [...template.sections];
  const page = sections.some((section) => section.page) ? "Home" : undefined;
  const present = () => new Set(sections.map((section) => section.kind));
  const insertBeforeClosing = (section: SectionConfig) => {
    const closeAt = sections.findIndex((item) => item.kind === "cta" || item.kind === "contact");
    sections.splice(closeAt < 0 ? sections.length : closeAt, 0, section);
  };

  if (!present().has("highlights")) {
    sections.unshift({ kind: "highlights", variant: "b", title: "A few things to know", page });
  }
  if (!present().has("about")) {
    const highlightsAt = sections.findIndex((section) => section.kind === "highlights");
    sections.splice(highlightsAt + 1, 0, { kind: "about", variant: "b", title: "A little about us", page });
  }
  if (!present().has("gallery") && template.demo.gallery.length > 0) {
    insertBeforeClosing({ kind: "gallery", variant: "a", title: "A closer look", subtitle: "A sample selection from this design.", page });
  }
  if (!present().has("cta")) {
    const contactAt = sections.findIndex((section) => section.kind === "contact");
    sections.splice(contactAt < 0 ? sections.length : contactAt, 0, { kind: "cta", title: template.demo.primaryCta, page });
  }

  const available: { kind: SectionKind; title: string; hasContent: boolean }[] = [
    { kind: "services", title: "Explore the services", hasContent: Boolean(template.demo.services?.length) },
    { kind: "menu", title: "A taste of the menu", hasContent: Boolean(template.demo.menu?.length) },
    { kind: "pricing", title: "Packages and pricing", hasContent: Boolean(template.demo.plans?.length) },
    { kind: "schedule", title: "Hours and schedule", hasContent: Boolean(template.demo.schedule?.length) },
    { kind: "team", title: "Meet the team", hasContent: Boolean(template.demo.team?.length) },
    { kind: "faq", title: "Common questions", hasContent: Boolean(template.demo.faqs?.length) },
    { kind: "testimonials", title: "Sample kind words", hasContent: Boolean(template.demo.testimonials?.length) },
  ];
  for (const item of available) {
    if (sections.length >= 6) break;
    if (!item.hasContent || present().has(item.kind)) continue;
    insertBeforeClosing({ kind: item.kind, title: item.title, page });
  }
  return sections;
}

/** The curated catalog. Add new designs to the category files; ids must never change. */
export const SITE_TEMPLATES: readonly SiteTemplate[] = [
  ...GYM_TEMPLATES,
  ...RESTAURANT_TEMPLATES,
  ...CLINIC_TEMPLATES,
  ...CATERING_TEMPLATES,
  ...SALON_TEMPLATES,
  ...EDUCATION_TEMPLATES,
  ...HOTEL_TEMPLATES,
  ...RETAIL_TEMPLATES,
  ...SERVICES_TEMPLATES,
  ...REAL_ESTATE_TEMPLATES,
  ...PHOTOGRAPHY_TEMPLATES,
  ...AUTOMOBILE_TEMPLATES,
  ...INTERIOR_TEMPLATES,
  ...EVENT_TEMPLATES,
  ...PREMIUM_TEMPLATES,
  ...INDIA_PREMIUM_TEMPLATES,
  ...LATEST_TEMPLATES,
  ...SPECIALTY_TEMPLATES,
].map((template) => ({
  ...template,
  // The refreshed visual system and expanded page structure are a new design
  // revision. Existing projects keep their stored template snapshot.
  version: template.version + 1,
  demo: {
    ...template.demo,
    about: template.demo.about ?? {
      text: template.demo.intro,
      points: template.demo.highlights.slice(0, 3).map((item) => `${item.title}: ${item.text}`),
    },
  },
  sections: expandedSections(template),
  pageMode: template.pageMode ?? (templateTier(template) === "premium" ? "multi" : "single"),
}));

export const TEMPLATE_CATEGORIES = BUSINESS_CATEGORIES.filter((c): c is TemplateCategory => c !== "other");

/** Curated visual tiers. Premium designs receive the largest previews; custom is a no-template option. */
export const WEBSITE_TIER_LABELS: Record<WebsiteTier, string> = {
  basic: "Basic",
  standard: "Standard",
  premium: "Premium",
  custom: "Custom",
};
export const WEBSITE_TIER_DETAILS: Record<WebsiteTier, string> = {
  basic: "Up to 5 pages, mobile-first layout, WhatsApp and call buttons, map, enquiry form and service prices.",
  standard: "Up to 12 pages, brand-matched design, English and Hindi, SEO setup, gallery, reviews and FAQ.",
  premium: "Up to 20 pages, bespoke editorial design, advanced booking or ordering flows, SEO and analytics, priority launch support.",
  custom: "A one-off design and feature plan. Scope, milestones and rupee price are agreed in writing before work starts.",
};

/** Fictional menu/service prices shown inside a sample site, never the agency's project quote. */
export function samplePriceRange(template: SiteTemplate): { low: number; high: number; count: number } | null {
  const prices = [
    ...(template.demo.services ?? []).flatMap((item) => item.price === undefined ? [] : [item.price]),
    ...(template.demo.plans ?? []).map((plan) => plan.price),
    ...(template.demo.menu ?? []).flatMap((group) => group.items.flatMap((item) => item.price === undefined ? [] : [item.price])),
  ];
  if (!prices.length) return null;
  return { low: Math.min(...prices), high: Math.max(...prices), count: prices.length };
}

/** Same rule as the database CHECK on projects.template_id. */
export const TEMPLATE_ID_PATTERN = /^[a-z0-9-]{3,80}$/;

export const DESIGN_MODES = ["template", "custom"] as const;
export type DesignMode = (typeof DESIGN_MODES)[number];

const BY_ID = new Map(SITE_TEMPLATES.map((t) => [t.id, t]));
const BY_SLUG = new Map(SITE_TEMPLATES.map((t) => [t.slug, t]));

export function getTemplate(id: string | null | undefined): SiteTemplate | undefined {
  return id ? BY_ID.get(id) : undefined;
}

export function getTemplateBySlug(slug: string | null | undefined): SiteTemplate | undefined {
  return slug ? BY_SLUG.get(slug) : undefined;
}

/** A template may be used for its own category; "Other" businesses may use any design. */
export function isTemplateAllowedFor(template: SiteTemplate, category: BusinessCategory | "" | null | undefined): boolean {
  return !category || category === "other" || template.category === category;
}

export function templatesForCategory(category: BusinessCategory | "" | null | undefined): SiteTemplate[] {
  return SITE_TEMPLATES.filter((t) => category && category !== "other" ? t.category === category : true);
}

/** Case-insensitive search over name, style, audience, features and category label. */
export function searchTemplates(query: string, category?: BusinessCategory | "" | null, look?: VisualLook | ""): SiteTemplate[] {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  return templatesForCategory(category).filter((t) => {
    if (look && !matchesVisualLook(t, look)) return false;
    if (terms.length === 0) return true;
    const haystack = [t.name, t.style, t.description, t.idealFor, CATEGORY_LABELS[t.category], t.visualLook, ...t.features, ...t.pages]
      .join(" ")
      .toLowerCase();
    return terms.every((term) => haystack.includes(term));
  });
}

export function matchesVisualLook(template: SiteTemplate, look: VisualLook): boolean {
  if (template.visualLook) return template.visualLook === look;
  const description = `${template.name} ${template.style} ${template.description}`;
  const rules: Record<VisualLook, RegExp> = {
    colorful: /pop|colorful|colourful|vibrant|playful|candy|bright|rainbow/i,
    neon: /neon|electric|fluorescent|cyber|glow/i,
    monochrome: /monochrome|mono(?:chrome)?|black and white|grayscale|greyscale/i,
    clean: /clean|minimal|airy|calm|crisp|simple/i,
    heritage: /heritage|traditional|craft|ethnic|handloom|indian|saffron|marigold|terracotta/i,
    editorial: /editorial|luxury|serif|premium|fashion|art direction/i,
  };
  return rules[look].test(description);
}

export function templatePageEntries(template: SiteTemplate): PageEntry[] {
  return template.pages.map((name) => ({ name, isDefault: true }));
}

export function buildTemplateSnapshot(template: SiteTemplate): TemplateSnapshot {
  return {
    id: template.id,
    slug: template.slug,
    version: template.version,
    name: template.name,
    category: template.category,
    style: template.style,
    pages: [...template.pages],
    features: [...template.features],
    tier: templateTier(template),
  };
}

export function demoPath(slug: string): string {
  return `/demo/${slug}`;
}

export function templatePageSlug(page: string): string {
  return page.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

export function demoPagePath(slug: string, page: string): string {
  const home = templatePageSlug(page) === "home";
  return home ? demoPath(slug) : `${demoPath(slug)}/${templatePageSlug(page)}`;
}

export type TemplateSelectionResult =
  | { ok: true; designMode: DesignMode | null; template: SiteTemplate | null }
  | { ok: false; error: string };

/**
 * Validate a design choice coming from the browser against the curated
 * catalog. The browser only ever sends an id; snapshots are built on the server.
 */
export function resolveTemplateSelection(input: {
  designMode: string | null | undefined;
  templateId: string | null | undefined;
  category: BusinessCategory | "" | null | undefined;
}): TemplateSelectionResult {
  const mode = input.designMode || null;
  if (mode === null) return { ok: true, designMode: null, template: null };
  if (mode === "custom") return { ok: true, designMode: "custom", template: null };
  if (mode !== "template") return { ok: false, error: "Choose a design template or custom design." };
  if (!input.templateId || !TEMPLATE_ID_PATTERN.test(input.templateId)) return { ok: false, error: "Choose a design template." };
  const template = getTemplate(input.templateId);
  if (!template) return { ok: false, error: "That design template is not available. Choose another one." };
  if (!isTemplateAllowedFor(template, input.category)) {
    return { ok: false, error: `“${template.name}” is for a different business category. Choose a matching design.` };
  }
  return { ok: true, designMode: "template", template };
}
