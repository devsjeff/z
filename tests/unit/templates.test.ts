import { describe, expect, it } from "vitest";
import {
  buildTemplateSnapshot,
  getTemplate,
  getTemplateBySlug,
  pagesWithin,
  resolveTemplateSelection,
  searchTemplates,
  SITE_TEMPLATES,
  TEMPLATE_CATEGORIES,
  TEMPLATE_ID_PATTERN,
  templatesForCategory,
  templateTier,
} from "@/lib/site-templates/catalog";
import { applyTemplateChoice } from "@/lib/site-templates/apply";
import { ART_ICONS, type SiteTemplate } from "@/lib/site-templates/types";
import { BUSINESS_CATEGORIES, defaultPagesFor, DEFAULT_PAGES } from "@/lib/domain/page-templates";
import { fieldErrors, intakeDraftSchema, pagesSchema, toRpcPayload } from "@/lib/validation/intake";
import { mapsDirectionsLink, parsePhone, telLink, whatsappLink } from "@/lib/domain/contact";
import { EMPTY_INTAKE } from "@/lib/validation/intake-form";

const HEX = /^#[0-9a-f]{6}$/i;

describe("template catalog", () => {
  it("has at least 3 templates for every supported category", () => {
    expect(TEMPLATE_CATEGORIES).toHaveLength(BUSINESS_CATEGORIES.length - 1);
    for (const category of TEMPLATE_CATEGORIES) {
      expect(templatesForCategory(category).length, category).toBeGreaterThanOrEqual(3);
    }
    expect(SITE_TEMPLATES.length).toBeGreaterThanOrEqual(27);
  });

  it("includes 33 new specialty storefront and service designs across all three tiers", () => {
    const families = ["school", "spice", "footwear", "utensils", "supermarket", "hardware", "chemical", "transport", "electronics", "medical", "books"];
    const specialties = SITE_TEMPLATES.filter((t) => families.some((family) => t.id.startsWith(`${family}-`)));
    expect(specialties).toHaveLength(33);
    for (const tier of ["basic", "standard", "premium"] as const) {
      expect(specialties.filter((t) => t.tier === tier)).toHaveLength(11);
    }
    for (const keyword of ["school", "spice", "footwear", "utensil", "supermarket", "hardware", "chemical", "transport", "electronics", "medical", "taxi", "book"]) {
      expect(searchTemplates(keyword).length, keyword).toBeGreaterThan(0);
    }
  });

  it("is a multi-page site with long pages for every design", () => {
    const target = { basic: 5, standard: 8, premium: 10 };
    for (const t of SITE_TEMPLATES) {
      expect(t.pageMode, t.id).toBe("multi");
      expect(t.pages.length, t.id).toBeGreaterThanOrEqual(target[templateTier(t)]);
      expect(new Set(t.pages).size, t.id).toBe(t.pages.length);
      for (const page of t.pages) {
        const kinds = t.sections.filter((s) => s.page === page).map((s) => s.kind);
        expect(kinds.length, `${t.id} / ${page}`).toBeGreaterThanOrEqual(3);
        // Section ids are their kind, so a page never repeats one.
        expect(new Set(kinds).size, `${t.id} / ${page}`).toBe(kinds.length);
      }
    }
  });

  it("cuts an order's page list to what the package includes, keeping Home and Contact", () => {
    const pages = ["Home", "Menu", "Gallery", "About", "FAQ", "Journal", "Contact"];
    expect(pagesWithin(pages, 5)).toEqual(["Home", "Menu", "Gallery", "About", "Contact"]);
    expect(pagesWithin(pages, 10)).toEqual(pages);
  });

  it("uses unique, valid ids and slugs and valid categories", () => {
    const ids = SITE_TEMPLATES.map((t) => t.id);
    const slugs = SITE_TEMPLATES.map((t) => t.slug);
    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const t of SITE_TEMPLATES) {
      expect(TEMPLATE_ID_PATTERN.test(t.id), t.id).toBe(true);
      expect(/^[a-z0-9-]+$/.test(t.slug), t.slug).toBe(true);
      expect(TEMPLATE_CATEGORIES).toContain(t.category);
      expect(Number.isInteger(t.version) && t.version >= 1, t.id).toBe(true);
      expect(getTemplate(t.id)).toBe(t);
      expect(getTemplateBySlug(t.slug)).toBe(t);
    }
  });

  it("defines valid default pages, features, theme tokens and icons", () => {
    for (const t of SITE_TEMPLATES) {
      expect(pagesSchema.safeParse({ pageMode: "default", pages: t.pages.map((name) => ({ name, isDefault: true })) }).success, t.id).toBe(true);
      expect(t.features.length, t.id).toBeGreaterThanOrEqual(3);
      expect(t.pages[0], t.id).toBe("Home");
      for (const [key, value] of Object.entries(t.theme)) {
        if (["background", "surface", "text", "muted", "primary", "onPrimary", "accent", "border"].includes(key)) {
          expect(HEX.test(value as string), `${t.id}.${key}`).toBe(true);
        }
      }
      const icons = [t.heroArt, ...t.demo.highlights.map((h) => h.icon), ...(t.demo.services ?? []).map((s) => s.icon), ...t.demo.gallery.map((g) => g.icon)];
      for (const icon of icons) expect(ART_ICONS as readonly string[], `${t.id}: ${icon}`).toContain(icon);
    }
  });

  it("has the demo data every configured section needs", () => {
    const needs: Record<string, (t: SiteTemplate) => boolean> = {
      pricing: (t) => (t.demo.plans?.length ?? 0) > 0,
      menu: (t) => (t.demo.menu?.length ?? 0) > 0,
      team: (t) => (t.demo.team?.length ?? 0) > 0,
      schedule: (t) => (t.demo.schedule?.length ?? 0) > 0,
      services: (t) => (t.demo.services?.length ?? 0) > 0,
      testimonials: (t) => (t.demo.testimonials?.length ?? 0) > 0,
      faq: (t) => (t.demo.faqs?.length ?? 0) > 0,
      about: (t) => Boolean(t.demo.about),
      gallery: (t) => t.demo.gallery.length >= 2,
      highlights: (t) => t.demo.highlights.length >= 2,
    };
    for (const t of SITE_TEMPLATES) {
      expect(t.sections.some((s) => s.kind === "contact"), `${t.id} contact`).toBe(true);
      for (const s of t.sections) {
        if (needs[s.kind]) expect(needs[s.kind](t), `${t.id}: ${s.kind}`).toBe(true);
      }
    }
  });

  it("gives each design in a category a genuinely different layout", () => {
    for (const category of TEMPLATE_CATEGORIES) {
      const list = templatesForCategory(category);
      const heroes = list.map((t) => t.hero);
      expect(new Set(heroes).size, `${category} hero layouts`).toBeGreaterThan(1);
      const structures = list.map((t) => t.sections.map((s) => `${s.kind}:${s.variant ?? ""}`).join(","));
      expect(new Set(structures).size, `${category} section structures`).toBeGreaterThan(1);
      const palettes = list.map((t) => t.theme.primary + t.theme.background);
      expect(new Set(palettes).size, `${category} palettes`).toBe(list.length);
    }
  });

  it("keeps demo content clearly fictional and free of real contact details or medical claims", () => {
    for (const t of SITE_TEMPLATES) {
      const text = JSON.stringify(t.demo);
      expect(text, t.id).not.toMatch(/[\w.+-]+@[\w-]+\.[a-z]{2,}/i); // no emails
      expect(text, t.id).not.toMatch(/(\+91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}/); // no phone numbers
      expect(text, t.id).not.toMatch(/https?:\/\//); // no external links or hotlinked images
      expect(t.demo.area, t.id).toMatch(/sample|your city/i);
      for (const r of t.demo.testimonials ?? []) expect(r.context, t.id).toMatch(/sample/i);
      if (t.category === "hospital_clinic") {
        expect(t.demo.testimonials ?? [], t.id).toEqual([]);
        expect(text, t.id).not.toMatch(/\b(MBBS|MD|MS|DNB|FRCS|BDS|DM|MCh|guaranteed|cure)\b/);
      }
    }
  });
});

