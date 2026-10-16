import {
  Briefcase,
  Building2,
  Camera,
  Car,
  ChefHat,
  Code2,
  Dumbbell,
  GraduationCap,
  Hotel,
  LifeBuoy,
  type LucideIcon,
  Paintbrush,
  PartyPopper,
  ShoppingBag,
  Sofa,
  Scissors,
  Stethoscope,
  Store,
  UtensilsCrossed,
  Wrench,
  MonitorSmartphone,
} from "lucide-react";
import type { BusinessCategory } from "@/lib/domain/page-templates";
import type { LeadService } from "@/lib/domain/leads";

export const CATEGORY_ICON: Partial<Record<BusinessCategory, LucideIcon>> & Record<string, LucideIcon | undefined> = {
  gym_fitness: Dumbbell,
  restaurant: UtensilsCrossed,
  hospital_clinic: Stethoscope,
  catering: ChefHat,
  salon_spa: Scissors,
  coaching_education: GraduationCap,
  hotel_travel: Hotel,
  retail_shop: Store,
  home_services: Wrench,
  real_estate: Building2,
  photography: Camera,
  automobile: Car,
  interior_design: Sofa,
  event_planner: PartyPopper,
};

export function categoryIcon(category: string): LucideIcon {
  return CATEGORY_ICON[category] ?? Briefcase;
}

export const SERVICES: { id: LeadService; title: string; text: string; icon: LucideIcon; points: string[] }[] = [
  {
    id: "website",
    title: "Business websites",
    text: "A fast, mobile-first website that tells customers who you are and makes it easy to call, WhatsApp or visit.",
    icon: MonitorSmartphone,
    points: ["Click-to-call & WhatsApp", "Google Maps directions", "English + Hindi content"],
  },
  {
    id: "ecommerce",
    title: "Online stores",
    text: "Sell products online with a catalogue, cart and secure UPI / card payments, managed from a simple dashboard.",
    icon: ShoppingBag,
    points: ["UPI, cards & net banking", "Order & stock tracking", "Offers and coupons"],
  },
  {
    id: "custom_software",
    title: "Custom business software",
    text: "Booking systems, billing, CRM and staff portals built around how your business actually works.",
    icon: Code2,
    points: ["Bookings & appointments", "Invoices and reports", "Role-based staff access"],
  },
  {
    id: "redesign",
    title: "Website redesign",
    text: "Turn an old or slow website into a modern one that loads quickly and brings in more enquiries.",
    icon: Paintbrush,
    points: ["Modern, clean design", "Faster loading", "Content carried over"],
  },
  {
    id: "maintenance",
    title: "Maintenance & support",
    text: "Updates, fixes, backups and small changes handled by our team, with a ticket you can track online.",
    icon: LifeBuoy,
    points: ["Bug fixes and updates", "Remote support sessions", "Track every request"],
  },
  {
    id: "other",
    title: "Something else?",
    text: "Landing pages, Google Business Profile setup, domain and email help — tell us what you need.",
    icon: Briefcase,
    points: ["Landing pages", "Domain & email setup", "Google Business Profile"],
  },
];

export const STEPS = [
  { title: "Tell us about your business", text: "Fill the free quote form or talk to our team. We understand your goals, pages and budget." },
  { title: "Pick a design", text: "Choose from ready designs for your industry or ask for a fully custom look. See it live before you decide." },
  { title: "We build, you track", text: "Our developers build your site. You follow progress, preview links and payments in your client portal." },
  { title: "Launch & support", text: "We go live on your domain and stay with you for updates, fixes and remote help." },
];

export const FAQS = [
  {
    q: "How long does a website take?",
    a: "Most business websites go live in 2–4 weeks after we receive your content. Online stores and custom software depend on the features you need — we share a clear timeline before starting.",
  },
  {
    q: "How much does a website cost?",
    a: "It depends on the number of pages and features. Fill the free quote form and we will call you with a clear price in rupees — no hidden charges.",
  },
  {
    q: "Can I see my website before it goes live?",
    a: "Yes. You get a private preview link and a client portal where you can follow progress, comment and raise changes.",
  },
  {
    q: "How do I pay?",
    a: "Through secure payment links (UPI, cards, net banking). Every payment and receipt is visible in your client portal.",
  },
  {
    q: "What if something breaks after launch?",
    a: "Raise a support ticket from your client portal — report a bug, ask a question or request a remote support session — and track it until it is fixed.",
  },
  {
    q: "Are the designs on this site real customer websites?",
    a: "No. They are sample designs with fictional content so you can choose a style. Your website will use your own business details, photos and text.",
  },
];
