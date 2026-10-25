import { CLINIC_TEMPLATES } from "./core";
import { EDUCATION_TEMPLATES, HOTEL_TEMPLATES, RETAIL_TEMPLATES, SERVICES_TEMPLATES } from "./extended";
import type { SiteTemplate, TemplateCategory, WebsiteTier } from "../types";

type Specialty = {
  id: string;
  business: string;
  category: TemplateCategory;
  icon: SiteTemplate["heroArt"];
  line: string;
  intro: string;
  focus: [string, string, string];
  services: [string, string, string];
  palette: [string, string, string, string, string, string];
  font: SiteTemplate["theme"]["font"];
};

// Three deliberately different scopes for each vertical: a focused starter,
// a fuller business site, and a richer editorial presentation. All demo copy
// is illustrative and avoids unverified claims, prices and customer reviews.
const specialties: Specialty[] = [
  { id: "school", business: "School", category: "coaching_education", icon: "graduation", line: "A welcoming place to learn.", intro: "A clear introduction to the school, learning approach, admissions process and ways families can get in touch.", focus: ["A clear first look for families", "Learning and school life", "Admissions questions"], services: ["Learning approach", "Admissions information", "School community"], palette: ["#f6f5ed", "#e9ecdf", "#1d2824", "#68736c", "#547a59", "#d4a43c"], font: "sans" },
  { id: "spice", business: "Spice Shop", category: "retail_shop", icon: "leaf", line: "A pantry with a sense of place.", intro: "A product-led shop window for spice blends, pantry staples, sourcing notes and store enquiries.", focus: ["Explore the pantry", "Browse spice collections", "Ask about an item"], services: ["Whole spices", "Blended masalas", "Pantry essentials"], palette: ["#fbf3e5", "#f0e2ca", "#2d211a", "#796758", "#9d442b", "#d5a638"], font: "serif" },
  { id: "footwear", business: "Footwear & Cloth Store", category: "retail_shop", icon: "shopping-bag", line: "Find your next everyday style.", intro: "A responsive collection showcase for footwear, clothing, size guidance, store details and product enquiries.", focus: ["Find a style that fits", "Explore the collection", "Visit the store"], services: ["Everyday footwear", "Clothing and fabrics", "Care and fit guidance"], palette: ["#f3f1ee", "#e7e2dc", "#272320", "#746b62", "#455f75", "#bd8d5c"], font: "sans" },
  { id: "utensils", business: "Kitchen & Home Store", category: "retail_shop", icon: "utensils", line: "Useful things for every home.", intro: "A practical catalog for cookware, utensils, furniture, home items, product enquiries and shop information.", focus: ["Useful things for daily life", "Browse home collections", "Get help choosing"], services: ["Cookware and utensils", "Furniture and home items", "Store enquiries"], palette: ["#f5f4ef", "#e9e7df", "#282b2a", "#707773", "#55766e", "#c78a47"], font: "sans" },
  { id: "supermarket", business: "Neighbourhood Supermarket", category: "retail_shop", icon: "store", line: "Everyday shopping, made simple.", intro: "A store information and product-category website for groceries, household essentials and customer enquiries.", focus: ["The essentials in one place", "Browse store categories", "Plan a store visit"], services: ["Groceries and pantry", "Home essentials", "Store information"], palette: ["#f3f7ee", "#e6efdf", "#1d2a21", "#68776c", "#367752", "#d8a83f"], font: "rounded" },
  { id: "hardware", business: "Hardware Supplier", category: "home_services", icon: "hammer", line: "The right supplies for the job.", intro: "A straightforward catalog for tools, building supplies, product categories and trade enquiries.", focus: ["Supplies for every project", "Explore product ranges", "Ask about availability"], services: ["Hand and power tools", "Building materials", "Trade enquiries"], palette: ["#f4f2ec", "#e8e4da", "#282821", "#767365", "#a45d28", "#3f6671"], font: "condensed" },
  { id: "chemical", business: "Chemical Supply Company", category: "home_services", icon: "microscope", line: "Product information, clearly presented.", intro: "A business-to-business catalog for product categories, documentation requests and qualified enquiries. Product details and safety information must be supplied and approved by the business.", focus: ["Find product information", "Browse supply categories", "Request documentation"], services: ["Industrial supplies", "Cleaning products", "Product enquiries"], palette: ["#f1f5f7", "#e3ebef", "#1b2931", "#63727b", "#28718a", "#b28a43"], font: "sans" },
  { id: "transport", business: "Transport & Taxi Service", category: "hotel_travel", icon: "truck", line: "A clearer way to plan a journey.", intro: "A service overview for taxis, local transport, fleet information, vehicle showrooms, service areas and booking enquiries.", focus: ["Plan a reliable journey", "Explore transport services", "Request availability"], services: ["Local taxi rides", "Group and fleet transport", "Business travel enquiries"], palette: ["#f1f5f7", "#e2e9ed", "#1d2932", "#65717b", "#28638a", "#d49c43"], font: "sans" },
  { id: "electronics", business: "Electronics & Computer Store", category: "retail_shop", icon: "laptop", line: "Technology for work and home.", intro: "A product discovery site for electronics, computers, mobile devices, accessories and in-store enquiries.", focus: ["Explore useful technology", "Browse product categories", "Ask the store team"], services: ["Computers and laptops", "Mobile devices", "Accessories and support"], palette: ["#f4f5f7", "#e7eaf0", "#20232b", "#69707d", "#4a5bb5", "#b18b55"], font: "sans" },
  { id: "medical", business: "Medical Practice", category: "hospital_clinic", icon: "heart-pulse", line: "Helpful information for your visit.", intro: "A calm clinic information site for services, visit preparation, contact details and appointment enquiries. Clinical claims, qualifications and patient feedback must come from the practice and be verified before publishing.", focus: ["Know what to expect", "Review clinic services", "Request an appointment"], services: ["Clinic information", "Visit preparation", "Appointment enquiries"], palette: ["#f1f7f5", "#e2efeb", "#1d2c29", "#63746f", "#34766b", "#c59d61"], font: "sans" },
  { id: "books", business: "Bookshop", category: "retail_shop", icon: "book", line: "A good book is a great place to start.", intro: "A welcoming catalog for books, reading categories, new arrivals, store events and availability enquiries.", focus: ["Find your next read", "Browse by interest", "Ask about availability"], services: ["Fiction and nonfiction", "Learning and reference", "Reading events"], palette: ["#f7f3eb", "#ece5d7", "#2a2420", "#756b60", "#80533f", "#798451"], font: "serif" },
];


