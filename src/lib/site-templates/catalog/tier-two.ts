import type { ArtIcon, DemoContent, SectionConfig, SiteTemplate, TemplateCategory, TemplateTheme } from "../types";

/**
 * Designs for businesses found in almost every tier-2 and tier-3 town:
 * jewellers, sweet shops, boutiques, Krishi Kendras and marriage gardens.
 * Three designs per type (simple, standard, premium) with different layouts
 * and palettes. All names, prices and places are fictional samples.
 */

type Tier = "basic" | "standard" | "premium";
type Palette = [bg: string, surface: string, text: string, muted: string, primary: string, accent: string];

interface Variant {
  name: string;
  style: string;
  business: string;
  tagline: string;
  taglineHi: string;
  locality: string;
  palette: Palette;
  font: TemplateTheme["font"];
}

interface Family {
  prefix: string;
  category: TemplateCategory;
  icon: ArtIcon;
  idealFor: string;
  intro: string;
  cta: string;
  ctaHi: string;
  highlights: [ArtIcon, string, string][];
  services: [ArtIcon, string, string, number?][];
  menu?: DemoContent["menu"];
  plans?: DemoContent["plans"];
  schedule: DemoContent["schedule"];
  faqs: DemoContent["faqs"];
  gallery: [ArtIcon, string][];
  pages: Record<Tier, string[]>;
  /** The section that lists what the business sells. */
  offer: "services" | "menu" | "pricing";
  variants: Record<Tier, Variant>;
}

