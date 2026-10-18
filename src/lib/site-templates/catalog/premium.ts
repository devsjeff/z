import type { SiteTemplate } from "../types";

type PremiumSpec = {
  id: string;
  category: SiteTemplate["category"];
  name: string;
  style: string;
  description: string;
  idealFor: string;
  business: string;
  tagline: string;
  intro: string;
  area: string;
  icon: SiteTemplate["heroArt"];
  colors: [string, string, string, string, string, string];
  font: SiteTemplate["theme"]["font"];
  radius: SiteTemplate["theme"]["radius"];
  pattern: SiteTemplate["theme"]["pattern"];
  sections: [string, string, string, string];
  services: [string, string, string];
};

const specs: PremiumSpec[] = [
  { id: "atelier-noir", category: "interior_design", name: "Atelier Noir — Interior Studio", style: "Art direction · ink, bone and antique brass · oversized serif", description: "A high-fashion editorial portfolio for interior studios, architects and bespoke furniture ateliers.", idealFor: "Interior designers, architects, premium furniture studios", business: "Atelier Noir", tagline: "Spaces with a point of view.", intro: "Considered interiors shaped by natural materials, honest craft and the way people really live.", area: "Sample Design District, Your City", icon: "sofa", colors: ["#11100e", "#1e1c18", "#f4efe5", "#b8ae9d", "#c5a66b", "#e9d5b3"], font: "serif", radius: "sharp", pattern: "diagonal", sections: ["Selected work", "Our approach", "Studio journal", "Start a project"], services: ["Full-service interiors", "Architecture & planning", "Bespoke furniture"] },
  { id: "maison-rose", category: "salon_spa", name: "Maison Rose — Beauty House", style: "Modern romantic · plum velvet and rose gold · soft cards", description: "A polished beauty-house experience with treatment menus, expert profiles and appointment enquiry.", idealFor: "Luxury salons, skin clinics, bridal beauty studios", business: "Maison Rose", tagline: "Your hour, beautifully spent.", intro: "A calm, considered beauty ritual with a personal consultation at every visit.", area: "Sample Garden Quarter, Your City", icon: "sparkles", colors: ["#261824", "#392535", "#fff6f2", "#d4bac9", "#bd718c", "#edc6a0"], font: "serif", radius: "soft", pattern: "dots", sections: ["The experience", "Signature rituals", "Meet the artists", "Reserve your visit"], services: ["The Rose facial", "Sculpt & glow", "Bridal beauty session"] },
  { id: "saffron-table", category: "restaurant", name: "Saffron Table — Chef's Kitchen", style: "Warm modern · charcoal, saffron and paper · generous typography", description: "A distinctive restaurant site for chef-led dining, seasonal menus, private tables and reservations.", idealFor: "Chef-led restaurants, contemporary Indian dining, boutique cafés", business: "Saffron Table", tagline: "A little ceremony for every meal.", intro: "Seasonal cooking, open-hearted hospitality and a menu that follows the market.", area: "Sample Heritage Lane, Your City", icon: "utensils", colors: ["#171714", "#24231e", "#f7f2e8", "#b4b1a7", "#d99b2b", "#a5b68a"], font: "serif", radius: "soft", pattern: "grid", sections: ["A table worth lingering at", "The menu", "From our kitchen", "Join us"], services: ["Seasonal tasting menu", "Sunday family table", "Private dining"] },
  { id: "form-house", category: "gym_fitness", name: "FORM House — Performance Club", style: "Precision athletic · cobalt, chalk and citrus · grid-led", description: "A confident performance-club website with clear programs, coaching credentials and membership plans.", idealFor: "Boutique gyms, personal training studios, performance clubs", business: "FORM House", tagline: "Move with intent.", intro: "Intelligent coaching and progressive training for stronger, more capable everyday lives.", area: "Sample Studio Row, Your City", icon: "dumbbell", colors: ["#f4f3ef", "#e7e8e4", "#171a20", "#666d78", "#254fd4", "#c8f36a"], font: "condensed", radius: "sharp", pattern: "grid", sections: ["Train on your terms", "Coaching programs", "The coaching team", "Find your form"], services: ["Personal coaching", "Strength cycles", "Small-group conditioning"] },
  { id: "casa-sol", category: "hotel_travel", name: "Casa Sol — Slow Stay", style: "Sunlit escape · terracotta, sand and olive · rounded photography frames", description: "A boutique stay experience built around rooms, local experiences, amenities and direct booking enquiries.", idealFor: "Boutique hotels, homestays, retreats, destination stays", business: "Casa Sol Retreat", tagline: "A slower kind of somewhere.", intro: "A small hillside retreat made for long breakfasts, open windows and unhurried afternoons.", area: "Sample Hill Country, Your City", icon: "sun", colors: ["#f9f3e8", "#efe5d5", "#29251e", "#777063", "#b65336", "#76835b"], font: "serif", radius: "round", pattern: "none", sections: ["Come away awhile", "Stay your way", "A sense of place", "Plan your stay"], services: ["Garden suite", "Courtyard room", "Long-weekend retreat"] },
  { id: "morrow-frames", category: "photography", name: "Morrow — Photographer Portfolio", style: "Gallery-first editorial · midnight blue and silver · asymmetric grid", description: "A spacious, image-led portfolio and enquiry site for commercial and editorial photographers.", idealFor: "Photographers, film makers, creative production studios", business: "Morrow Studio", tagline: "For the moments that stay.", intro: "A thoughtful visual practice working across portraiture, campaigns and quiet in-between moments.", area: "Sample Arts Quarter, Your City", icon: "camera", colors: ["#101723", "#192333", "#f4f5f6", "#abb5c1", "#87b9cb", "#cfb58e"], font: "sans", radius: "soft", pattern: "dots", sections: ["Selected frames", "What we make", "Behind the lens", "Make something together"], services: ["Editorial portraiture", "Campaign photography", "Events & gatherings"] },
  { id: "arcwell-clinic", category: "hospital_clinic", name: "Arcwell — Specialist Clinic", style: "Quiet clinical luxury · porcelain, forest and jade · clear information", description: "An approachable specialist clinic site with treatments, clinician profiles, patient FAQs and appointment requests.", idealFor: "Specialist clinics, dental practices, wellness centres", business: "Arcwell Clinic", tagline: "Care, with room to breathe.", intro: "Clear guidance and attentive specialist care, from your first question to your follow-up.", area: "Sample Medical Quarter, Your City", icon: "stethoscope", colors: ["#f4f8f5", "#e5efea", "#17251f", "#607268", "#28745b", "#a9ccae"], font: "sans", radius: "soft", pattern: "dots", sections: ["A more personal kind of care", "Our specialties", "Meet your clinicians", "Plan your visit"], services: ["Preventive consultation", "Specialist assessment", "Wellness follow-up"] },
  { id: "northline-estates", category: "real_estate", name: "Northline — Property Collection", style: "Architectural luxury · stone, forest and copper · disciplined grids", description: "A high-end property presentation for curated homes, new developments and private viewings.", idealFor: "Premium real estate agencies, developers, luxury rentals", business: "Northline Estates", tagline: "A better address begins here.", intro: "A considered collection of homes chosen for their architecture, light and sense of place.", area: "Sample Central Boulevard, Your City", icon: "building", colors: ["#1c211e", "#292f2a", "#f1eee7", "#b4b4a9", "#b87349", "#b4c2a6"], font: "serif", radius: "sharp", pattern: "diagonal", sections: ["Homes with character", "The collection", "Our point of view", "Arrange a private viewing"], services: ["The Cedar House", "Northline Residences", "The Courtyard Villa"] },
  { id: "little-ritual", category: "retail_shop", name: "Little Ritual — Curated Goods", style: "Playful luxury · lilac, ink and butter · tactile rounded UI", description: "A boutique commerce concept for independent labels, curated goods and thoughtful gift collections.", idealFor: "Concept stores, handmade brands, boutique retailers", business: "Little Ritual", tagline: "Keep the lovely little things.", intro: "Useful, joyful objects from independent makers we love and return to.", area: "Sample Market Street, Your City", icon: "gift", colors: ["#f7f3fb", "#eee7f4", "#27212b", "#716979", "#7450a4", "#d9a93e"], font: "rounded", radius: "round", pattern: "dots", sections: ["Find your everyday favourite", "The edit", "Good things, made well", "Come say hello"], services: ["The everyday edit", "Gifts with a story", "Maker collaborations"] },
  { id: "monogram-events", category: "event_planner", name: "Monogram — Event Atelier", style: "Ceremony-led luxury · oxblood, ivory and champagne · high-contrast serif", description: "An elegant editorial website for wedding planners, private celebrations and bespoke event production.", idealFor: "Wedding planners, event ateliers, private celebration producers", business: "Monogram Atelier", tagline: "Gather beautifully.", intro: "Distinctive celebrations planned with care, a clear point of view and a little unexpected magic.", area: "Sample Old Town, Your City", icon: "party", colors: ["#29191c", "#3a2529", "#fbf5ed", "#c7b6ae", "#a65a62", "#d5b574"], font: "serif", radius: "sharp", pattern: "none", sections: ["A feeling to remember", "Celebrations we shape", "The atelier", "Tell us what you imagine"], services: ["Wedding direction", "Private celebrations", "Full-service production"] },
];