describe("filtering and search", () => {
  it("filters by category and shows everything for 'other'", () => {
    expect(templatesForCategory("gym_fitness").every((t) => t.category === "gym_fitness")).toBe(true);
    expect(templatesForCategory("other")).toHaveLength(SITE_TEMPLATES.length);
    expect(templatesForCategory("")).toHaveLength(SITE_TEMPLATES.length);
  });

  it("searches names, styles, features and categories", () => {
    expect(searchTemplates("dark", "gym_fitness").map((t) => t.id)).toContain("gym-dark-studio");
    expect(searchTemplates("menu", "restaurant").length).toBeGreaterThanOrEqual(3);
    expect(searchTemplates("whatsapp").length).toBeGreaterThan(5);
    expect(searchTemplates("salon").every((t) => t.category === "salon_spa")).toBe(true);
    expect(searchTemplates("zzzz-nothing")).toEqual([]);
  });

  it("offers default pages for every category, including the new ones", () => {
    for (const c of BUSINESS_CATEGORIES) expect(defaultPagesFor(c).length).toBe(DEFAULT_PAGES[c].length);
  });
});

describe("template selection", () => {
  it("accepts valid selections and custom design", () => {
    expect(resolveTemplateSelection({ designMode: "template", templateId: "cafe-casual", category: "restaurant" })).toMatchObject({ ok: true });
    expect(resolveTemplateSelection({ designMode: "custom", templateId: "", category: "restaurant" })).toEqual({ ok: true, designMode: "custom", template: null });
    expect(resolveTemplateSelection({ designMode: "", templateId: "", category: "restaurant" })).toEqual({ ok: true, designMode: null, template: null });
    // "Other" businesses may use any design.
    expect(resolveTemplateSelection({ designMode: "template", templateId: "clinic-modern", category: "other" }).ok).toBe(true);
  });

  it("rejects unknown, malformed and mismatched ids", () => {
    const bad = [
      { designMode: "template", templateId: "does-not-exist", category: "restaurant" },
      { designMode: "template", templateId: "../../etc", category: "restaurant" },
      { designMode: "template", templateId: "", category: "restaurant" },
      { designMode: "template", templateId: "gym-dark-studio", category: "restaurant" },
      { designMode: "premium", templateId: "cafe-casual", category: "restaurant" },
    ] as const;
    for (const input of bad) expect(resolveTemplateSelection(input).ok, JSON.stringify(input)).toBe(false);
  });

  it("builds a compact snapshot that survives catalog edits", () => {
    const t = getTemplate("retail-kirana")!;
    const snap = buildTemplateSnapshot(t);
    expect(snap).toMatchObject({ id: t.id, version: t.version, name: t.name, category: "retail_shop" });
    expect(snap.pages).not.toBe(t.pages); // a copy, not a live reference
    expect(JSON.stringify(snap).length).toBeLessThan(4000);
  });

  it("applies a gallery choice to the intake form", () => {
    const applied = applyTemplateChoice({ ...EMPTY_INTAKE }, "salon-luxe");
    expect(applied).toMatchObject({ category: "salon_spa", designMode: "template", templateId: "salon-luxe", pageMode: "default" });
    expect(applied.pages.map((p) => p.name)).toEqual(getTemplate("salon-luxe")!.pages);
    expect(applyTemplateChoice({ ...EMPTY_INTAKE }, "nope")).toEqual(EMPTY_INTAKE);
    // Customised pages are kept when switching template.
    const custom = { ...EMPTY_INTAKE, category: "salon_spa" as const, pageMode: "custom" as const, pages: [{ name: "Home", isDefault: false }] };
    expect(applyTemplateChoice(custom, "salon-unisex").pages).toEqual(custom.pages);
    // "Other" keeps its category.
    expect(applyTemplateChoice({ ...EMPTY_INTAKE, category: "other" }, "cafe-casual").category).toBe("other");
  });
});