// Version 2: each family gets its own Hindi tagline, specific highlight text
// (instead of one generic sentence), sample opening hours and an order/visit
// FAQ. All of it stays fictional sample content.
const EXTRA: Record<string, { lineHi: string; points: [string, string, string]; hours: string }> = {
  school: { lineHi: "सीखने की एक अच्छी जगह", points: ["Classes, timings and the school day explained simply for parents.", "Activities, sports and events shown with photos.", "Admission steps, documents and fees enquiry in one place."], hours: "Office: Mon – Sat, 9 am – 2 pm" },
  spice: { lineHi: "घर जैसे मसाले, हर रसोई के लिए", points: ["Whole and ground spices listed with pack sizes.", "Blends for daily cooking and festivals.", "Order on WhatsApp and pick up from the shop."], hours: "Every day, 9 am – 9 pm" },
  footwear: { lineHi: "हर दिन के लिए नया स्टाइल", points: ["Sizes for men, women and kids shown clearly.", "New arrivals and wedding-season collections.", "Ask for a size on WhatsApp before you visit."], hours: "Every day, 10 am – 9 pm" },
  utensils: { lineHi: "हर घर के काम की चीज़ें", points: ["Steel, copper and non-stick ranges in one list.", "Gift sets for weddings and housewarming.", "Bulk orders for hotels and caterers."], hours: "Mon – Sat, 10 am – 8:30 pm" },
  supermarket: { lineHi: "रोज़ की ख़रीदारी, आसान", points: ["Groceries, dairy and household items by category.", "Weekly offers board for the neighbourhood.", "Home delivery in nearby colonies (sample)."], hours: "Every day, 7 am – 10 pm" },
  hardware: { lineHi: "काम का सही सामान", points: ["Tools, pipes, paint and electrical items by category.", "Bulk rates for contractors and builders.", "Check stock on WhatsApp before you come."], hours: "Mon – Sat, 9 am – 8 pm" },
  chemical: { lineHi: "प्रोडक्ट की साफ़ जानकारी", points: ["Product categories with pack sizes.", "Documentation available on request.", "Trade enquiries answered by the sales desk."], hours: "Mon – Sat, 10 am – 6 pm" },
  transport: { lineHi: "सफ़र की आसान योजना", points: ["Local, outstation and airport trips explained.", "Cars and buses for weddings and groups.", "Book with one WhatsApp message."], hours: "Bookings 24 × 7 (sample)" },
  electronics: { lineHi: "घर और काम के लिए टेक्नोलॉजी", points: ["Mobiles, laptops and accessories by brand.", "Repairs and service desk details.", "EMI and exchange enquiries at the store (sample)."], hours: "Every day, 10:30 am – 9 pm" },
  medical: { lineHi: "आपकी विज़िट के लिए ज़रूरी जानकारी", points: ["Clinic timings and what to bring for the visit.", "Services listed in simple words.", "Appointment requests by phone or WhatsApp."], hours: "Mon – Sat, 10 am – 1 pm and 5 – 8 pm" },
  books: { lineHi: "अच्छी किताब, अच्छी शुरुआत", points: ["School books, competitive exam guides and novels.", "New arrivals shelf updated every week.", "Order a book on WhatsApp and collect it."], hours: "Mon – Sat, 10 am – 8 pm" },
};

