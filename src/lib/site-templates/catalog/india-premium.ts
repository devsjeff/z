import type { SiteTemplate, VisualLook } from "../types";

type IndiaSpec = {
  id: string;
  category: SiteTemplate["category"];
  name: string;
  style: string;
  description: string;
  idealFor: string;
  business: string;
  tagline: string;
  taglineHi: string;
  intro: string;
  locality: string;
  icon: SiteTemplate["heroArt"];
  look: VisualLook;
  colors: [string, string, string, string, string, string];
  font: SiteTemplate["theme"]["font"];
  radius: SiteTemplate["theme"]["radius"];
  pattern: SiteTemplate["theme"]["pattern"];
  feature: [string, string, string];
  services: [string, string, string];
  gallery: [string, string, string, string, string];
};

const india: IndiaSpec[] = [
  {
    id: "rangrez-craft-house", category: "retail_shop", name: "Rangrez — Craft & Cloth", style: "Indian textile heritage · indigo, madder and hand-drawn block-print motifs", description: "A craft-first storefront for handloom labels, artisan collectives and independent Indian textile studios.", idealFor: "Handloom stores, artisan collectives, textile and craft labels", business: "Rangrez Craft House", tagline: "Made slowly. Worn for years.", taglineHi: "कारीगरी, जिसे संजोकर रखें", intro: "Handloom cottons, small-batch prints and useful objects made with independent craft partners.", locality: "Sample Bapu Bazaar, Jaipur", icon: "shirt", look: "heritage", colors: ["#f7f1e7", "#eee4d3", "#201d19", "#71685d", "#a33d31", "#274b67"], font: "serif", radius: "sharp", pattern: "diagonal", feature: ["Natural fabrics", "Made with karigars", "Small-batch drops"], services: ["Block-print cotton kurta", "Handwoven dupatta", "Table linen set"], gallery: ["Dabu indigo", "Bagru print", "Everyday cotton", "Home textiles", "The makers"]
  },
  {
    id: "gully-chaat-club", category: "restaurant", name: "Gully Chaat Club — Street Kitchen", style: "Pop color · chilli red, marigold and teal · lively menu boards", description: "A bright, mobile-first menu and pickup site for a regional street-food kitchen, café or modern chaat counter.", idealFor: "Chaat counters, regional snack cafés, cloud kitchens", business: "Gully Chaat Club", tagline: "Full-on chatpata. Made fresh.", taglineHi: "हर बाइट में चटपटा", intro: "Old-school chaat flavours, fresh chutneys and a little extra crunch, made to order all day.", locality: "Sample Indiranagar, Bengaluru", icon: "pizza", look: "colorful", colors: ["#fff8e8", "#fff0cc", "#231c19", "#716253", "#d54432", "#128579"], font: "rounded", radius: "round", pattern: "dots", feature: ["Fresh chutneys daily", "Veg-friendly menu", "Pickup-ready ordering"], services: ["Papdi chaat platter", "Dahi puri — six pieces", "Two-person snack box"], gallery: ["Crisp & tangy", "Chutney bar", "Street-side classics", "Party snack boxes", "Made to order"]
  },
  {
    id: "sattva-ayurveda-house", category: "salon_spa", name: "Sattva — Ayurveda & Wellness", style: "Simple clean · Kerala leaf green and mineral cream · calm clinical clarity", description: "A welcoming wellness centre site with consultation steps, therapies, practitioner profiles and clear visitor guidance.", idealFor: "Ayurveda centres, yoga retreats, wellness and panchakarma clinics", business: "Sattva Ayurveda House", tagline: "A gentler rhythm of care.", taglineHi: "स्वस्थ जीवन की ओर", intro: "Personal consultations and traditional wellness therapies, delivered with clear guidance and a modern care experience.", locality: "Sample Vyttila, Kochi", icon: "leaf", look: "clean", colors: ["#f5f7ef", "#e9efe0", "#1d2820", "#657267", "#447451", "#bd8a4b"], font: "sans", radius: "soft", pattern: "none", feature: ["One-to-one consultation", "Therapies by appointment", "Clear care plans"], services: ["First wellness consultation", "Abhyanga therapy", "Yoga and breathwork"], gallery: ["Consultation room", "Herbal preparations", "Quiet treatment rooms", "Daily practice", "Meet the team"]
  },
  {
    id: "rankwise-academy", category: "coaching_education", name: "Rankwise — Learning Studio", style: "Clean modern · cobalt and warm white · clear parent and student journeys", description: "A conversion-focused academy website for entrance coaching with course tracks, faculty, results and enquiry paths.", idealFor: "JEE, NEET, CA and civil-services coaching institutes", business: "Rankwise Learning Studio", tagline: "Strong concepts. Steady progress.", taglineHi: "हर कदम पर बेहतर तैयारी", intro: "Small-batch mentoring, regular practice and a study plan that makes the next step clear.", locality: "Sample Vaishali Nagar, Jaipur", icon: "graduation", look: "clean", colors: ["#f8f9fc", "#edf1fa", "#171b27", "#697184", "#3858cb", "#e3a64a"], font: "sans", radius: "soft", pattern: "grid", feature: ["Small batches", "Weekly practice tests", "Parent progress updates"], services: ["JEE foundation programme", "NEET classroom batch", "Board exam revision"], gallery: ["Concept classes", "Practice room", "Faculty office hours", "Student study plans", "Parent orientation"]
  },
  {
    id: "monsoon-miles", category: "hotel_travel", name: "Monsoon Miles — India Journeys", style: "Modern heritage · monsoon blue, laterite and parchment · map-led storytelling", description: "A practical travel planner for curated South Indian stays, guided routes, monsoon trips and family itineraries.", idealFor: "Regional tour operators, homestays, guided local experiences", business: "Monsoon Miles", tagline: "Take the longer, lovelier road.", taglineHi: "रास्ते भी, यादें भी", intro: "Thoughtful routes through Kerala's backwaters, spice country and small coastal towns with local hosts.", locality: "Sample Fort Kochi, Kerala", icon: "map", look: "heritage", colors: ["#f5f2e9", "#e9e4d7", "#1e2929", "#667371", "#267377", "#bd694b"], font: "serif", radius: "soft", pattern: "none", feature: ["Local hosts", "Small-group routes", "Custom family trips"], services: ["Backwater weekend", "Spice trail and tea hills", "Coastal family circuit"], gallery: ["Houseboat mornings", "Tea country", "Coastal homestays", "Market walks", "Local kitchens"]
  },
  {
    id: "shaadi-sutra-studio", category: "event_planner", name: "Shaadi Sutra — Wedding Atelier", style: "Pop festive · fuchsia, saffron and plum · celebratory editorial collage", description: "A warm, high-energy enquiry site for Indian wedding planners with event timelines, decor direction and venue options.", idealFor: "Wedding planners, mehendi specialists, destination event studios", business: "Shaadi Sutra Studio", tagline: "Your people. Your rituals. Your kind of shaadi.", taglineHi: "आपकी कहानी, आपका जश्न", intro: "From the first roka to the last dance, every gathering should feel unmistakably yours.", locality: "Sample C-Scheme, Jaipur", icon: "party", look: "colorful", colors: ["#fff5f1", "#fbe3e0", "#291d2c", "#746272", "#bb3d76", "#e6a62e"], font: "serif", radius: "round", pattern: "dots", feature: ["Multi-day timelines", "Decor and vendor direction", "Guest experience planning"], services: ["Wedding weekend planning", "Mehendi and sangeet design", "Destination guest support"], gallery: ["Haldi in marigold", "A garden pheras setup", "Sangeet after dark", "Tablescape details", "The baraat arrives"]
  },
  {
    id: "afterglow-auto-lab", category: "automobile", name: "Afterglow — Auto Detail Lab", style: "Neon night-shift · graphite and acid lime · dashboard-inspired motion", description: "A crisp booking and package site for ceramic coating, paint correction and premium vehicle detailing.", idealFor: "Detailing studios, premium garages, ceramic-coating shops", business: "Afterglow Auto Lab", tagline: "Bring back the showroom glow.", taglineHi: "हर सफ़र, नए जैसी चमक", intro: "Careful paint correction, interior detailing and ceramic protection for the cars you love driving.", locality: "Sample HSR Layout, Bengaluru", icon: "car", look: "neon", colors: ["#0d1112", "#171e1c", "#f0f4ed", "#a0aaa1", "#b1f23d", "#26d8bc"], font: "condensed", radius: "soft", pattern: "grid", feature: ["Paint-safe process", "Clear package pricing", "Appointment slots"], services: ["Interior deep clean", "Paint correction", "Ceramic protection"], gallery: ["Before the detail", "Paint under inspection", "Interior reset", "Ceramic finish", "Ready for pickup"]
  },
  {
    id: "blackline-architects", category: "interior_design", name: "Blackline — Architecture Practice", style: "Pure monochrome · architectural grids, ink, paper and concrete grey", description: "An understated portfolio for architecture and interior practices, with project narratives, process and consultation enquiry.", idealFor: "Architects, interior practices, landscape and spatial designers", business: "Blackline Practice", tagline: "Less noise. Better spaces.", taglineHi: "रूप, रोशनी और संतुलन", intro: "A small architecture studio working with light, proportion and locally sourced materials.", locality: "Sample Bandra West, Mumbai", icon: "ruler", look: "monochrome", colors: ["#f3f3f0", "#e7e7e2", "#191a18", "#666865", "#3c4845", "#b5aa98"], font: "sans", radius: "sharp", pattern: "grid", feature: ["Residential architecture", "Interior projects", "Material-led planning"], services: ["Home renovation", "New-build consultation", "Retail and hospitality spaces"], gallery: ["Courtyard house", "A compact city home", "Studio and workshop", "Material studies", "On-site details"]
  },
  {
    id: "mitti-farm-market", category: "retail_shop", name: "Mitti — Farm & Pantry", style: "Clean earthy · millet cream, leaf green and tomato red · market-fresh blocks", description: "A friendly D2C market for regional pantry staples, seasonal farm boxes and traceable Indian ingredients.", idealFor: "Organic shops, farm collectives, millet and regional pantry brands", business: "Mitti Farm Market", tagline: "Good food, closer to its roots.", taglineHi: "मिट्टी से आपकी रसोई तक", intro: "Millets, cold-pressed oils and seasonal produce sourced from small farms and made easy for everyday kitchens.", locality: "Sample Aundh, Pune", icon: "leaf", look: "clean", colors: ["#faf5e9", "#eee8d9", "#24251c", "#777464", "#557b3f", "#d35d3c"], font: "rounded", radius: "soft", pattern: "dots", feature: ["Seasonal farm box", "Regional staples", "Source notes on every batch"], services: ["Weekly vegetable box", "Millet pantry starter", "Cold-pressed groundnut oil"], gallery: ["Harvest this week", "Millet pantry", "From the farms", "Simple home recipes", "Meet our growers"]
  },
  {
    id: "gulmohar-bridal-jewels", category: "retail_shop", name: "Gulmohar — Bridal Jewellery", style: "Royal Indian editorial · ruby, antique gold and silk ivory · heirloom detail", description: "A consultation-led bridal jewellery studio site with occasion edits, craft notes, appointments and care guidance.", idealFor: "Independent jewellers, bridal studios, handcrafted jewellery labels", business: "Gulmohar Jewels", tagline: "For the stories you will pass on.", taglineHi: "पीढ़ियों तक साथ रहने वाले गहने", intro: "An heirloom-minded collection of kundan, polki and everyday gold forms, selected for life's biggest gatherings.", locality: "Sample Johari Bazaar, Jaipur", icon: "gem", look: "heritage", colors: ["#f8f2e8", "#eee4d5", "#291e1b", "#75665b", "#a0443d", "#ba914b"], font: "serif", radius: "sharp", pattern: "none", feature: ["Bridal appointments", "Craft and care notes", "Custom sizing guidance"], services: ["Bridal polki set", "Kundan occasion edit", "Everyday silver and gold"], gallery: ["Kundan in close detail", "The bridal edit", "Hand-finished settings", "Styled for the ceremony", "Care for heirlooms"]
  },
];

