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
  Handshake,
  Headset,
  Languages,
  LifeBuoy,
  Lock,
  MapPin,
  MessageCircle,
  MonitorSmartphone,
  Paintbrush,
  Rocket,
  Smartphone,
  Target,
  Timer,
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
  description: "Informational business website design and development for businesses across India.",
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
    title: "Informational business websites",
    short: "Clear, mobile-friendly websites that explain your business and help customers contact you.",
    icon: MonitorSmartphone,
    points: ["Mobile-first layouts", "Contact details and enquiry forms", "Your business information and images"],
    detail:
      "We design and develop business websites that present your services, location and contact details. The agreed pages and features are listed in a written quote before any work begins.",
    deliverables: ["Page design and development", "Mobile, tablet and desktop layouts", "Contact and enquiry details", "Page titles and descriptions", "Website handover checklist"],
  },
  {
    slug: "redesign",
    lead: "redesign",
    title: "Website redesign",
    short: "Refresh an existing business website with a clearer layout and responsive design.",
    icon: Paintbrush,
    points: ["Modern, clean design", "Faster loading", "Content carried over"],
    detail: "We review the existing public pages and redesign them around your confirmed business information and agreed requirements.",
    deliverables: ["Review of existing pages", "Responsive visual redesign", "Content transfer when agreed", "Updated page titles and descriptions", "Written handover notes"],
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
  { title: "Review & handover", text: "You review the finished website and receive the agreed files and handover notes. Publication arrangements are handled by you.", icon: Rocket },
];

export const WHY_US = [
  { title: "Built for Indian businesses", text: "Present your services, location, languages and contact details clearly on mobile.", icon: Languages },
  { title: "Live progress tracking", text: "Your client portal shows project stages, deadlines, requirements and preview links.", icon: Gauge },
  { title: "Fast on every phone", text: "Modern Next.js sites that load quickly even on budget phones and slow networks.", icon: Smartphone },
  { title: "Clear pricing in ₹", text: "A written quote sets the pages, work and price before a project starts.", icon: BadgeCheck },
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
  { name: "Accessible page layouts", icon: BadgeCheck },
  { name: "Click-to-call contact links", icon: MessageCircle },
  { name: "Map directions", icon: MapPin },
  { name: "Speed optimised", icon: Timer },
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
  { name: "", role: "Lead Developer", photo: "/images/team/member-3.svg", bio: "Builds responsive, secure business websites." },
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
  { q: "How long does a website take?", a: "The delivery estimate depends on the agreed pages, the content you provide and review time. We include the estimate in your written quote before work starts." },
  { q: "How much does a website cost?", a: "See the current starting prices on our packages page. Send an enquiry and we will confirm the scope and exact price in writing before you decide." },
  { q: "Do I need to create an account to ask for a quote?", a: "No. Just share your name and phone number in the quote form. We create your client portal login when your project starts." },
  { q: "Can I see my website before it goes live?", a: "Yes. You get a private preview link and a client portal where you can follow progress, comment and raise changes." },
  { q: "Can I choose one of your designs?", a: "Yes — browse the sample designs and tell us which visual direction you like. Samples are previews; pages and functionality are agreed separately in writing." },
  { q: "Will my website work on mobile?", a: "Every site is designed mobile-first and tested on real phones, tablets and laptops." },
  { q: "How do I pay?", a: "Pay through the secure link on your order or written quote after any required review. Work starts after the booking payment is confirmed, and final payment is due before handover." },
  { q: "Who arranges publication?", a: "We provide the agreed website files and handover notes. You arrange any third-party account or publication service directly with a provider you choose." },
  { q: "What if I need a change?", a: "Tell us what you need through the contact page. We will confirm whether it falls within your written project scope or needs a separate quote." },
  { q: "Are the designs on this site real customer websites?", a: "No. They are sample designs with fictional content so you can choose a style. Your website will use your own business details, photos and text." },
];
