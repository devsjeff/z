import type { BusinessCategory } from "@/lib/domain/page-templates";
import { CATERING_TEMPLATES, CLINIC_TEMPLATES, GYM_TEMPLATES, RESTAURANT_TEMPLATES } from "./core";
import { EDUCATION_TEMPLATES, HOTEL_TEMPLATES, RETAIL_TEMPLATES, SALON_TEMPLATES, SERVICES_TEMPLATES } from "./extended";
import { AUTOMOBILE_TEMPLATES, EVENT_TEMPLATES, INTERIOR_TEMPLATES, PHOTOGRAPHY_TEMPLATES, REAL_ESTATE_TEMPLATES } from "./more";
import type { SiteTemplate } from "../types";

type LatestSpec = {
  category: Exclude<BusinessCategory, "other">;
  id: string;
  name: string;
  style: string;
  description: string;
  idealFor: string;
  business: string;
  tagline: string;
  intro: string;
  locality: string;
  accent: string;
  secondAccent: string;
  look: NonNullable<SiteTemplate["visualLook"]>;
  heroArt: SiteTemplate["heroArt"];
  sections: [string, string, string, string];
  services: [string, string, string];
  prices: [number, number, number];
  menu?: { section: string; items: { name: string; desc: string; price: number; veg?: boolean }[] }[];
};

