/** Order matters: it is the order shown to sales agents. Keep "other" last. */
export const BUSINESS_CATEGORIES = [
  "gym_fitness",
  "restaurant",
  "hospital_clinic",
  "catering",
  "salon_spa",
  "coaching_education",
  "hotel_travel",
  "retail_shop",
  "home_services",
  "real_estate",
  "photography",
  "automobile",
  "interior_design",
  "event_planner",
  "jewellery_shop",
  "sweets_bakery",
  "boutique_tailor",
  "agri_store",
  "banquet_hall",
  "other",
] as const;
export type BusinessCategory = (typeof BUSINESS_CATEGORIES)[number];

export const CATEGORY_LABELS: Record<BusinessCategory, string> = {
  gym_fitness: "Gym / Fitness",
  restaurant: "Restaurant / Café",
  hospital_clinic: "Hospital / Clinic",
  catering: "Catering business",
  salon_spa: "Salon / Spa",
  coaching_education: "Coaching / Education",
  hotel_travel: "Hotel / Travel",
  retail_shop: "Local shop / Retail",
  home_services: "Professional / Home services",
  real_estate: "Real estate / Builder",
  photography: "Photography / Studio",
  automobile: "Automobile / Garage",
  interior_design: "Interior design",
  event_planner: "Events / Wedding planner",
  jewellery_shop: "Jewellery shop",
  sweets_bakery: "Sweet shop / Bakery",
  boutique_tailor: "Boutique / Tailor",
  agri_store: "Seeds & fertiliser (Krishi Kendra)",
  banquet_hall: "Marriage garden / Banquet hall",
  other: "Other business",
};

/** Hindi labels shown under the English ones in the sales intake. */
export const CATEGORY_LABELS_HI: Record<BusinessCategory, string> = {
  gym_fitness: "जिम / फिटनेस",
  restaurant: "रेस्टोरेंट / कैफ़े",
  hospital_clinic: "अस्पताल / क्लिनिक",
  catering: "कैटरिंग",
  salon_spa: "सैलून / स्पा",
  coaching_education: "कोचिंग / शिक्षा",
  hotel_travel: "होटल / यात्रा",
  retail_shop: "दुकान / रिटेल",
  home_services: "घरेलू / पेशेवर सेवाएँ",
  real_estate: "रियल एस्टेट / बिल्डर",
  photography: "फ़ोटोग्राफ़ी / स्टूडियो",
  automobile: "ऑटोमोबाइल / गैराज",
  interior_design: "इंटीरियर डिज़ाइन",
  event_planner: "इवेंट / वेडिंग प्लानर",
  jewellery_shop: "ज्वेलरी शॉप / सर्राफ़",
  sweets_bakery: "मिठाई / बेकरी",
  boutique_tailor: "बुटीक / टेलर",
  agri_store: "कृषि केंद्र / बीज-खाद",
  banquet_hall: "मैरिज गार्डन / बैंक्वेट हॉल",
  other: "अन्य व्यवसाय",
};

/** Suggested starting pages. They are editable suggestions, never limits. */
export const DEFAULT_PAGES: Record<BusinessCategory, string[]> = {
  gym_fitness: ["Home", "About", "Services / Classes", "Trainers", "Membership / Pricing", "Gallery", "Contact"],
  restaurant: ["Home", "About", "Menu", "Gallery", "Testimonials", "Contact"],
  hospital_clinic: ["Home", "About", "Departments / Services", "Doctors", "Facilities", "Appointments", "Contact"],
  catering: ["Home", "About", "Catering Services", "Menu / Packages", "Gallery", "Testimonials", "Contact"],
  salon_spa: ["Home", "About", "Services & Prices", "Our Team", "Gallery", "Book Appointment", "Contact"],
  coaching_education: ["Home", "About", "Courses", "Faculty", "Batches & Timings", "Admissions", "Contact"],
  hotel_travel: ["Home", "About", "Rooms / Packages", "Amenities", "Gallery", "Location", "Contact"],
  retail_shop: ["Home", "About", "Products", "Offers", "Store Location", "Contact"],
  home_services: ["Home", "About", "Services", "Service Areas", "Pricing", "Book a Service", "Contact"],
  real_estate: ["Home", "About", "Properties", "Projects", "Site Visit", "Contact"],
  photography: ["Home", "About", "Portfolio", "Packages", "Testimonials", "Contact"],
  automobile: ["Home", "About", "Services", "Vehicles / Offers", "Book a Service", "Contact"],
  interior_design: ["Home", "About", "Services", "Portfolio", "Process", "Contact"],
  event_planner: ["Home", "About", "Events We Plan", "Packages", "Gallery", "Contact"],
  jewellery_shop: ["Home", "About", "Collections", "Bridal & Occasions", "Custom Orders", "Visit the Store", "Contact"],
  sweets_bakery: ["Home", "About", "Sweets & Snacks", "Cakes", "Festival Boxes", "Bulk Orders", "Contact"],
  boutique_tailor: ["Home", "About", "Stitching Services", "Collections", "How It Works", "Gallery", "Contact"],
  agri_store: ["Home", "About", "Products", "Seasonal Guidance", "Brands", "Store Location", "Contact"],
  banquet_hall: ["Home", "About", "Halls & Lawns", "Packages", "Gallery", "Book a Visit", "Contact"],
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