const families: Family[] = [
  {
    prefix: "jeweller",
    category: "jewellery_shop",
    icon: "gem",
    idealFor: "Jewellers, sarafa shops, gold and silver showrooms",
    intro: "Gold, silver and bridal jewellery chosen with care, with clear purity marks and friendly help at the counter.",
    cta: "Visit the showroom",
    ctaHi: "शोरूम पर आइए",
    highlights: [
      ["award", "Hallmarked gold", "Every gold piece carries its purity mark. Ask to see it at the counter."],
      ["gem", "Bridal sets", "Complete sets for the wedding day, made to your budget."],
      ["calendar", "Book a family visit", "Choose a time and we keep a counter ready for you."],
    ],
    services: [
      ["gem", "Bridal necklace sets", "Kundan, polki and temple styles", 85000],
      ["star", "Everyday gold earrings", "Light designs for daily wear", 12000],
      ["sparkles", "Silver anklets and gifts", "Payal, bichhiya and gift items", 1800],
      ["wrench", "Repair and polish", "Cleaning, polish and small repairs", 300],
    ],
    schedule: [
      { label: "Monday – Saturday", value: "10:30 am – 8:30 pm" },
      { label: "Sunday", value: "11 am – 6 pm" },
      { label: "Festival season", value: "Extended hours (sample)" },
    ],
    faqs: [
      { q: "Is the gold hallmarked?", a: "This sample shows how a jeweller can explain purity marks. The business adds its own details." },
      { q: "Do you make custom designs?", a: "Share a photo or idea at the store and the team explains time and cost." },
      { q: "Are these prices exact?", a: "No. Gold prices change daily; these are fictional sample amounts." },
    ],
    gallery: [["gem", "Bridal collection"], ["star", "Daily wear"], ["gift", "Silver gifts"], ["sparkles", "Festival edit"], ["store", "Our showroom"]],
    pages: {
      basic: ["Home", "Collections", "Contact"],
      standard: ["Home", "About", "Collections", "Bridal & Occasions", "Visit the Store", "Contact"],
      premium: ["Home", "About", "Collections", "Bridal & Occasions", "Custom Orders", "Visit the Store", "Contact"],
    },
    offer: "services",
    variants: {
      basic: { name: "Shree Ganesh Jewellers — Starter", style: "Simple and bright · marigold and maroon · quick store details", business: "Shree Ganesh Jewellers", tagline: "Trusted gold for every family occasion.", taglineHi: "हर ख़ुशी के लिए भरोसे का सोना", locality: "Sample Sarafa Bazaar, Your City", palette: ["#fffaf0", "#fbefd6", "#2a1a12", "#76604d", "#9b2335", "#d9a521"], font: "sans" },
      standard: { name: "Kanak Jewels — Showroom", style: "Warm heritage · ivory, antique gold and deep red · collection-led", business: "Kanak Jewels", tagline: "Gold, silver and bridal sets under one roof.", taglineHi: "सोना, चाँदी और दुल्हन के गहने एक ही जगह", locality: "Sample Main Market, Your City", palette: ["#f8f1e4", "#efe2c9", "#2b1f16", "#7a6650", "#b8862b", "#8c1c2c"], font: "serif" },
      premium: { name: "Ratnaraj — Bridal Atelier", style: "Royal editorial · emerald, gold and silk cream · appointment-led", business: "Ratnaraj Jewellers", tagline: "For the day your family will always remember.", taglineHi: "वो दिन जिसे परिवार हमेशा याद रखे", locality: "Sample Civil Lines, Your City", palette: ["#f4efe3", "#e6dcc6", "#13241d", "#5f6b62", "#1f5c46", "#c39a3c"], font: "serif" },
    },
  },
  {
    prefix: "mithai",
    category: "sweets_bakery",
    icon: "cake",
    idealFor: "Mithai shops, bakeries, namkeen and dairy sweet counters",
    intro: "Fresh sweets, namkeen and cakes made every morning, with festival boxes and bulk orders for weddings and functions.",
    cta: "Order for your function",
    ctaHi: "फंक्शन के लिए ऑर्डर करें",
    highlights: [
      ["flame", "Made fresh daily", "Sweets prepared every morning in our own kitchen."],
      ["gift", "Festival gift boxes", "Diwali, Rakhi and wedding boxes packed to order."],
      ["truck", "Bulk orders", "Weddings, birthdays and office orders, delivered in town."],
    ],
    services: [
      ["gift", "Festival gift box", "Assorted sweets in a decorated box", 650],
      ["cake", "Birthday cakes", "Eggless options, made to order", 550],
      ["truck", "Wedding and party orders", "Bulk sweets and namkeen for functions"],
    ],
    menu: [
      {
        section: "Sweets (per kg, sample)",
        items: [
          { name: "Kaju katli", desc: "Thin cashew barfi with silver varq", price: 1100, veg: true },
          { name: "Motichoor laddu", desc: "Made with pure ghee", price: 520, veg: true },
          { name: "Rasgulla", desc: "Soft and spongy, in syrup", price: 360, veg: true },
          { name: "Milk cake", desc: "Slow-cooked milk sweet", price: 560, veg: true },
        ],
      },
      {
        section: "Namkeen & bakery",
        items: [
          { name: "Fresh samosa (2 pcs)", desc: "Served with chutney", price: 30, veg: true },
          { name: "Mixture namkeen (500 g)", price: 160, veg: true },
          { name: "Eggless pineapple cake (1 kg)", desc: "Order one day before", price: 650, veg: true },
        ],
      },
    ],
    schedule: [
      { label: "Every day", value: "7 am – 10 pm" },
      { label: "Hot samosa & jalebi", value: "8 am – 11 am and 5 pm – 8 pm" },
      { label: "Bulk orders", value: "Book 2 days before (sample)" },
    ],
    faqs: [
      { q: "Do you take wedding orders?", a: "Yes, this sample shows a bulk-order section the shop can connect to its own WhatsApp." },
      { q: "Are cakes eggless?", a: "The business adds its own options; this is sample content." },
      { q: "Are these prices real?", a: "No. All prices are fictional examples." },
    ],
    gallery: [["cake", "Fresh from the kitchen"], ["gift", "Festival boxes"], ["ice-cream", "Rabri and kulfi"], ["party", "Wedding counters"], ["store", "Our shop"]],
    pages: {
      basic: ["Home", "Sweets & Snacks", "Contact"],
      standard: ["Home", "About", "Sweets & Snacks", "Cakes", "Bulk Orders", "Contact"],
      premium: ["Home", "About", "Sweets & Snacks", "Cakes", "Festival Boxes", "Bulk Orders", "Contact"],
    },
    offer: "menu",
    variants: {
      basic: { name: "Agrawal Mishthan Bhandar — Starter", style: "Bright and simple · saffron and green · menu first", business: "Agrawal Mishthan Bhandar", tagline: "Fresh sweets since morning.", taglineHi: "सुबह से ताज़ा मिठाई", locality: "Sample Station Road, Your City", palette: ["#fffaf2", "#fdebd3", "#2d1d10", "#7a6552", "#e2711d", "#2f7d4a"], font: "rounded" },
      standard: { name: "Madhuram Sweets & Bakery — Shop", style: "Festive pastel · rose, pista and cream · cake and mithai counters", business: "Madhuram Sweets & Bakery", tagline: "Sweets for every celebration.", taglineHi: "हर जश्न में मिठास", locality: "Sample Gandhi Chowk, Your City", palette: ["#fff7f5", "#fbe6e4", "#33201f", "#7d6260", "#c2416b", "#5e9e6e"], font: "rounded" },
      premium: { name: "Ghee & Gur — Heritage Mithai", style: "Heritage editorial · jaggery brown, ghee gold and leaf green", business: "Ghee & Gur Mithaiwala", tagline: "Recipes our grandparents would recognise.", taglineHi: "पुरानी रेसिपी, वही स्वाद", locality: "Sample Old City, Your City", palette: ["#f7f0e2", "#ece0c8", "#2a1c10", "#6f5d47", "#8a4b17", "#c7972f"], font: "serif" },
    },
  },
  {
    prefix: "boutique",
    category: "boutique_tailor",
    icon: "shirt",
    idealFor: "Ladies boutiques, tailors, blouse and bridal stitching studios",
    intro: "Suits, blouses and lehengas stitched to your measurements, with ready collections and on-time delivery for functions.",
    cta: "Book a measurement",
    ctaHi: "नाप देने का समय लें",
    highlights: [
      ["scissors", "Perfect fitting", "Measurements taken carefully, with one trial before final stitching."],
      ["clock", "On-time delivery", "We tell you the delivery date when you give the cloth."],
      ["sparkles", "Latest designs", "Neck patterns, sleeves and embroidery to choose from."],
    ],
    services: [
      ["scissors", "Blouse stitching", "Simple to designer blouses", 450],
      ["shirt", "Suit / salwar stitching", "With lining and piping", 650],
      ["sparkles", "Bridal lehenga work", "Embroidery and finishing", 6500],
      ["wrench", "Alterations", "Fitting, length and small repairs", 150],
    ],
    schedule: [
      { label: "Monday – Saturday", value: "10 am – 8 pm" },
      { label: "Sunday", value: "By appointment" },
      { label: "Normal delivery", value: "5–7 days (sample)" },
    ],
    faqs: [
      { q: "How long does stitching take?", a: "This sample shows where the boutique writes its own delivery times." },
      { q: "Can I send a design photo?", a: "Yes, customers can share a photo on WhatsApp before visiting." },
      { q: "Are these prices exact?", a: "No. Prices are fictional examples." },
    ],
    gallery: [["shirt", "Ready suits"], ["scissors", "Blouse designs"], ["sparkles", "Bridal work"], ["flower", "Festive collection"], ["store", "Our studio"]],
    pages: {
      basic: ["Home", "Stitching Services", "Contact"],
      standard: ["Home", "About", "Stitching Services", "Collections", "Gallery", "Contact"],
      premium: ["Home", "About", "Stitching Services", "Collections", "How It Works", "Gallery", "Contact"],
    },
    offer: "services",
    variants: {
      basic: { name: "Sakhi Ladies Tailor — Starter", style: "Clean and friendly · pink and teal · services and prices", business: "Sakhi Ladies Tailor", tagline: "Stitched to fit you.", taglineHi: "आपके नाप से सिलाई", locality: "Sample Nehru Nagar, Your City", palette: ["#fffafc", "#fbe9f1", "#2d1a24", "#7a6270", "#c2387a", "#1f8a86"], font: "rounded" },
      standard: { name: "Rangoli Boutique — Studio", style: "Colourful studio · fuchsia, mustard and indigo · collection grid", business: "Rangoli Boutique", tagline: "Designer wear for every function.", taglineHi: "हर फंक्शन के लिए डिज़ाइनर कपड़े", locality: "Sample Sadar Bazaar, Your City", palette: ["#fdf8f1", "#f6e6cf", "#271a2c", "#6f6075", "#a3246b", "#d79a1d"], font: "sans" },
      premium: { name: "Zari House — Bridal Couture", style: "Editorial couture · wine, zari gold and blush · lookbook layout", business: "Zari House Couture", tagline: "Your bridal look, made only for you.", taglineHi: "आपकी शादी का लुक, सिर्फ़ आपके लिए", locality: "Sample Model Town, Your City", palette: ["#f8f1ef", "#eedcd8", "#2b1418", "#755c60", "#7a1f35", "#c49a4a"], font: "serif" },
    },
  },
  {
    prefix: "krishi",
    category: "agri_store",
    icon: "leaf",
    idealFor: "Krishi Kendras, seed and fertiliser shops, pesticide and farm tool dealers",
    intro: "Seeds, fertiliser, crop care products and farm tools from known brands, with season-wise stock and help at the counter.",
    cta: "Check stock on WhatsApp",
    ctaHi: "स्टॉक WhatsApp पर पूछें",
    highlights: [
      ["leaf", "Season-wise stock", "Seeds and inputs for kharif and rabi, kept ready before sowing."],
      ["award", "Known brands", "Products from trusted companies with bills."],
      ["truck", "Bulk for farmers", "Orders for groups and FPOs, delivered to the village (sample)."],
    ],
    services: [
      ["leaf", "Seeds", "Wheat, soybean, cotton and vegetable seeds", 950],
      ["package", "Fertiliser", "Urea, DAP and organic manure", 1350],
      ["shield", "Crop protection", "Products as per label and expert advice"],
      ["wrench", "Sprayers and tools", "Hand sprayers, pipes and small tools", 2400],
    ],
    schedule: [
      { label: "Every day", value: "8 am – 8 pm" },
      { label: "Sowing season", value: "Open from 7 am (sample)" },
      { label: "Bulk orders", value: "Call one day before" },
    ],
    faqs: [
      { q: "Which seed is right for my field?", a: "The store team explains options at the counter. Always read the product label." },
      { q: "Do you deliver to villages?", a: "This sample shows where the shop writes its own delivery area." },
      { q: "Are prices fixed?", a: "No. Prices change with the season; these are fictional examples." },
    ],
    gallery: [["leaf", "Seed varieties"], ["package", "Fertiliser stock"], ["sun", "Kharif season"], ["truck", "Village delivery"], ["store", "Our shop"]],
    pages: {
      basic: ["Home", "Products", "Contact"],
      standard: ["Home", "About", "Products", "Seasonal Guidance", "Store Location", "Contact"],
      premium: ["Home", "About", "Products", "Seasonal Guidance", "Brands", "Store Location", "Contact"],
    },
    offer: "services",
    variants: {
      basic: { name: "Kisan Krishi Kendra — Starter", style: "Simple and earthy · field green and wheat yellow · large text", business: "Kisan Krishi Kendra", tagline: "Good seed, good harvest.", taglineHi: "अच्छा बीज, अच्छी फ़सल", locality: "Sample Mandi Road, Your City", palette: ["#fbfaf0", "#eef0d9", "#1f2a14", "#66705a", "#3f7d20", "#d9a31a"], font: "sans" },
      standard: { name: "Hariyali Agro Centre — Store", style: "Fresh agri · leaf green and sky blue · product categories", business: "Hariyali Agro Centre", tagline: "Everything for your farm, in one shop.", taglineHi: "खेती का सारा सामान, एक दुकान में", locality: "Sample Tehsil Chowk, Your City", palette: ["#f4f8f1", "#e3eedc", "#17261c", "#5e6f61", "#2e7d4f", "#2c75a8"], font: "rounded" },
      premium: { name: "Annadata Agri Mart — Season Guide", style: "Bold editorial · soil brown, crop green and harvest gold", business: "Annadata Agri Mart", tagline: "With the farmer, every season.", taglineHi: "हर मौसम, किसान के साथ", locality: "Sample Krishi Upaj Mandi, Your City", palette: ["#f6f1e6", "#e9e0cc", "#251c12", "#6b604f", "#5a3e1b", "#6d9b2e"], font: "condensed" },
    },
  },
  {
    prefix: "banquet",
    category: "banquet_hall",
    icon: "landmark",
    idealFor: "Marriage gardens, banquet halls, lawns and party venues",
    intro: "A garden and air-conditioned hall for weddings, receptions and family functions, with catering, decoration and parking.",
    cta: "Book a site visit",
    ctaHi: "जगह देखने आइए",
    highlights: [
      ["users", "Space for every guest list", "Lawn and hall options for small and big functions."],
      ["utensils", "Catering and decoration", "Veg menus and decoration packages on request."],
      ["car", "Parking and rooms", "Parking space and rooms for the family (sample)."],
    ],
    services: [
      ["landmark", "AC banquet hall", "For receptions and engagements"],
      ["flower", "Open lawn", "For weddings and big functions"],
      ["utensils", "Catering", "Veg menus per plate"],
      ["sparkles", "Decoration", "Stage, flowers and lighting"],
    ],
    plans: [
      { name: "Small function", price: 45000, period: "per evening (sample)", features: ["Hall for up to 150 guests", "Basic decoration", "Parking"] },
      { name: "Wedding package", price: 180000, period: "per day (sample)", features: ["Lawn for up to 800 guests", "Stage and flower decoration", "Two rooms for family", "Generator backup"], featured: true },
      { name: "Catering", price: 450, period: "per plate (sample)", features: ["Veg menu with sweets", "Live counters on request", "Service staff"] },
    ],
    schedule: [
      { label: "Site visits", value: "Every day, 11 am – 7 pm" },
      { label: "Booking", value: "Advance confirms the date (sample)" },
      { label: "Wedding season", value: "Book early for muhurat dates" },
    ],
    faqs: [
      { q: "How many guests can come?", a: "This sample shows where the venue writes its real capacity." },
      { q: "Can we bring our own caterer?", a: "The venue explains its own rules; this is sample content." },
      { q: "Are the package prices exact?", a: "No. All amounts are fictional examples." },
    ],
    gallery: [["flower", "Lawn at night"], ["landmark", "Banquet hall"], ["sparkles", "Stage decoration"], ["utensils", "Dining area"], ["car", "Parking"]],
    pages: {
      basic: ["Home", "Halls & Lawns", "Contact"],
      standard: ["Home", "About", "Halls & Lawns", "Packages", "Gallery", "Contact"],
      premium: ["Home", "About", "Halls & Lawns", "Packages", "Gallery", "Book a Visit", "Contact"],
    },
    offer: "pricing",
    variants: {
      basic: { name: "Shubh Vivah Garden — Starter", style: "Simple festive · red, gold and white · quick enquiry", business: "Shubh Vivah Marriage Garden", tagline: "Your family function, our open lawn.", taglineHi: "आपका शुभ कार्य, हमारा गार्डन", locality: "Sample Bypass Road, Your City", palette: ["#fffaf3", "#fbeedd", "#2b1611", "#78625a", "#b3261e", "#d4a017"], font: "sans" },
      standard: { name: "Rajmahal Banquet — Venue", style: "Royal venue · maroon, champagne and teal · packages and gallery", business: "Rajmahal Banquet & Lawns", tagline: "Celebrate in a palace-style hall.", taglineHi: "महल जैसे हॉल में जश्न", locality: "Sample Ring Road, Your City", palette: ["#f8f2ea", "#ede1d1", "#2a1a1d", "#73626a", "#7b1e3a", "#1d7a7a"], font: "serif" },
      premium: { name: "Moti Bagh — Wedding Lawns", style: "Night-garden editorial · deep navy, fairy-light gold and rose", business: "Moti Bagh Wedding Lawns", tagline: "Under the lights, with everyone you love.", taglineHi: "रोशनी में, अपनों के साथ", locality: "Sample Highway Garden Area, Your City", palette: ["#10162a", "#1b2340", "#f4eee2", "#aab0c4", "#e3b34a", "#e07a8f"], font: "serif" },
    },
  },
];