describe("intake payload with a design", () => {
  const base = { businessName: "Spice Route", category: "restaurant", phone: "98765 43210" };

  it("builds the snapshot on the server from the catalog, never from the browser", () => {
    const draft = intakeDraftSchema.parse({ ...base, designMode: "template", templateId: "cafe-casual", templateSnapshot: { name: "forged" } });
    const payload = toRpcPayload(draft);
    expect(payload.project).toMatchObject({ design_mode: "template", template_id: "cafe-casual", template_version: getTemplate("cafe-casual")!.version });
    expect((payload.project as { template_snapshot: { name: string } }).template_snapshot.name).toBe(getTemplate("cafe-casual")!.name);
    expect(JSON.stringify(payload)).not.toContain("forged");
    expect(payload.client.phone).toBe("+91 98765 43210");
  });

  it("asks the database to keep the stored snapshot when the template is unchanged", () => {
    const draft = intakeDraftSchema.parse({ ...base, designMode: "template", templateId: "cafe-casual", keepTemplateSnapshot: true });
    expect(toRpcPayload(draft).project).toMatchObject({ design_mode: "template", template_id: "cafe-casual", template_keep: true });
    expect("template_snapshot" in toRpcPayload(draft).project).toBe(false);
    // A stored template that was later removed from the catalog can still be kept.
    expect(intakeDraftSchema.safeParse({ ...base, designMode: "template", templateId: "retired-design", keepTemplateSnapshot: true }).success).toBe(true);
  });

  it("rejects invalid template ids with a readable message", () => {
    const r = intakeDraftSchema.safeParse({ ...base, designMode: "template", templateId: "gym-dark-studio" });
    expect(r.success).toBe(false);
    expect(fieldErrors(r.error!).templateId).toMatch(/different business category/);
    const r2 = intakeDraftSchema.safeParse({ ...base, designMode: "template", templateId: "nope-nope" });
    expect(fieldErrors(r2.error!).templateId).toMatch(/not available/);
  });

  it("sends custom design and 'not chosen' correctly", () => {
    expect(toRpcPayload(intakeDraftSchema.parse({ ...base, designMode: "custom" })).project.design_mode).toBe("custom");
    expect(toRpcPayload(intakeDraftSchema.parse(base)).project.design_mode).toBeNull();
  });

  it("validates PIN code and state", () => {
    expect(intakeDraftSchema.safeParse({ ...base, pincode: "41100" }).success).toBe(false);
    expect(intakeDraftSchema.safeParse({ ...base, pincode: "411001", state: "Maharashtra" }).success).toBe(true);
    expect(intakeDraftSchema.safeParse({ ...base, state: "Atlantis" }).success).toBe(false);
  });
});

