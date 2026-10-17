/**
 * Editable content for the public ZEP website. Change text, team members and
 * images here; the pages pick everything up automatically.
 *
 * Images live in /public/images. The files shipped now are PLACEHOLDER
 * illustrations — replace them with real photos using the same file names
 * (or change the paths below). Recommended sizes are listed in
 * public/images/README.md.
 */
import type { LucideIcon } from "lucide-react";
import {
  BadgeCheck,
  Bot,
  Code2,
  Gauge,
  Globe,
  Handshake,
  Headset,
  Languages,
  LifeBuoy,
  LineChart,
  Lock,
  MapPin,
  MessageCircle,
  MonitorSmartphone,
  Paintbrush,
  Rocket,
  Search,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Sparkles,
  Target,
  Timer,
  Wallet,
} from "lucide-react";
import type { LeadService } from "@/lib/domain/leads";

/* ------------------------------------------------------------------ */
/* Company & contact                                                   */
/* ------------------------------------------------------------------ */

/**
 * Real contact details come from environment variables so nothing is
 * invented. Anything left empty is simply not shown on the website.
 *   NEXT_PUBLIC_CONTACT_PHONE     e.g. +91 98765 43210
 *   NEXT_PUBLIC_CONTACT_WHATSAPP  digits with country code, e.g. 919876543210
 *   NEXT_PUBLIC_CONTACT_EMAIL     e.g. hello@yourdomain.in
 *   NEXT_PUBLIC_CONTACT_ADDRESS   e.g. Office 12, Your Street, City 400001
 */
export function siteContact() {
  const whatsappDigits = (process.env.NEXT_PUBLIC_CONTACT_WHATSAPP ?? "").replace(/\D/g, "");
  const phone = (process.env.NEXT_PUBLIC_CONTACT_PHONE ?? "").trim();
  return {
    phone,
    phoneHref: phone ? `tel:${phone.replace(/[^\d+]/g, "")}` : "",
    whatsappHref: whatsappDigits.length >= 10 ? `https://wa.me/${whatsappDigits}?text=${encodeURIComponent("Hi ZEP, I would like to know more about a website for my business.")}` : "",
    email: (process.env.NEXT_PUBLIC_CONTACT_EMAIL ?? "").trim(),
    address: (process.env.NEXT_PUBLIC_CONTACT_ADDRESS ?? "").trim(),
  };
}

export const COMPANY = {
  name: "ZEP Tech Solution",
  short: "ZEP",
  tagline: "We build. You grow.",
  description: "Websites, online stores, apps and business software for growing businesses across India.",
};

/* ------------------------------------------------------------------ */
/* Services                                                            */
/* ------------------------------------------------------------------ */

export interface ServiceItem {
  slug: string;
  lead: LeadService;
  title: string;
  short: string;
  icon: LucideIcon;
  points: string[];
  detail: string;
  deliverables: string[];
}

