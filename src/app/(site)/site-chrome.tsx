import Link from "next/link";
import { Menu } from "lucide-react";
import { ZepLogo } from "@/components/brand/zep-logo";
import { Button } from "@/components/ui/button";

const LINKS = [
  { href: "/#services", label: "Services" },
  { href: "/designs", label: "Designs" },
  { href: "/#how", label: "How we work" },
  { href: "/support-centre", label: "Support" },
  { href: "/#faq", label: "FAQ" },
];

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-[#120a22]/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-6 px-4">
        <Link href="/" aria-label="ZEP Tech Solution home">
          <ZepLogo />
        </Link>
        <nav aria-label="Main" className="ml-auto hidden items-center gap-6 text-sm text-white/75 lg:flex">
          {LINKS.map((l) => (
            <Link key={l.href} href={l.href} className="transition-colors hover:text-white">
              {l.label}
            </Link>
          ))}
          <Link href="/login" className="transition-colors hover:text-white">
            Login
          </Link>
        </nav>
        <Button asChild className="ml-auto hidden h-11 rounded-full px-6 text-sm tracking-wide uppercase sm:inline-flex lg:ml-0">
          <Link href="/#quote">Get a free quote</Link>
        </Button>
        <details className="group relative ml-auto sm:ml-0 lg:hidden">
          <summary className="flex size-11 cursor-pointer list-none items-center justify-center rounded-xl border border-white/15 text-white marker:hidden" aria-label="Menu">
            <Menu className="size-5" />
          </summary>
          <div className="absolute right-0 mt-2 grid w-56 gap-1 rounded-2xl border border-white/10 bg-[#1c1331] p-2 shadow-2xl">
            {[...LINKS, { href: "/login", label: "Login" }, { href: "/#quote", label: "Get a free quote" }].map((l) => (
              <Link key={l.href} href={l.href} className="rounded-xl px-3 py-2.5 text-sm text-white/85 hover:bg-white/10">
                {l.label}
              </Link>
            ))}
          </div>
        </details>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="border-t border-white/10 bg-[#0d0719]">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-12 sm:grid-cols-2 lg:grid-cols-4">
        <div className="grid content-start gap-3">
          <ZepLogo />
          <p className="text-sm text-white/60">Websites, online stores and business software for growing local businesses across India.</p>
        </div>
        <div className="grid content-start gap-2 text-sm">
          <p className="font-semibold text-white">Explore</p>
          <Link href="/#services" className="text-white/60 hover:text-white">Services</Link>
          <Link href="/designs" className="text-white/60 hover:text-white">Website designs</Link>
          <Link href="/#how" className="text-white/60 hover:text-white">How we work</Link>
        </div>
        <div className="grid content-start gap-2 text-sm">
          <p className="font-semibold text-white">Customers</p>
          <Link href="/login" className="text-white/60 hover:text-white">Client login</Link>
          <Link href="/support-centre" className="text-white/60 hover:text-white">Support centre</Link>
          <Link href="/#faq" className="text-white/60 hover:text-white">FAQ</Link>
        </div>
        <div className="grid content-start gap-2 text-sm">
          <p className="font-semibold text-white">Start a project</p>
          <p className="text-white/60">Tell us about your business and we will call you back with next steps.</p>
          <Link href="/#quote" className="font-semibold text-primary hover:underline">
            Get a free quote →
          </Link>
        </div>
      </div>
      <p className="border-t border-white/10 px-4 py-5 text-center text-xs text-white/45">
        © {new Date().getFullYear()} ZEP Tech Solution. Team login: <Link href="/login" className="underline">portal</Link>.
      </p>
    </footer>
  );
}