describe("Indian phone numbers and contact links", () => {
  it.each([
    ["98765 43210", "in_mobile", "+919876543210"],
    ["+91 98765-43210", "in_mobile", "+919876543210"],
    ["09876543210", "in_mobile", "+919876543210"],
    ["919876543210", "in_mobile", "+919876543210"],
    ["020 2612 3456", "in_landline", "+912026123456"],
    ["+44 20 7946 0958", "international", "+442079460958"],
  ])("parses %s", (input, kind, e164) => {
    expect(parsePhone(input)).toMatchObject({ kind, e164 });
  });

  it.each(["12345", "5876543210", "abc", "+91 12345", "98765 4321", ""])("rejects %s", (input) => {
    expect(parsePhone(input)).toBeNull();
  });

  it("creates WhatsApp links for mobiles only, and call links for any valid number", () => {
    expect(whatsappLink("98765 43210", "Hi there")).toBe("https://wa.me/919876543210?text=Hi%20there");
    expect(whatsappLink("020 2612 3456")).toBeNull();
    expect(telLink("020 2612 3456")).toBe("tel:+912026123456");
    expect(telLink("nonsense")).toBeNull();
  });

  it("creates Google Maps directions only from a real address", () => {
    expect(mapsDirectionsLink({ address: "", city: "Pune" })).toBeNull();
    const link = mapsDirectionsLink({ address: "12 MG Road", city: "Pune", state: "Maharashtra", pincode: "411001" });
    expect(link).toBe("https://www.google.com/maps/dir/?api=1&destination=12%20MG%20Road%2C%20Pune%2C%20Maharashtra%2C%20411001");
  });
});