export const SERVICES: ServiceItem[] = [
  {
    slug: "website-development",
    lead: "website",
    title: "Website development",
    short: "Fast, mobile-first websites that turn visitors into calls, WhatsApp chats and walk-ins.",
    icon: MonitorSmartphone,
    points: ["Click-to-call & WhatsApp", "Google Maps directions", "English + Hindi content"],
    detail:
      "A professional website built on modern Next.js technology: it loads fast on budget phones, ranks on Google and makes it effortless for customers to contact you.",
    deliverables: ["Up to 10 pages (more on request)", "Mobile, tablet and desktop layouts", "Contact & enquiry forms", "Basic on-page SEO", "Free SSL & hosting setup help"],
  },
  {
    slug: "ecommerce",
    lead: "ecommerce",
    title: "Online stores",
    short: "Sell online with a catalogue, cart, coupons and secure UPI / card payments.",
    icon: ShoppingBag,
    points: ["UPI, cards & net banking", "Order & stock tracking", "Offers and coupons"],
    detail: "Launch your own online store — no marketplace commission. Manage products, orders and offers from a simple dashboard.",
    deliverables: ["Product catalogue & search", "Cart and checkout", "Razorpay payments", "Order notifications", "Admin dashboard"],
  },
  {
    slug: "app-development",
    lead: "custom_software",
    title: "Apps & custom software",
    short: "Booking systems, CRMs, billing and staff portals built around how your business works.",
    icon: Code2,
    points: ["Bookings & appointments", "Invoices and reports", "Role-based staff access"],
    detail: "When off-the-shelf tools don't fit, we build web apps and mobile-friendly portals tailored to your workflow.",
    deliverables: ["Requirement workshop", "Secure login & roles", "Dashboards and reports", "Integrations (payments, WhatsApp, email)", "Training & handover"],
  },
  {
    slug: "redesign",
    lead: "redesign",
    title: "Website redesign",
    short: "Turn an old or slow website into a modern one that brings more enquiries.",
    icon: Paintbrush,
    points: ["Modern, clean design", "Faster loading", "Content carried over"],
    detail: "We keep what works, fix what doesn't and give your brand a fresh, credible look — without losing your Google ranking.",
    deliverables: ["Design audit", "New responsive design", "Content migration", "Redirects for old links", "Speed optimisation"],
  },
  {
    slug: "seo",
    lead: "other",
    title: "SEO & Google Business",
    short: "Get found on Google Search and Maps when customers nearby are looking for you.",
    icon: Search,
    points: ["Google Business Profile", "Local keywords", "Monthly reports"],
    detail: "Local SEO for Indian businesses: a complete Google Business Profile, local keywords, reviews strategy and technical SEO.",
    deliverables: ["Google Business Profile setup", "Keyword research", "On-page optimisation", "Search Console setup", "Monthly progress report"],
  },
  {
    slug: "branding",
    lead: "other",
    title: "Logo & branding",
    short: "A memorable logo and brand kit you can use on signboards, social media and print.",
    icon: Sparkles,
    points: ["Logo concepts", "Colours & fonts", "Social media kit"],
    detail: "Look professional everywhere. We design your logo, colours and templates for visiting cards, social posts and signboards.",
    deliverables: ["3 logo concepts", "Brand colour palette", "Visiting card design", "Social media templates", "Source files"],
  },
  {
    slug: "whatsapp-automation",
    lead: "other",
    title: "WhatsApp & automation",
    short: "Auto-replies, enquiry capture and follow-ups so no lead is ever missed.",
    icon: Bot,
    points: ["Instant auto-replies", "Lead capture", "Follow-up reminders"],
    detail: "Connect your website and WhatsApp so enquiries are answered instantly and saved for follow-up — even after business hours.",
    deliverables: ["WhatsApp click-to-chat", "Enquiry auto-responses", "Lead sheet / CRM sync", "Reminder workflows", "Setup guide"],
  },
  {
    slug: "maintenance",
    lead: "maintenance",
    title: "Maintenance & support",
    short: "Updates, fixes, backups and small changes — tracked in your client portal.",
    icon: LifeBuoy,
    points: ["Bug fixes and updates", "Remote support sessions", "Track every request"],
    detail: "Your website is never 'done'. Our team keeps it updated, secure and backed up, with every request tracked online.",
    deliverables: ["Monthly updates", "Security monitoring", "Backups", "Content changes", "Remote support sessions"],
  },
  {
    slug: "digital-marketing",
    lead: "other",
    title: "Social media & ads",
    short: "Creative posts and ad campaigns that bring real customers, not just likes.",
    icon: LineChart,
    points: ["Content calendar", "Instagram & Facebook", "Google Ads setup"],
    detail: "Consistent, on-brand social media and targeted ads for your city, with simple reports that show what's working.",
    deliverables: ["Monthly content calendar", "Post & reel designs", "Ad campaign setup", "Audience targeting", "Performance report"],
  },
];

/* ------------------------------------------------------------------ */
/* Process, reasons, stats                                             */
/* ------------------------------------------------------------------ */

export const PROCESS = [
  { title: "Discover & understand", text: "We learn about your business, customers and goals in a free call.", icon: Handshake },
  { title: "Plan & choose a design", text: "Pick a ready design or a custom look. You get a clear plan, timeline and price.", icon: Target },
  { title: "Design & develop", text: "Our developers build your site while you follow progress in your client portal.", icon: Code2 },
  { title: "Test & review", text: "We test on real phones and browsers. You review a private preview link.", icon: BadgeCheck },
  { title: "Launch & support", text: "We go live on your domain and stay with you for updates and help.", icon: Rocket },
];

export const WHY_US = [
  { title: "Built for Indian businesses", text: "UPI payments, WhatsApp, Google Maps and Hindi content come standard.", icon: Languages },
  { title: "Live progress tracking", text: "Your own client portal shows stage, deadline, preview links and payments.", icon: Gauge },
  { title: "Fast on every phone", text: "Modern Next.js sites that load quickly even on budget phones and slow networks.", icon: Smartphone },
  { title: "Clear pricing in ₹", text: "A written quote before we start. No hidden charges, no surprises.", icon: Wallet },
  { title: "Secure by design", text: "HTTPS, secure logins and private file storage for every project.", icon: Lock },
  { title: "Support that answers", text: "Raise a ticket, ask a question or book a remote session — and track it to the end.", icon: Headset },
];

/** Facts about the offering (not invented client numbers). */
export const FACTS = [
  { value: "42+", label: "Ready website designs" },
  { value: "14", label: "Industries covered" },
  { value: "2–4", label: "Weeks to launch*" },
  { value: "24×7", label: "Online support portal" },
];
export const FACTS_NOTE = "*Typical business website after content is received.";

export const TECH = [
  { name: "Next.js & React", icon: Code2 },
  { name: "Mobile-first design", icon: Smartphone },
  { name: "Razorpay / UPI", icon: Wallet },
  { name: "WhatsApp", icon: MessageCircle },
  { name: "Google Maps", icon: MapPin },
  { name: "Google Search", icon: Search },
  { name: "Secure cloud hosting", icon: ShieldCheck },
  { name: "Fast global CDN", icon: Globe },
  { name: "Speed optimised", icon: Timer },
];