const TIERS: Tier[] = ["basic", "standard", "premium"];

function sectionsFor(f: Family, tier: Tier): SectionConfig[] {
  const offerTitle = f.offer === "menu" ? "Today's sweets and snacks" : f.offer === "pricing" ? "Packages for your function" : "What we offer";
  const offerHi = f.offer === "menu" ? "आज की मिठाई और नमकीन" : f.offer === "pricing" ? "आपके फंक्शन के पैकेज" : "हमारी सेवाएँ";
  const p = f.pages[tier];
  if (tier === "basic") {
    return [
      { kind: "highlights", variant: "a", title: "Why customers come back", titleHi: "ग्राहक बार-बार क्यों आते हैं" },
      { kind: f.offer, variant: "b", title: offerTitle, titleHi: offerHi },
      { kind: "schedule", variant: "a", title: "Opening hours", titleHi: "खुलने का समय" },
      { kind: "contact", variant: "a", title: "Call, WhatsApp or visit", titleHi: "कॉल करें, WhatsApp करें या आइए" },
    ];
  }
  if (tier === "standard") {
    return [
      { kind: "about", variant: "b", title: `About ${f.variants.standard.business}`, titleHi: "हमारे बारे में", page: p[1] },
      { kind: f.offer, variant: "a", title: offerTitle, titleHi: offerHi, page: p[2] },
      { kind: f.offer === "services" ? "schedule" : "services", variant: "b", title: f.offer === "services" ? "Timings" : "Also available", titleHi: f.offer === "services" ? "समय" : "और सेवाएँ", page: p[3] },
      { kind: "gallery", variant: "c", title: "Take a look", titleHi: "एक नज़र", page: p[4] },
      { kind: "faq", variant: "b", title: "Common questions", titleHi: "आम सवाल", page: p[4] },
      { kind: "contact", variant: "c", title: "Visit or message us", titleHi: "आइए या मैसेज करें", page: "Contact" },
    ];
  }
  return [
    { kind: "highlights", variant: "c", title: "The way we work", titleHi: "हमारा तरीक़ा", page: "Home" },
    { kind: "about", variant: "a", title: "Our story", titleHi: "हमारी कहानी", page: p[1] },
    { kind: f.offer, variant: "c", title: offerTitle, titleHi: offerHi, page: p[2] },
    { kind: "gallery", variant: "b", title: "A closer look", titleHi: "क़रीब से देखें", page: p[3] },
    { kind: "schedule", variant: "b", title: "Timings and booking", titleHi: "समय और बुकिंग", page: p[p.length - 2] },
    { kind: "cta", variant: "b", title: f.cta, titleHi: f.ctaHi, page: p[p.length - 2] },
    { kind: "contact", variant: "b", title: "Find us", titleHi: "हम कहाँ हैं", page: "Contact" },
  ];
}

