import type { SiteTemplate } from "./types";

/**
 * Maps a customer's own business details onto a sample design for the
 * "your website" preview during ordering.
 *
 *   template definition  (catalog, versioned, shared)
 * + business details     (what the customer typed — real)
 * = personalised preview (this function; never saved as the final website)
 *
 * Fictional sample content that must never appear as if it were the
 * customer's — reviews, staff names, opening hours, prices — is removed or
 * replaced with a clear placeholder. The developer builds the real website
 * from the approved requirements; the preview is only a guide.
 */
export interface BusinessDetails {
  businessName: string;
  city?: string;
  /** A short description of the business (optional). */
  about?: string;
  /** Optional one-line slogan. */
  tagline?: string;
}

export interface PersonalisedPreview {
  template: SiteTemplate;
  /** Sections whose sample content will be replaced with the customer's real content. */
  replacedSamples: string[];
}

const clean = (v: string | undefined, max: number) => (v ?? "").replace(/\s+/g, " ").trim().slice(0, max);

export function personaliseTemplate(template: SiteTemplate, details: BusinessDetails): PersonalisedPreview {
  const name = clean(details.businessName, 80);
  const city = clean(details.city, 60);
  const about = clean(details.about, 280);
  const tagline = clean(details.tagline, 90);
  const demo = template.demo;
  const replacedSamples: string[] = [];

  if (demo.testimonials?.length) replacedSamples.push("Reviews (only real, permitted reviews are added)");
  if (demo.team?.length) replacedSamples.push("Team names and photos");
  if (demo.services?.some((s) => s.price !== undefined) || demo.plans?.length || demo.menu?.length) replacedSamples.push("Prices and menu items");
  replacedSamples.push("Photos (your own photos replace the sample artwork)");

  const sections = template.sections.filter((s) => s.kind !== "testimonials" && s.kind !== "team");
  return {
    replacedSamples,
    template: {
      ...template,
      sections,
      demo: {
        ...demo,
        businessName: name || "Your Business Name",
        tagline: tagline || demo.tagline,
        intro: about || demo.intro,
        area: city ? `${city} (your address)` : "Your City",
        hoursSummary: "Your opening hours",
        testimonials: [],
        team: [],
      },
    },
  };
}