/* ------------------------------------------------------------------ */
/* Website tiers. The exact rupee quote is confirmed in writing per project. */
/* ------------------------------------------------------------------ */

export const PACKAGES = [
  {
    name: "Basic",
    for: "A clear, professional start for a local business",
    features: ["Up to 5 pages", "Responsive mobile-first design", "Click-to-call & WhatsApp", "Google Maps location", "Enquiry form", "Service and price display"],
    service: "website" as LeadService,
  },
  {
    name: "Standard",
    for: "Growing businesses that need a richer customer journey",
    features: ["Up to 12 pages", "Brand-matched design", "English + Hindi content", "SEO & Google Business setup", "Gallery, reviews & FAQ", "3 months support"],
    service: "website" as LeadService,
    featured: true,
  },
  {
    name: "Premium",
    for: "Established brands that want a standout digital experience",
    features: ["Up to 20 pages", "Bespoke visual design and large editorial layouts", "Advanced booking, ordering or enquiry flows", "SEO, analytics and performance setup", "Rich photo, video and case-study sections", "Priority launch support and 6 months care"],
    service: "website" as LeadService,
    featured: true,
  },
  {
    name: "Custom",
    for: "A one-of-a-kind website built around a specific brief",
    features: ["Custom scope and page plan", "Unique visual direction", "Special workflows and integrations", "Written milestones and acceptance criteria", "Price agreed before build", "Scope recorded in the customer portal"],
    service: "website" as LeadService,
  },
];

/* ------------------------------------------------------------------ */
/* Team (placeholder photos — replace in /public/images/team)          */
/* ------------------------------------------------------------------ */

export interface TeamMember {
  /** Leave empty to show the role only. */
  name: string;
  role: string;
  photo: string;
  bio: string;
}

export const TEAM: TeamMember[] = [
  { name: "", role: "Founder & CEO", photo: "/images/team/member-1.svg", bio: "Leads strategy and makes sure every client gets real results." },
  { name: "", role: "Project Manager", photo: "/images/team/member-2.svg", bio: "Plans timelines and keeps every project on track." },
  { name: "", role: "Lead Developer", photo: "/images/team/member-3.svg", bio: "Builds fast, secure websites and apps." },
  { name: "", role: "UI / UX Designer", photo: "/images/team/member-4.svg", bio: "Designs clean layouts customers love to use." },
  { name: "", role: "Sales & Client Success", photo: "/images/team/member-5.svg", bio: "Your first point of contact from enquiry to launch." },
  { name: "", role: "Support Lead", photo: "/images/team/member-6.svg", bio: "Handles tickets, fixes and remote support sessions." },
];

export const ABOUT_IMAGES = {
  team: "/images/about/team-at-work.svg",
  strategy: "/images/about/strategy-session.svg",
};

/* ------------------------------------------------------------------ */
/* Support & FAQ                                                       */
/* ------------------------------------------------------------------ */

export const SUPPORT_OPTIONS = [
  { title: "Help assistant", text: "Instant answers to common questions — bottom-right of every portal page.", icon: Bot },
  { title: "Support ticket", text: "Report a bug, ask a question or request a change from your client portal.", icon: LifeBuoy },
  { title: "Remote session", text: "Book a screen-share with our team for hands-on help.", icon: Headset },
  { title: "WhatsApp & call", text: "Prefer talking? Reach our team on WhatsApp or phone during working hours.", icon: MessageCircle },
];

export const FAQS = [
  { q: "How long does a website take?", a: "Most business websites go live in 2–4 weeks after we receive your content. Online stores and custom software depend on the features you need — we share a clear timeline before starting." },
  { q: "How much does a website cost?", a: "It depends on the number of pages and features. Fill the free quote form and we will call you with a clear price in rupees — no hidden charges." },
  { q: "Do I need to create an account to ask for a quote?", a: "No. Just share your name and phone number in the quote form. We create your client portal login when your project starts." },
  { q: "Can I see my website before it goes live?", a: "Yes. You get a private preview link and a client portal where you can follow progress, comment and raise changes." },
  { q: "Can I choose one of your designs?", a: "Yes — browse 42+ ready designs, open any live demo and tap “I like this design”. We customise it with your name, photos and content." },
  { q: "Will my website work on mobile?", a: "Every site is designed mobile-first and tested on real phones, tablets and laptops." },
  { q: "How do I pay?", a: "Only through the official payment link in your client portal (UPI, cards, net banking). ZEP never asks you to pay in cash or to a personal UPI ID or bank account — if anyone does, report it to our founder from your portal. Every payment and receipt is visible in your portal." },
  { q: "Do you provide domain, hosting and email?", a: "We help you buy and connect a domain, set up hosting and business email, and keep everything in your name." },
  { q: "What if something breaks after launch?", a: "Raise a support ticket from your client portal — report a bug, ask a question or request a remote session — and track it until it is fixed." },
  { q: "Are the designs on this site real customer websites?", a: "No. They are sample designs with fictional content so you can choose a style. Your website will use your own business details, photos and text." },
];