const specs: LatestSpec[] = [
  { category: "gym_fitness", id: "latest-form-club", name: "FORM — Performance Club", style: "Athletic editorial · cobalt, chalk and citrus · oversized type", description: "A bold, editorial fitness site with coaching, class schedules and memberships presented in one clear journey.", idealFor: "Boutique gyms, personal trainers and performance studios", business: "FORM Performance Club", tagline: "Make strength your own.", intro: "Thoughtful coaching, energising classes and room to build a practice that lasts.", locality: "Sample Bandra West, Mumbai", accent: "#3155d9", secondAccent: "#c8ef4a", look: "editorial", heroArt: "dumbbell", sections: ["Train with purpose", "Find your session", "Built around people", "Book a first class"], services: ["Strength club", "Personal coaching", "Mobility sessions"], prices: [1200, 2400, 3900] },
  { category: "restaurant", id: "latest-foodly-table", name: "Foodly — The Neighbourhood Table", style: "Modern restaurant editorial · fresh green, warm cream and large food photography", description: "A full-bleed restaurant experience with image-led dish cards, a scannable menu, clear prices and a standout table reservation action.", idealFor: "Restaurants, cafés, bistros and contemporary Indian kitchens", business: "Foodly Neighbourhood Table", tagline: "Good food. Gather often.", intro: "A seasonal kitchen serving generous plates, bright flavours and the kind of meals that bring everyone to the table.", locality: "Sample Indiranagar, Bengaluru", accent: "#147a4a", secondAccent: "#efaa37", look: "colorful", heroArt: "utensils", sections: ["A table worth sharing", "From our kitchen", "A little about Foodly", "Reserve your table"], services: ["The chef's lunch", "Seasonal set menu", "Private dining"], prices: [450, 780, 1450], menu: [{ section: "Fresh from the kitchen", items: [{ name: "Garden herb bowl", desc: "Market vegetables, grains and green dressing", price: 390, veg: true }, { name: "Charred paneer plate", desc: "Smoky paneer, tomato relish and warm roti", price: 520, veg: true }, { name: "Sunday roast special", desc: "Slow-roasted seasonal cut with crisp potatoes", price: 780 }] }, { section: "Something sweet", items: [{ name: "Saffron milk cake", desc: "Pistachio, cardamom and cream", price: 260, veg: true }, { name: "Dark chocolate tart", desc: "Cocoa pastry and sea salt", price: 290, veg: true }] }] },
  { category: "hospital_clinic", id: "latest-arc-health", name: "Arc Health — Specialist Care", style: "Calm clinical editorial · jade, porcelain and precise typography", description: "A warm, accessible clinic experience with specialty cards, clinician profiles and simple appointment requests.", idealFor: "Clinics, dental practices, diagnostic centres and specialists", business: "Arc Health Clinic", tagline: "Clear care, from the first visit.", intro: "Meet the care team, understand your options and know what to expect before your appointment.", locality: "Sample Medical Quarter, Pune", accent: "#277768", secondAccent: "#d7a76d", look: "clean", heroArt: "stethoscope", sections: ["Care that starts with listening", "Our specialties", "Meet your care team", "Request an appointment"], services: ["First consultation", "Specialist follow-up", "Preventive health review"], prices: [800, 650, 1100] },
  { category: "catering", id: "latest-saffron-catering", name: "Saffron & Stone — Gatherings", style: "Food-led celebration editorial · saffron, leaf and linen", description: "A visual catering portfolio with menus, service tiers and event enquiry details arranged for quick planning.", idealFor: "Wedding caterers, private chefs and event kitchens", business: "Saffron & Stone Catering", tagline: "A beautiful table, wherever you gather.", intro: "Seasonal menus and thoughtful service for celebrations large and small.", locality: "Sample C-Scheme, Jaipur", accent: "#b95127", secondAccent: "#1d7650", look: "heritage", heroArt: "chef-hat", sections: ["Bring everyone to the table", "Menus for your moment", "How we host", "Plan your event"], services: ["Intimate dinner menu", "Wedding celebration spread", "Live food counter"], prices: [950, 1850, 2750], menu: [{ section: "A sample celebration menu", items: [{ name: "Welcome chaat bar", desc: "Seasonal bites and house chutneys", price: 450, veg: true }, { name: "Rajasthani festive table", desc: "Dal, seasonal vegetables, breads and sweets", price: 1250, veg: true }, { name: "Live grill selection", desc: "A made-to-order grill station", price: 1550 }] }] },
  { category: "salon_spa", id: "latest-serein-studio", name: "Serein — Beauty & Ritual", style: "Quiet luxury · almond, olive and brushed brass · spacious editorial layout", description: "A refined salon and wellness website with treatment menus, team introductions and easy appointment enquiries.", idealFor: "Salons, spas, skin studios and wellness practitioners", business: "Serein Beauty Studio", tagline: "A little time, entirely yours.", intro: "Considered treatments, thoughtful products and a calm space to reset.", locality: "Sample Jubilee Hills, Hyderabad", accent: "#677652", secondAccent: "#bc8b5b", look: "editorial", heroArt: "sparkles", sections: ["Your moment to reset", "The treatment menu", "Meet your artist", "Reserve a visit"], services: ["Signature facial", "Cut and finish", "Restorative body ritual"], prices: [1600, 950, 2400] },
  { category: "coaching_education", id: "latest-northstar-learning", name: "Northstar — Learning Lab", style: "Contemporary education · electric blue, paper white and confident grids", description: "A multi-course learning site with clear pathways, mentor profiles, schedules and parent enquiries.", idealFor: "Coaching centres, skill academies and independent educators", business: "Northstar Learning Lab", tagline: "Curiosity, with direction.", intro: "Small cohorts, excellent teachers and a clear plan for every next step.", locality: "Sample Vaishali Nagar, Jaipur", accent: "#365ad5", secondAccent: "#edb947", look: "clean", heroArt: "graduation", sections: ["Find your next step", "Explore learning paths", "Learn with people who care", "Talk with an advisor"], services: ["Foundation cohort", "Exam preparation", "One-to-one mentoring"], prices: [2400, 5200, 1800] },
  { category: "hotel_travel", id: "latest-slowstay-collective", name: "Slowstay — Places to Pause", style: "Travel editorial · monsoon blue, sun-washed sand and immersive image blocks", description: "A boutique stay and travel site that brings rooms, local experiences and direct booking enquiries together.", idealFor: "Boutique hotels, homestays, retreats and tour operators", business: "Slowstay Collective", tagline: "Stay a little longer.", intro: "Small places with a sense of place, thoughtful hosts and time to take the scenic route.", locality: "Sample Fort Kochi, Kerala", accent: "#287b82", secondAccent: "#d68b56", look: "heritage", heroArt: "bed", sections: ["Find your slower place", "Rooms and experiences", "A note from your hosts", "Plan your stay"], services: ["Courtyard room", "Backwater weekend", "Hosted local walk"], prices: [4800, 8200, 1200] },
  { category: "retail_shop", id: "latest-object-and-form", name: "Object / Form — The Good Edit", style: "Product-forward editorial · ink, warm white and persimmon", description: "A shoppable-feeling product showcase with collection stories, featured objects and visible sample prices.", idealFor: "Independent labels, boutiques and considered homeware stores", business: "Object / Form Store", tagline: "Keep the things you love close.", intro: "Useful, lasting pieces from independent makers, selected for everyday life.", locality: "Sample Kala Ghoda, Mumbai", accent: "#c35535", secondAccent: "#506d57", look: "editorial", heroArt: "shopping-bag", sections: ["The everyday edit", "Objects with a story", "Meet the makers", "Visit the studio"], services: ["Hand-thrown table set", "Everyday carry tote", "Small-batch candle"], prices: [1850, 950, 780] },
  { category: "home_services", id: "latest-goodhands-home", name: "Goodhands — Home Care Co.", style: "Modern service brand · deep green, soft stone and friendly oversized type", description: "A trustworthy home services site with clear service pricing, team credentials and quick booking options.", idealFor: "Home repair, cleaning, plumbing and maintenance teams", business: "Goodhands Home Care", tagline: "Small fixes. Big peace of mind.", intro: "Reliable local professionals for the jobs that make a house feel looked after.", locality: "Sample Koramangala, Bengaluru", accent: "#28745d", secondAccent: "#e0a74a", look: "clean", heroArt: "wrench", sections: ["Your home, in good hands", "What needs doing?", "Meet your local team", "Book a visit"], services: ["Home safety check", "Deep clean visit", "Tap and fixture repair"], prices: [650, 1800, 450] },
  { category: "real_estate", id: "latest-openhouse-property", name: "Openhouse — The Property Edit", style: "Architectural editorial · ink, chalk and copper · spacious listing cards", description: "A distinctive property portfolio with curated listings, neighbourhood notes and private viewing requests.", idealFor: "Property consultants, developers and premium rental teams", business: "Openhouse Property Edit", tagline: "A place that feels like you.", intro: "A considered collection of homes, chosen for their light, layout and neighbourhood.", locality: "Sample Bandra West, Mumbai", accent: "#7d4d37", secondAccent: "#7a8b74", look: "editorial", heroArt: "building", sections: ["Find the feeling of home", "A few places to begin", "Local knowledge, personal service", "Arrange a viewing"], services: ["The garden apartment", "A home above the city", "Neighbourhood consultation"], prices: [12500000, 21800000, 1500] },
  { category: "photography", id: "latest-stillroom-portfolio", name: "Stillroom — Image Makers", style: "Gallery-first portfolio · silver, cobalt and oversized image-led typography", description: "A bold photography portfolio with large image grids, clear service packages and direct project enquiries.", idealFor: "Photographers, filmmakers and creative production studios", business: "Stillroom Image Makers", tagline: "Make room for the moment.", intro: "A visual practice creating considered portraits, campaigns and stories for modern brands.", locality: "Sample Arts Quarter, Delhi", accent: "#315bd2", secondAccent: "#c4a26b", look: "monochrome", heroArt: "camera", sections: ["Selected work", "Ways we can work", "Behind the camera", "Start a project"], services: ["Portrait session", "Brand campaign day", "Event story coverage"], prices: [6500, 18000, 12500] },
  { category: "automobile", id: "latest-voltage-motors", name: "Voltage — Motor Atelier", style: "Performance editorial · graphite, volt green and precision grid lines", description: "A high-energy automotive experience with service packages, workshop proof and appointment booking.", idealFor: "Auto detailers, garages, EV shops and specialist workshops", business: "Voltage Motor Atelier", tagline: "Precision for every drive.", intro: "Expert care, honest packages and a considered finish for the vehicles you love.", locality: "Sample HSR Layout, Bengaluru", accent: "#a1ce35", secondAccent: "#36b8b1", look: "neon", heroArt: "car", sections: ["Built around the drive", "Choose your service", "Inside the atelier", "Book a bay"], services: ["Interior refresh", "Paint correction", "Ceramic protection"], prices: [2400, 7800, 14500] },
  { category: "interior_design", id: "latest-studio-spatial", name: "Studio Spatial — Places to Live", style: "Architecture journal · warm limestone, ink and generous asymmetric grids", description: "A portfolio-led architecture and interiors site with project stories, process and consultation enquiries.", idealFor: "Interior studios, architects and spatial design practices", business: "Studio Spatial", tagline: "Rooms that make room for life.", intro: "We shape calm, characterful spaces around the people who use them every day.", locality: "Sample Alipore, Kolkata", accent: "#8c6950", secondAccent: "#88927d", look: "editorial", heroArt: "lamp", sections: ["A sense of space", "Selected projects", "How we work", "Start a conversation"], services: ["Residential interiors", "Space planning", "Design consultation"], prices: [95000, 22000, 3500] },
  { category: "event_planner", id: "latest-afterhours-events", name: "Afterhours — Event Studio", style: "Celebration editorial · midnight plum, candlelight and expressive serif type", description: "A modern event studio with immersive event galleries, clear planning services and an enquiry-first journey.", idealFor: "Wedding planners, event designers and celebration producers", business: "Afterhours Event Studio", tagline: "Gather in your own way.", intro: "From intimate dinners to all-night celebrations, we make every detail feel like you.", locality: "Sample C-Scheme, Jaipur", accent: "#a94c69", secondAccent: "#d6b46e", look: "editorial", heroArt: "party", sections: ["The night, your way", "Ways to celebrate", "A little about our studio", "Tell us what you imagine"], services: ["Wedding weekend", "Private celebration", "Event design direction"], prices: [45000, 28000, 12000] },
];