const tiers: { tier: Exclude<WebsiteTier, "custom">; prefix: string; suffix: string; hero: SiteTemplate["hero"]; nav: SiteTemplate["nav"]; pages: string[]; features: string[] }[] = [
  { tier: "basic", prefix: "Basic", suffix: "Starter", hero: "card", nav: "bar", pages: ["Home", "Products / Services", "Contact"], features: ["Focused one-page sample", "Mobile-first layout", "Contact and enquiry details"] },
  { tier: "standard", prefix: "Standard", suffix: "Business", hero: "split", nav: "centered", pages: ["Home", "Products / Services", "About", "Gallery", "Contact"], features: ["Multi-page sample", "Product or service catalog", "Gallery and enquiry sections"] },
  { tier: "premium", prefix: "Premium", suffix: "Collection", hero: "editorial", nav: "minimal", pages: ["Home", "Collection", "About", "Information", "Contact"], features: ["Editorial multi-page sample", "Expanded category storytelling", "Prominent enquiry journey"] },
];

function sourceFor(category: TemplateCategory): SiteTemplate {
  if (category === "coaching_education") return EDUCATION_TEMPLATES[0];
  if (category === "hospital_clinic") return CLINIC_TEMPLATES[0];
  if (category === "home_services") return SERVICES_TEMPLATES[0];
  if (category === "hotel_travel") return HOTEL_TEMPLATES[0];
  return RETAIL_TEMPLATES[0];
}

