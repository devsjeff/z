import Link from "next/link";
import { LogIn, Mail, MapPin, Menu, MessageCircle, Phone, X } from "lucide-react";
import { ZepLogo } from "@/components/brand/zep-logo";
import { Button } from "@/components/ui/button";
import { COMPANY, SERVICES, siteContact } from "./content";

const LINKS = [
  { href: "/", label: "Home" },
  { href: "/about", label: "About" },
  { href: "/services", label: "Services" },
  { href: "/work", label: "Our work" },
  { href: "/designs", label: "Designs" },
  { href: "/pricing", label: "Pricing" },
  { href: "/support-centre", label: "Support" },
  { href: "/careers", label: "Jobs" },
  { href: "/contact", label: "Contact" },
];

const LEGAL = [
  { href: "/privacy", label: "Privacy policy" },
  { href: "/terms", label: "Terms & conditions" },
  { href: "/refund-policy", label: "Refunds & cancellations" },
  { href: "/services-overview", label: "Services overview (PDF)" },
  { href: "/sitemap.xml", label: "Sitemap" },
];

/** The seven links most visitors need, in the order they decide. Jobs and Login are quieter. */
const NAV = [
  { href: "/services", label: "Services" },
  { href: "/designs", label: "Designs" },
  { href: "/pricing", label: "Pricing" },
  { href: "/how-we-work", label: "How we work" },
  { href: "/about", label: "About" },
  { href: "/support-centre", label: "Support" },
  { href: "/contact", label: "Contact" },
];

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-white/[0.08] bg-[#120a22]/80 backdrop-blur-xl print:hidden">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-4 px-5 lg:gap-5">
        <Link href="/" aria-label={`${COMPANY.name} home`} className="shrink-0">
          <ZepLogo />
        </Link>
        <nav aria-label="Main" className="hidden items-center gap-0.5 text-sm whitespace-nowrap xl:flex">
          {NAV.map((l) => (
            <Link key={l.href} href={l.href} className="rounded-full px-3.5 py-2 font-medium text-white/70 transition-colors hover:bg-white/[0.07] hover:text-white">
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <Link href="/careers" className="hidden rounded-full px-3 py-2 text-sm font-medium text-white/60 transition-colors hover:text-white xl:block">
            Jobs
          </Link>
          <Button asChild variant="outline" className="h-10 rounded-full border-white/15 bg-white/[0.04] px-4 text-sm text-white hover:bg-white/10 hover:text-white">
            <Link href="/login/choose">
              <LogIn className="size-4" /> Login
            </Link>
          </Button>
          <Button asChild className="hidden h-10 rounded-full px-5 text-sm sm:inline-flex">
            <Link href="/contact">Get a free quote</Link>
          </Button>
          <details className="group relative xl:hidden">
            <summary className="flex size-10 cursor-pointer list-none items-center justify-center rounded-full border border-white/15 bg-white/[0.04] text-white marker:hidden" aria-label="Open or close menu">
              <Menu className="size-5 group-open:hidden" />
              <X className="hidden size-5 group-open:block" />
            </summary>
            <div className="absolute right-0 mt-2 grid w-64 gap-0.5 rounded-2xl border border-white/10 bg-[#1c1331]/95 p-2 shadow-2xl backdrop-blur-xl">
              {[...NAV, { href: "/careers", label: "Jobs" }].map((l) => (
                <Link key={l.href} href={l.href} className="rounded-xl px-3 py-2.5 text-sm text-white/85 hover:bg-white/10">
                  {l.label}
                </Link>
              ))}
            </div>
          </details>
        </div>
      </div>
    </header>
  );
}

export function SiteFooter() {
  const contact = siteContact();
  return (
    <footer className="border-t border-white/10 bg-[#0d0719] pb-20 sm:pb-0 print:hidden">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-14 sm:grid-cols-2 lg:grid-cols-[1.3fr_1fr_1.2fr_1.2fr]">
        <div className="grid content-start gap-4">
          <ZepLogo size="lg" />
          <p className="text-sm text-white/60">{COMPANY.description}</p>
          <p className="text-sm font-semibold text-primary">{COMPANY.tagline}</p>
        </div>
        <div className="grid content-start gap-2.5 text-sm">
          <p className="mb-1 font-semibold text-white">Quick links</p>
          {LINKS.slice(1).map((l) => (
            <Link key={l.href} href={l.href} className="text-white/60 hover:text-white">
              {l.label}
            </Link>
          ))}
          <Link href="/how-we-work" className="text-white/60 hover:text-white">
            How we work
          </Link>
          <Link href="/login/choose" className="text-white/60 hover:text-white">
            Client & team login
          </Link>
        </div>
        <div className="grid content-start gap-2.5 text-sm">
          <p className="mb-1 font-semibold text-white">Our services</p>
          {SERVICES.map((s) => (
            <Link key={s.slug} href={`/services#${s.slug}`} className="text-white/60 hover:text-white">
              {s.title}
            </Link>
          ))}
        </div>
        <div className="grid content-start gap-3 text-sm">
          <p className="mb-1 font-semibold text-white">Get in touch</p>
          {contact.phone && (
            <a href={contact.phoneHref} className="flex items-center gap-3 text-white/70 hover:text-white">
              <Phone className="size-4 text-primary" /> {contact.phone}
            </a>
          )}
          {contact.whatsappHref && (
            <a href={contact.whatsappHref} target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 text-white/70 hover:text-white">
              <MessageCircle className="size-4 text-primary" /> WhatsApp us
            </a>
          )}
          {contact.email && (
            <a href={`mailto:${contact.email}`} className="flex items-center gap-3 text-white/70 hover:text-white">
              <Mail className="size-4 text-primary" /> {contact.email}
            </a>
          )}
          {contact.address && (
            <p className="flex items-start gap-3 text-white/70">
              <MapPin className="mt-0.5 size-4 shrink-0 text-primary" /> {contact.address}
            </p>
          )}
          <p className="text-white/60">Tell us about your business and we will call you back with next steps.</p>
          <Link href="/contact" className="font-semibold text-primary hover:underline">
            Get a free quote →
          </Link>
        </div>
      </div>
      <div className="border-t border-white/10">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-5 text-xs text-white/45">
          <p>
            © {new Date().getFullYear()} {COMPANY.name}. All rights reserved.
          </p>
          <nav aria-label="Legal" className="flex flex-wrap gap-x-4 gap-y-2">
            {LEGAL.map((l) => (
              <Link key={l.href} href={l.href} className="hover:text-white">
                {l.label}
              </Link>
            ))}
          </nav>
        </div>
      </div>
    </footer>
  );
}