const sources: SiteTemplate[] = [
  ...GYM_TEMPLATES, ...RESTAURANT_TEMPLATES, ...CLINIC_TEMPLATES, ...CATERING_TEMPLATES,
  ...SALON_TEMPLATES, ...EDUCATION_TEMPLATES, ...HOTEL_TEMPLATES, ...RETAIL_TEMPLATES,
  ...SERVICES_TEMPLATES, ...REAL_ESTATE_TEMPLATES, ...PHOTOGRAPHY_TEMPLATES,
  ...AUTOMOBILE_TEMPLATES, ...INTERIOR_TEMPLATES, ...EVENT_TEMPLATES,
];

export const LATEST_TEMPLATES: SiteTemplate[] = specs.map((spec, i) => {
  const base = sources.find((template) => template.category === spec.category);
  if (!base) throw new Error(`Missing latest design source for ${spec.category}`);
  const services = spec.services.map((name, j) => ({
    icon: j === 0 ? spec.heroArt : (j === 1 ? "sparkles" : "star") as SiteTemplate["heroArt"],
    name,
    desc: "A sample offering. Final scope and pricing are confirmed with the business.",
    price: spec.prices[j],
    priceNote: "sample",
  }));
  return {
    ...base,
    id: spec.id,
    slug: spec.id,
    version: 1,
    name: spec.name,
    style: spec.style,
    description: spec.description,
    idealFor: spec.idealFor,
    features: ["Premium art direction", "Large image-led sections", "Separate mobile-ready pages", "Clear sample service pricing", "Enquiry or booking action"],
    pages: ["Home", "Collection", "Services", "Our Story", "Contact"],
    tier: "premium",
    pageMode: "multi",
    styleTags: ["modern", "editorial", "luxury"],
    addedOn: "2026-10-18",
    visualLook: spec.look,
    theme: {
      ...base.theme,
      background: "#fbf4e8",
      surface: "#fffdf8",
      text: "#171b18",
      muted: "#706f65",
      primary: spec.accent,
      onPrimary: "#ffffff",
      accent: spec.secondAccent,
      border: "#e9dfcd",
      font: i % 3 === 0 ? "serif" : base.theme.font,
      headingCase: "normal",
      radius: "soft",
      pattern: "none",
    },
    nav: i % 2 === 0 ? "bar" : "centered",
    hero: (["fullbleed", "split", "editorial", "centered", "card"] as const)[i % 5],
    heroArt: spec.heroArt,
    sections: [
      { kind: "highlights", variant: "b", title: spec.sections[0], page: "Home" },
      { kind: spec.menu ? "menu" : "services", variant: "c", title: spec.sections[1], page: spec.menu ? "Collection" : "Services" },
      { kind: "gallery", variant: "b", title: spec.sections[2], page: "Collection" },
      { kind: "about", variant: "b", title: "The people and care behind it", page: "Our Story" },
      { kind: "contact", variant: "b", title: spec.sections[3], page: "Contact" },
    ],
    demo: {
      ...base.demo,
      businessName: spec.business,
      tagline: spec.tagline,
      intro: spec.intro,
      primaryCta: spec.sections[3],
      highlights: base.demo.highlights.slice(0, 3),
      about: { text: spec.intro, points: ["Planned around your goals", "Clear options and helpful guidance", "All names and prices are fictional sample content"] },
      services,
      menu: spec.menu,
      testimonials: spec.category === "hospital_clinic" ? [] : base.demo.testimonials?.map((item) => ({ ...item, context: `Sample ${item.context}` })),
      area: `${spec.locality} (sample area)`,
      gallery: base.demo.gallery?.slice(0, 5),
    },
  };
});