export const INDIA_PREMIUM_TEMPLATES: SiteTemplate[] = india.map((s, i) => ({
  id: s.id,
  slug: s.id,
  version: 1,
  category: s.category,
  name: s.name,
  style: s.style,
  description: s.description,
  idealFor: s.idealFor,
  features: ["Five page sample website", "Mobile-first layout", "Local language-ready copy", "Customizable by the assigned developer"],
  pages: ["Home", "Collections", "Experience", "Our Story", "Contact"],
  pageMode: "multi",
  tier: "premium",
  visualLook: s.look,
  styleTags: ["modern", s.look === "heritage" ? "warm" : s.look === "colorful" ? "playful" : s.look === "neon" ? "bold" : "minimal"],
  addedOn: "2026-10-17",
  theme: {
    background: s.colors[0], surface: s.colors[1], text: s.colors[2], muted: s.colors[3], primary: s.colors[4], onPrimary: s.colors[0],
    accent: s.colors[5], border: s.colors[1], font: s.font, headingCase: "normal", radius: s.radius, pattern: s.pattern,
  },
  nav: i % 2 ? "centered" : "bar",
  hero: (["editorial", "fullbleed", "split", "centered", "card"] as const)[i % 5],
  heroArt: s.icon,
  sections: [
    { kind: "highlights", variant: "b", title: s.feature[0], titleHi: "हमारी ख़ासियत", page: "Home" },
    { kind: s.id === "gully-chaat-club" ? "menu" : "services", variant: "a", title: s.feature[1], titleHi: "आपके लिए चुना गया", page: "Collections" },
    { kind: "gallery", variant: i % 2 ? "b" : "a", title: s.feature[2], titleHi: "एक नज़दीकी नज़र", page: "Experience" },
    { kind: "about", variant: "b", title: "The people and process behind it", titleHi: "हमारी कहानी", page: "Our Story" },
    { kind: "contact", variant: "b", title: "Plan your next step", titleHi: "बात शुरू करें", page: "Contact" },
  ],
  demo: {
    businessName: s.business,
    tagline: s.tagline,
    taglineHi: s.taglineHi,
    intro: s.intro,
    primaryCta: "Explore the collection",
    primaryCtaHi: "और जानें",
    highlights: s.feature.map((title, j) => ({
      icon: j === 0 ? s.icon : (["star", "leaf"][j - 1] as SiteTemplate["heroArt"]),
      title,
      text: ["A thoughtful first step with the details made clear.", "Made around real people, local rhythms and everyday needs.", "A personal experience from enquiry to delivery."][j],
    })),
    about: { text: s.intro, points: ["Built around Indian customers and everyday context", "Made with care and a clear point of view", "All names, reviews and prices are fictional sample content"] },
    services: s.services.map((name, j) => ({ icon: j === 0 ? s.icon : (["star", "sparkles"][j - 1] as SiteTemplate["heroArt"]), name, desc: "Ask us for details and a recommendation tailored to you.", price: [850, 1650, 2900][j], priceNote: "sample" })),
    menu: s.id === "gully-chaat-club" ? [{ section: "From the chaat counter", items: [{ name: "Papdi chaat", desc: "Crisp papdi, yoghurt and house chutneys", price: 160, veg: true }, { name: "Dahi puri · 6 pcs", desc: "Chilled yoghurt, sev and sweet-spicy chutneys", price: 180, veg: true }, { name: "Aloo tikki chaat", desc: "Tawa-crisp patties, chana and coriander chutney", price: 190, veg: true }] }] : undefined,
    team: s.id === "rankwise-academy" ? [{ name: "Aarav Mehta", role: "Mathematics faculty", note: "Concepts and weekly problem-solving sessions" }, { name: "Dr. Nisha Rao", role: "Biology faculty", note: "NEET preparation and doubt hours" }] : undefined,
    gallery: s.gallery.map((label, j) => ({ icon: j === 0 ? s.icon : (["leaf", "sparkles", "camera", "star"][j - 1] as SiteTemplate["heroArt"]), label })),
    faqs: [{ q: "Can I book or enquire online?", a: "Yes. The contact page shows a sample enquiry flow that can be connected to the business's real contact details." }, { q: "Are the location and prices exact?", a: "No. Names, amounts and contact details in this preview are fictional examples." }],
    area: `${s.locality} (sample area)`,
    hoursSummary: "Sample hours · contact the business to confirm availability",
  },
}));