export const TIER_TWO_TEMPLATES: SiteTemplate[] = families.flatMap((f) =>
  TIERS.map((tier, t): SiteTemplate => {
    const v = f.variants[tier];
    const [bg, surface, text, muted, primary, accent] = v.palette;
    const id = `${f.prefix}-${tier}`;
    return {
      id,
      slug: id,
      version: 1,
      category: f.category,
      name: v.name,
      style: v.style,
      description: `${tier === "basic" ? "A quick one-page" : tier === "standard" ? "A complete multi-page" : "A premium multi-page"} website for ${f.idealFor.toLowerCase()}. ${f.intro}`,
      idealFor: f.idealFor,
      features:
        tier === "basic"
          ? ["One-page sample", "Prices, timings and WhatsApp button", "Mobile-first layout", "Hindi headings"]
          : tier === "standard"
            ? ["Multi-page sample", "Catalogue with sample prices", "Gallery and FAQs", "Hindi headings"]
            : ["Premium multi-page sample", "Story, catalogue and booking pages", "Big photo gallery", "Hindi headings"],
      pages: f.pages[tier],
      pageMode: tier === "basic" ? "single" : "multi",
      tier,
      visualLook: tier === "basic" ? "clean" : tier === "standard" ? "colorful" : f.category === "banquet_hall" ? "editorial" : "heritage",
      styleTags: tier === "basic" ? ["clean", "minimal"] : tier === "standard" ? ["colorful", "warm"] : ["editorial", "luxury"],
      addedOn: "2026-10-26",
      theme: {
        background: bg,
        surface,
        text,
        muted,
        primary,
        onPrimary: t === 2 && f.category === "banquet_hall" ? "#10162a" : "#ffffff",
        accent,
        border: surface,
        font: v.font,
        headingCase: tier === "premium" && v.font === "condensed" ? "upper" : "normal",
        radius: tier === "basic" ? "round" : tier === "standard" ? "soft" : "sharp",
        pattern: tier === "basic" ? "dots" : tier === "standard" ? "none" : "diagonal",
      },
      nav: tier === "basic" ? "bar" : tier === "standard" ? "centered" : "minimal",
      hero: tier === "basic" ? "card" : tier === "standard" ? "split" : f.category === "banquet_hall" ? "fullbleed" : "editorial",
      heroArt: f.icon,
      sections: sectionsFor(f, tier),
      demo: {
        businessName: v.business,
        tagline: v.tagline,
        taglineHi: v.taglineHi,
        intro: f.intro,
        primaryCta: f.cta,
        primaryCtaHi: f.ctaHi,
        highlights: f.highlights.map(([icon, title, text]) => ({ icon, title, text })),
        about: {
          text: `${v.business} is a sample business used to show this design. ${f.intro}`,
          points: ["Known by families in the area", "Clear prices and honest advice", "All names, prices and places here are fictional samples"],
        },
        services: f.services.map(([icon, name, desc, price]) => ({ icon, name, desc, ...(price ? { price, priceNote: "sample" } : {}) })),
        menu: f.menu,
        plans: f.plans,
        schedule: f.schedule,
        gallery: f.gallery.map(([icon, label]) => ({ icon, label })),
        faqs: f.faqs,
        area: v.locality,
        hoursSummary: "Sample hours · the business confirms its own timings",
      },
    };
  }),
);
