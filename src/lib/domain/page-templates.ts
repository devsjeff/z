export const BUSINESS_CATEGORIES = ["gym_fitness", "hospital_clinic", "restaurant", "catering", "other"] as const;
export type BusinessCategory = (typeof BUSINESS_CATEGORIES)[number];

export const CATEGORY_LABELS: Record<BusinessCategory, string> = {
  gym_fitness: "Gym / Fitness",
  hospital_clinic: "Hospital / Clinic",
  restaurant: "Restaurant",
  catering: "Catering business",
  other: "Other business",
};

/** Suggested starting pages. They are editable suggestions, never limits. */
export const DEFAULT_PAGES: Record<BusinessCategory, string[]> = {
  gym_fitness: ["Home", "About", "Services / Classes", "Trainers", "Membership / Pricing", "Gallery", "Contact"],
  hospital_clinic: ["Home", "About", "Departments / Services", "Doctors", "Facilities", "Appointments", "Contact"],
  restaurant: ["Home", "About", "Menu", "Gallery", "Testimonials", "Contact"],
  catering: ["Home", "About", "Catering Services", "Menu / Packages", "Gallery", "Testimonials", "Contact"],
  other: ["Home", "About", "Services", "Gallery", "Contact"],
};

export const MAX_PAGES = 40;
export const MAX_PAGE_NAME = 80;

export interface PageEntry {
  name: string;
  isDefault: boolean;
}

export function defaultPagesFor(category: BusinessCategory): PageEntry[] {
  return DEFAULT_PAGES[category].map((name) => ({ name, isDefault: true }));
}

/** Mirrors `private.slugify` in the database. */
export function slugify(name: string): string {
  const slug = name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return slug || "page";
}

/** Assign unique slugs in order, appending -2, -3 … to duplicates. */
export function withUniqueSlugs<T extends { name: string }>(pages: T[]): (T & { slug: string })[] {
  const seen = new Map<string, number>();
  return pages.map((page) => {
    const base = slugify(page.name);
    const count = (seen.get(base) ?? 0) + 1;
    seen.set(base, count);
    return { ...page, slug: count === 1 ? base : `${base}-${count}` };
  });
}

export function isCategory(value: unknown): value is BusinessCategory {
  return typeof value === "string" && (BUSINESS_CATEGORIES as readonly string[]).includes(value);
}