export const PREMIUM_TEMPLATES: SiteTemplate[] = specs.map((s, i) => ({
  id: s.id,
  slug: s.id,
  version: 1,
  category: s.category,
  name: s.name,
  style: s.style,
  description: s.description,
  idealFor: s.idealFor,
  features: ["5 distinct pages", "Premium art direction", "Responsive layouts", "Developer source download", "Sample-only contact form"],
  pages: ["Home", "Collection", "Services", "Our Story", "Contact"],
  tier: "premium",
  pageMode: "multi",
  styleTags: ["modern", "editorial", "luxury"],
  visualLook: (["editorial", "colorful", "heritage", "neon", "heritage", "monochrome", "clean", "editorial", "colorful", "heritage"] as const)[i],
  addedOn: "2026-10-17",
  theme: {
    background: s.colors[0], surface: s.colors[1], text: s.colors[2], muted: s.colors[3], primary: s.colors[4], onPrimary: s.colors[0],
    accent: s.colors[5], border: s.colors[1], font: s.font, headingCase: "normal", radius: s.radius, pattern: s.pattern,
  },
  nav: i % 2 ? "centered" : "bar",
  hero: ["editorial", "split", "fullbleed", "centered", "card"][i % 5] as SiteTemplate["hero"],
  heroArt: s.icon,
  sections: [
    { kind: "highlights", variant: "b", title: s.sections[0], page: "Home" },
    { kind: "services", variant: "a", title: s.sections[1], subtitle: "A selection from the sample collection", page: "Collection" },
    { kind: "gallery", variant: "b", title: s.sections[2], page: "Services" },
    { kind: "about", variant: "b", title: "A little about us", page: "Our Story" },
    { kind: "contact", variant: "b", title: s.sections[3], page: "Contact" },
  ],
  demo: {
    businessName: s.business,
    tagline: s.tagline,
    taglineHi: "आपका अगला पसंदीदा अनुभव",
    intro: s.intro,
    primaryCta: "Explore the collection",
    primaryCtaHi: "और जानें",
    highlights: [
      { icon: s.icon, title: "Made with intention", text: "A thoughtful experience shaped around what matters most." },
      { icon: "sparkles", title: "Personal by design", text: "Every detail can be tailored to your customers and story." },
      { icon: "award", title: "Quality in the details", text: "Clear information, careful craft and considered service." },
    ],
    about: { text: s.intro, points: ["Thoughtful work, from first conversation to final detail", "A small, dedicated team", "Every example is fictional sample content"] },
    services: s.services.map((name, j) => ({ icon: j === 0 ? s.icon : (["sparkles", "star"][j - 1] as SiteTemplate["heroArt"]), name, desc: "A considered service with a personal approach.", price: [1800, 3200, 5400][j], priceNote: "sample" })),
    gallery: ["First impressions", "In the details", "The experience", "Behind the scenes", "Made to last"].map((label, j) => ({ icon: j === 0 ? s.icon : (["sparkles", "leaf", "award", "star"][j - 1] as SiteTemplate["heroArt"]), label })),
    testimonials: s.category === "hospital_clinic" ? [] : [{ quote: "Every detail felt considered from the first conversation. We could not be happier with the experience.", name: "Sample customer", context: "Sample illustrative review" }],
    faqs: [{ q: "Can this design be customised?", a: "Yes. A developer can download the template source and customise its content, colours and layout." }, { q: "Are these prices and reviews real?", a: "No. This preview contains fictional sample content only." }],
    area: s.area,
    hoursSummary: "By appointment · Monday to Saturday",
  },
}));