export const SPECIALTY_TEMPLATES: SiteTemplate[] = specialties.flatMap((s, i) => tiers.map((tier, t) => {
  const base = sourceFor(s.category);
  const id = `${s.id}-${tier.tier}`;
  const more = EXTRA[s.id];
  const sectionSets: SiteTemplate["sections"][] = [
    [
      { kind: "highlights", variant: "a", title: s.focus[0] },
      { kind: "services", variant: "b", title: s.focus[1] },
      { kind: "schedule", variant: "a", title: "Opening hours", titleHi: "खुलने का समय" },
      { kind: "contact", variant: "a", title: s.focus[2] },
    ],
    [
      { kind: "about", variant: "b", title: `About this ${s.business.toLowerCase()}` },
      { kind: "services", variant: "a", title: s.focus[1] },
      { kind: "gallery", variant: "c", title: "A closer look" },
      { kind: "faq", variant: "b", title: "Common questions" },
      { kind: "contact", variant: "c", title: s.focus[2] },
    ],
    [
      { kind: "highlights", variant: "c", title: s.focus[0] },
      { kind: "about", variant: "a", title: "A considered way to serve" },
      { kind: "gallery", variant: "b", title: s.focus[1] },
      { kind: "services", variant: "c", title: "Explore the offering" },
      { kind: "cta", variant: "b", title: s.focus[2] },
      { kind: "contact", variant: "b", title: "Start a conversation" },
    ],
  ];
  const sectionSet = sectionSets[t];
  const colorShift = i % 2 === 0 ? 0 : 1;
  const surface = s.palette[1];
  const primary = s.palette[4];
  const accent = s.palette[5];
  const theme: SiteTemplate["theme"] = {
    background: t === 0 ? "#fffdf8" : t === 1 ? s.palette[0] : surface,
    surface: t === 0 ? "#f3efe5" : t === 1 ? surface : s.palette[0],
    text: s.palette[2], muted: s.palette[3], primary: colorShift ? accent : primary,
    onPrimary: "#ffffff", accent: colorShift ? primary : accent, border: surface,
    font: t === 2 ? s.font : (t === 1 && s.font === "serif" ? "sans" : s.font),
    headingCase: t === 0 && s.category === "home_services" ? "upper" : "normal",
    radius: t === 0 ? "soft" : t === 1 ? "round" : "sharp",
    pattern: t === 0 ? "none" : t === 1 ? "grid" : "diagonal",
  };
  const sampleServices = s.services.map((name, n) => ({
    icon: n === 0 ? s.icon : n === 1 ? "star" as const : "sparkles" as const,
    name,
    desc: "Illustrative sample listing. The business confirms the final details before launch.",
  }));
  return {
    ...base,
    id, slug: id, version: 2, name: `${s.business} — ${tier.suffix}`,
    style: `${tier.prefix} ${s.business.toLowerCase()} · ${t === 0 ? "clear and practical" : t === 1 ? "balanced and welcoming" : "editorial and considered"}`,
    description: `${tier.features[0]} for ${s.business.toLowerCase()} businesses. ${s.intro}`,
    idealFor: `${s.business} businesses and ${s.id === "electronics" ? "mobile and computer shops" : s.id === "utensils" ? "furniture and home item stores" : s.id === "supermarket" ? "dairy and grocery stores" : s.id === "transport" ? "taxi operators and vehicle showrooms" : s.business.toLowerCase() + " services"}`,
    features: tier.features,
    pages: tier.pages,
    theme,
    nav: tier.nav,
    hero: tier.hero,
    heroArt: s.icon,
    sections: sectionSet,
    tier: tier.tier,
    pageMode: t === 0 ? "single" : "multi",
    styleTags: t === 0 ? ["clean", "minimal"] : t === 1 ? ["modern", "corporate"] : ["editorial", "luxury"],
    visualLook: t === 0 ? "clean" : t === 1 ? "colorful" : "editorial",
    addedOn: "2026-10-18",
    demo: {
      ...base.demo,
      businessName: `Sample ${s.business}`,
      tagline: s.line,
      taglineHi: more.lineHi,
      intro: s.intro,
      primaryCta: "Ask a question",
      highlights: s.focus.map((title, n) => ({ icon: n === 0 ? s.icon : n === 1 ? "star" as const : "check" as const, title, text: more.points[n] })),
      about: { text: s.intro, points: ["Sample content for preview", "Business-provided information replaces this text", "No online checkout or booking is implied"] },
      services: sampleServices,
      plans: undefined,
      menu: undefined,
      team: undefined,
      schedule: [
        { label: "Timings", value: more.hours },
        { label: "Holidays", value: "Shown on this page (sample)" },
      ],
      testimonials: undefined,
      faqs: [
        { q: "Can I ask on WhatsApp first?", a: "Yes. The website has a WhatsApp button so customers can ask before they visit." },
        { q: "Are these business details real?", a: "No. This is sample content for preview. The business adds and confirms its own details." },
        { q: "Can customers purchase or book here?", a: "This is a design preview. Any real ordering, payment or booking capability must be separately configured." },
      ],
      gallery: s.focus.map((label, n) => ({ icon: n === 0 ? s.icon : n === 1 ? "image" as const : "store" as const, label: `Sample ${label.toLowerCase()}` })),
      area: "Sample business · Your City",
      hoursSummary: "Sample hours · confirm with the business",
    },
  };
}));
