import type { BusinessCategory } from "@/lib/domain/page-templates";

/**
 * Website design templates shown to clients by sales agents. Templates are
 * plain data rendered by one shared renderer (src/components/site-templates),
 * so a new design is a new definition, not new application code.
 *
 * All demo content is FICTIONAL sample content and is always labelled as such.
 */

export type TemplateCategory = Exclude<BusinessCategory, "other">;
export type WebsiteTier = "basic" | "standard" | "premium" | "custom";

export type NavVariant = "bar" | "centered" | "minimal";
export type HeroVariant = "split" | "fullbleed" | "centered" | "editorial" | "card" | "arch" | "poster" | "mosaic";
export type SectionVariant = "a" | "b" | "c" | "d";
export type VisualLook = "colorful" | "neon" | "monochrome" | "clean" | "heritage" | "editorial";

export const VISUAL_LOOKS: readonly VisualLook[] = ["colorful", "neon", "monochrome", "clean", "heritage", "editorial"];

export const VISUAL_LOOK_LABELS: Record<VisualLook, string> = {
  colorful: "Pop & colorful",
  neon: "Neon",
  monochrome: "Monochrome",
  clean: "Simple & clean",
  heritage: "Indian heritage",
  editorial: "Editorial luxury",
};

export type SectionKind =
  | "highlights"
  | "about"
  | "services"
  | "pricing"
  | "menu"
  | "team"
  | "schedule"
  | "gallery"
  | "testimonials"
  | "faq"
  | "cta"
  | "contact"
  | "stats"
  | "process"
  | "journal"
  | "quote"
  | "ticker";

export interface SectionConfig {
  kind: SectionKind;
  /** Optional multi-page destination; unassigned sections use the legacy page grouping. */
  page?: string;
  variant?: SectionVariant;
  title: string;
  /** Hindi heading shown under the English one. */
  titleHi?: string;
  subtitle?: string;
  /** Teaser sections (for example a services preview on the home page) show only the first N items. */
  limit?: number;
}

/** Icon names understood by the renderer's artwork and icon components. */
export const ART_ICONS = [
  "dumbbell", "heart-pulse", "flame", "trophy", "bike", "timer",
  "utensils", "chef-hat", "coffee", "pizza", "soup", "cake", "salad", "wine", "ice-cream",
  "stethoscope", "pill", "microscope", "baby", "brain", "eye", "bone", "syringe", "ambulance",
  "scissors", "sparkles", "flower", "droplets", "brush", "gem",
  "book", "graduation", "calculator", "laptop", "pen", "lightbulb", "music",
  "bed", "plane", "mountain", "palm", "luggage", "map", "camera", "sun",
  "shopping-bag", "shirt", "smartphone", "tag", "package", "gift", "store", "truck",
  "wrench", "zap", "home", "spray", "snowflake", "hammer", "paint", "shield", "car",
  "users", "clock", "leaf", "star", "calendar", "phone", "message", "map-pin", "check", "award", "party",
  "building", "key", "ruler", "landmark", "aperture", "film", "image", "gauge", "fuel", "cog",
  "sofa", "lamp", "armchair", "ticket", "mic", "briefcase",
] as const;
export type ArtIcon = (typeof ART_ICONS)[number];

export const FONT_PAIRS = [
  "fraunces", "instrument", "bodoni", "cormorant", "dmserif", "bricolage", "manrope", "grotesk", "athletic", "rounded",
] as const;
export type FontPair = (typeof FONT_PAIRS)[number];

export interface TemplateTheme {
  /** All colours are #RRGGBB. */
  background: string;
  surface: string;
  text: string;
  muted: string;
  primary: string;
  onPrimary: string;
  accent: string;
  border: string;
  font: "sans" | "serif" | "rounded" | "condensed";
  /**
   * Heading + body typeface pairing. Optional: when unset, a pairing is chosen
   * from the design's category, mood and `font` (see design.ts). All pairings
   * are open-licence families self-hosted through next/font.
   */
  fontPair?: FontPair;
  headingCase: "normal" | "upper";
  radius: "sharp" | "soft" | "round";
  pattern: "none" | "dots" | "grid" | "diagonal";
}

export interface DemoContent {
  /** Fictional business name. Always displayed with a "Sample" label. */
  businessName: string;
  tagline: string;
  taglineHi: string;
  intro: string;
  primaryCta: string;
  primaryCtaHi?: string;
  highlights: { icon: ArtIcon; title: string; text: string }[];
  about?: { text: string; points: string[] };
  services?: { icon: ArtIcon; name: string; desc: string; price?: number; priceNote?: string }[];
  plans?: { name: string; price: number; period: string; features: string[]; featured?: boolean }[];
  menu?: { section: string; items: { name: string; desc?: string; price?: number; veg?: boolean }[] }[];
  team?: { name: string; role: string; note?: string }[];
  schedule?: { label: string; value: string }[];
  gallery: { icon: ArtIcon; label: string }[];
  testimonials?: { quote: string; name: string; context: string }[];
  faqs?: { q: string; a: string }[];
  /** Fictional headline figures, always shown as sample figures. */
  stats?: { value: string; label: string }[];
  /** "How it works" / "How we work" steps. */
  process?: { title: string; text: string }[];
  /** Fictional journal / blog teasers. */
  journal?: { tag: string; title: string; excerpt: string; meta: string }[];
  /** A fictional founder's note or pull quote. */
  quote?: { text: string; by: string; role: string };
  /** Short keyword strip shown as a typographic band. */
  ticker?: string[];
  /** Fictional locality only — never a real address. */
  area: string;
  hoursSummary: string;
}

export interface SiteTemplate {
  /** Stable id stored with projects. Never reuse or rename an id. */
  id: string;
  slug: string;
  /** Bump when the design or default pages change meaningfully. */
  version: number;
  category: TemplateCategory;
  name: string;
  style: string;
  description: string;
  idealFor: string;
  features: string[];
  pages: string[];
  theme: TemplateTheme;
  nav: NavVariant;
  hero: HeroVariant;
  heroArt: ArtIcon;
  sections: SectionConfig[];
  demo: DemoContent;
  /**
   * Design tier (simple / standard / premium). Older designs are mapped in
   * site-templates/tiers.ts; new designs set it here.
   */
  tier?: "basic" | "standard" | "premium";
  /** Extra style tags (more are derived from `style`). */
  styleTags?: ("minimal" | "modern" | "editorial" | "luxury" | "bold" | "playful" | "corporate" | "warm" | "colorful" | "neon" | "monochrome" | "clean" | "heritage")[];
  /** YYYY-MM-DD the design was added; used for "latest designs". */
  addedOn?: string;
  /** Whether the public sample is a one-page starter or true page-to-page premium demo. */
  pageMode?: "single" | "multi";
  /** Visual direction filter shown in the template gallery. */
  visualLook?: VisualLook;
}

/** What is stored on a project, so later catalog edits never change old requirements. */
export interface TemplateSnapshot {
  id: string;
  slug: string;
  version: number;
  name: string;
  category: TemplateCategory;
  style: string;
  pages: string[];
  features: string[];
  tier: Exclude<WebsiteTier, "custom">;
}
