import type { FontPair, SiteTemplate, TemplateCategory, TemplateTheme } from "./types";

/**
 * Pure design helpers shared by the renderer and the catalog enrichment.
 * No environment, session or database access — safe on the public demo route.
 */

/** The overall personality of a design. It changes how headings, cards, rules and artwork are drawn. */
export type DesignMood = "editorial" | "bold" | "soft" | "heritage" | "tech";

/** URL segment of a sample page name. */
export function templatePageSlug(page: string): string {
  return page.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

export function hashString(value: string): number {
  let h = 2166136261;
  for (let i = 0; i < value.length; i++) {
    h ^= value.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function channel(hex: string, i: number) {
  return parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16) / 255;
}

/** WCAG relative luminance of a #RRGGBB colour. */
export function luminance(hex: string): number {
  const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * lin(channel(hex, 0)) + 0.7152 * lin(channel(hex, 1)) + 0.0722 * lin(channel(hex, 2));
}

export function isDarkTheme(theme: Pick<TemplateTheme, "background">): boolean {
  return luminance(theme.background) < 0.18;
}

export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

export function designMood(t: Pick<SiteTemplate, "visualLook" | "theme" | "category">): DesignMood {
  const { visualLook, theme } = t;
  const dark = isDarkTheme(theme);
  if (visualLook === "neon") return "tech";
  if (theme.font === "condensed") return "bold";
  if (dark && theme.font !== "serif") return "tech";
  if (visualLook === "heritage") return "heritage";
  if (visualLook === "editorial" || visualLook === "monochrome") return "editorial";
  if (theme.font === "serif") return theme.radius === "sharp" ? "editorial" : "heritage";
  if (theme.radius === "sharp") return "bold";
  return "soft";
}

export interface FontPairSpec {
  label: string;
  /** CSS font-family stacks. The --tf-* variables come from next/font in the root layout. */
  display: string;
  body: string;
  mono: string;
  displayWeight: number;
  /** em letter-spacing for large headings. */
  track: string;
  /** Large headings get a slight negative tracking only when the face is built for it. */
  italicAccent: boolean;
}

const DEVA = "var(--font-deva), ";
const sansStack = (v: string) => `var(${v}), ${DEVA}ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif`;
const serifStack = (v: string, fallback = "Georgia, 'Times New Roman'") => `var(${v}), ${DEVA}${fallback}, serif`;

export const FONT_PAIR_SPECS: Record<FontPair, FontPairSpec> = {
  fraunces: { label: "Fraunces + Manrope", display: serifStack("--tf-fraunces"), body: sansStack("--tf-manrope"), mono: sansStack("--tf-manrope"), displayWeight: 500, track: "-0.015em", italicAccent: true },
  instrument: { label: "Instrument Serif + DM Sans", display: serifStack("--tf-instrument"), body: sansStack("--tf-dmsans"), mono: sansStack("--tf-dmsans"), displayWeight: 400, track: "-0.01em", italicAccent: true },
  bodoni: { label: "Bodoni Moda + Manrope", display: serifStack("--tf-bodoni", "'Didot', 'Bodoni MT', Georgia"), body: sansStack("--tf-manrope"), mono: sansStack("--tf-manrope"), displayWeight: 500, track: "-0.01em", italicAccent: true },
  cormorant: { label: "Cormorant Garamond + DM Sans", display: serifStack("--tf-cormorant", "'Palatino Linotype', Palatino, Georgia"), body: sansStack("--tf-dmsans"), mono: sansStack("--tf-dmsans"), displayWeight: 500, track: "-0.005em", italicAccent: true },
  dmserif: { label: "DM Serif Display + DM Sans", display: serifStack("--tf-dmserif"), body: sansStack("--tf-dmsans"), mono: sansStack("--tf-dmsans"), displayWeight: 400, track: "-0.01em", italicAccent: true },
  bricolage: { label: "Bricolage Grotesque + Manrope", display: sansStack("--tf-bricolage"), body: sansStack("--tf-manrope"), mono: sansStack("--tf-manrope"), displayWeight: 700, track: "-0.025em", italicAccent: false },
  manrope: { label: "Manrope", display: sansStack("--tf-manrope"), body: sansStack("--tf-manrope"), mono: sansStack("--tf-manrope"), displayWeight: 700, track: "-0.025em", italicAccent: false },
  grotesk: { label: "Space Grotesk + DM Mono", display: sansStack("--tf-space"), body: sansStack("--tf-dmsans"), mono: `var(--tf-mono), ui-monospace, SFMono-Regular, Menlo, monospace`, displayWeight: 600, track: "-0.03em", italicAccent: false },
  athletic: { label: "Barlow Condensed + Manrope", display: `var(--tf-barlow), ${DEVA}'Arial Narrow', Impact, sans-serif`, body: sansStack("--tf-manrope"), mono: sansStack("--tf-manrope"), displayWeight: 700, track: "0em", italicAccent: false },
  rounded: { label: "Nunito", display: sansStack("--tf-nunito"), body: sansStack("--tf-nunito"), mono: sansStack("--tf-nunito"), displayWeight: 800, track: "-0.015em", italicAccent: false },
};

/** Preferred pairings by mood; the category narrows the choice further. */
const MOOD_PAIRS: Record<DesignMood, FontPair[]> = {
  editorial: ["instrument", "fraunces", "bodoni", "cormorant"],
  heritage: ["fraunces", "cormorant", "dmserif", "bodoni"],
  soft: ["bricolage", "manrope", "rounded", "dmserif"],
  bold: ["athletic", "bricolage", "grotesk"],
  tech: ["grotesk", "athletic", "bricolage"],
};

const CATEGORY_PAIR_BIAS: Partial<Record<TemplateCategory, FontPair[]>> = {
  gym_fitness: ["athletic", "grotesk", "bricolage"],
  restaurant: ["dmserif", "fraunces", "bricolage"],
  hospital_clinic: ["manrope", "fraunces", "bricolage"],
  catering: ["fraunces", "dmserif", "cormorant"],
  salon_spa: ["cormorant", "bodoni", "instrument"],
  coaching_education: ["bricolage", "manrope", "rounded"],
  hotel_travel: ["fraunces", "instrument", "cormorant"],
  retail_shop: ["bricolage", "dmserif", "manrope"],
  home_services: ["bricolage", "athletic", "manrope"],
  real_estate: ["instrument", "bodoni", "manrope"],
  photography: ["instrument", "grotesk", "bodoni"],
  automobile: ["athletic", "grotesk", "bricolage"],
  interior_design: ["instrument", "cormorant", "fraunces"],
  event_planner: ["bodoni", "cormorant", "instrument"],
  jewellery_shop: ["cormorant", "bodoni", "fraunces"],
  sweets_bakery: ["dmserif", "rounded", "fraunces"],
  boutique_tailor: ["bodoni", "cormorant", "instrument"],
  agri_store: ["fraunces", "manrope", "bricolage"],
  banquet_hall: ["cormorant", "fraunces", "bodoni"],
};

export function fontPairFor(t: Pick<SiteTemplate, "id" | "category" | "theme" | "visualLook">): FontPair {
  if (t.theme.fontPair) return t.theme.fontPair;
  const mood = designMood(t);
  const moodPool = MOOD_PAIRS[mood];
  const bias = (CATEGORY_PAIR_BIAS[t.category] ?? []).filter((p) => moodPool.includes(p));
  // Serif designs stay serif, condensed stay condensed, rounded stay rounded.
  const pool = bias.length ? bias : moodPool;
  const h = hashString(t.id);
  let pick = pool[h % pool.length];
  if (t.theme.font === "rounded" && mood === "soft") pick = (["rounded", "bricolage"] as const)[h % 2];
  return pick;
}

/** Whether a face is a serif (used to italicise one accent word in large headings). */
export function pairIsSerif(pair: FontPair): boolean {
  return ["fraunces", "instrument", "bodoni", "cormorant", "dmserif"].includes(pair);
}

/** Linear blend of two #RRGGBB colours; `amount` is the share of `b` (0–1). */
export function mixHex(a: string, b: string, amount: number): string {
  const part = (i: number) => {
    const v = Math.round((channel(a, i) * (1 - amount) + channel(b, i) * amount) * 255);
    return v.toString(16).padStart(2, "0");
  };
  return `#${part(0)}${part(1)}${part(2)}`;
}

/** The more readable of near-black and white on a given background. */
export function readableOn(bg: string): string {
  return contrastRatio(bg, "#15130f") >= contrastRatio(bg, "#ffffff") ? "#15130f" : "#ffffff";
}
