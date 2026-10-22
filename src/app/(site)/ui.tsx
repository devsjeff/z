import Link from "next/link";
import { ArrowRight, CheckCircle2, CircleDot, MessageCircle, Phone } from "lucide-react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { TemplateThumbnail } from "@/components/site-templates/template-thumbnail";
import type { SiteTemplate } from "@/lib/site-templates/types";
import { siteContact } from "./content";

export function Eyebrow({ children, center }: { children: React.ReactNode; center?: boolean }) {
  return (
    <p className={cn("flex items-center gap-3 text-xs font-bold tracking-[0.22em] text-primary uppercase", center && "justify-center")}>
      <span aria-hidden className="h-px w-8 bg-primary/60" />
      {children}
      {center && <span aria-hidden className="h-px w-8 bg-primary/60" />}
    </p>
  );
}

export function SectionHeading({
  eyebrow,
  title,
  text,
  align = "center",
}: {
  eyebrow: string;
  title: React.ReactNode;
  text?: React.ReactNode;
  align?: "center" | "left";
}) {
  return (
    <div className={cn("grid gap-3", align === "center" ? "mx-auto max-w-2xl text-center" : "max-w-xl")}>
      <Eyebrow center={align === "center"}>{eyebrow}</Eyebrow>
      <h2 className="text-3xl font-extrabold tracking-tight text-balance sm:text-4xl lg:text-[2.75rem] lg:leading-[1.1]">{title}</h2>
      {text && <p className="text-base text-pretty text-white/65 sm:text-lg">{text}</p>}
    </div>
  );
}

/** Highlight part of a heading in lime. */
export function Hl({ children }: { children: React.ReactNode }) {
  return <span className="bg-gradient-to-r from-[#c6f432] to-[#a3e635] bg-clip-text text-transparent">{children}</span>;
}

export function Section({ id, children, className, tone = "base" }: { id?: string; children: React.ReactNode; className?: string; tone?: "base" | "deep" | "glow" }) {
  return (
    <section
      id={id}
      className={cn(
        "site-section relative scroll-mt-20 overflow-hidden",
        tone === "deep" && "bg-[#0d0719]/70",
        tone === "glow" && "bg-gradient-to-b from-[#1a0f33] to-[#120a22]",
        className,
      )}
    >
      <div className="relative mx-auto grid max-w-6xl gap-12 px-4 py-20 sm:py-24">{children}</div>
    </section>
  );
}

/* ---------------------------- Device mockups ---------------------------- */

export function LaptopMockup({ template, className, url = "your-business.in" }: { template: SiteTemplate; className?: string; url?: string }) {
  return (
    <div className={cn("relative", className)}>
      <div className="rounded-t-2xl border border-white/15 bg-[#0b0614] p-2 shadow-2xl shadow-[#7c3aed]/25">
        <div className="mb-2 flex items-center gap-1.5 px-1">
          <span className="size-2 rounded-full bg-red-400/80" />
          <span className="size-2 rounded-full bg-amber-300/80" />
          <span className="size-2 rounded-full bg-emerald-400/80" />
          <span className="ml-2 truncate rounded bg-white/8 px-2 py-0.5 text-[10px] text-white/50">{url}</span>
        </div>
        <div className="overflow-hidden rounded-md">
          <TemplateThumbnail template={template} aspectRatio="16 / 10" />
        </div>
      </div>
      <div className="mx-auto h-3 w-[104%] -translate-x-[2%] rounded-b-xl bg-gradient-to-b from-[#3b3150] to-[#1c1331]" />
      <div className="mx-auto h-1.5 w-1/4 rounded-b-lg bg-[#2a2140]" />
    </div>
  );
}

export function PhoneMockup({ template, className }: { template: SiteTemplate; className?: string }) {
  return (
    <div className={cn("relative rounded-[2rem] border-4 border-[#2a2140] bg-[#0b0614] p-1.5 shadow-2xl shadow-black/50", className)}>
      <div aria-hidden className="absolute top-2.5 left-1/2 z-10 h-4 w-16 -translate-x-1/2 rounded-full bg-[#0b0614]" />
      <div className="overflow-hidden rounded-[1.5rem]">
        <TemplateThumbnail template={template} baseWidth={390} aspectRatio="9 / 19" />
      </div>
    </div>
  );
}

/** An illustration of the ZEP client portal (not a screenshot, no real data). */
export function PortalMockup({ className }: { className?: string }) {
  const stages = ["Requirements", "Design", "Development", "Review", "Live"];
  return (
    <div aria-hidden className={cn("overflow-hidden rounded-2xl border border-white/12 bg-[#140b26] shadow-2xl shadow-[#7c3aed]/25", className)}>
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
        <div className="flex items-center gap-2">
          <span className="flex size-6 items-center justify-center rounded-md bg-primary text-[10px] font-black text-primary-foreground">Z</span>
          <span className="text-xs font-semibold">Client portal</span>
        </div>
        <span className="rounded-full bg-emerald-400/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">● Online</span>
      </div>
      <div className="grid gap-3 p-4 sm:grid-cols-[120px_1fr]">
        <div className="hidden gap-1.5 text-[11px] text-white/55 sm:grid sm:content-start">
          {["Overview", "My projects", "Payments", "Support", "Account"].map((x, i) => (
            <span key={x} className={cn("rounded-md px-2 py-1.5", i === 1 && "bg-white/10 text-white")}>
              {x}
            </span>
          ))}
        </div>
        <div className="grid gap-3">
          <div className="rounded-xl border border-white/10 bg-white/5 p-3">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold">Your business website</p>
              <span className="rounded-full bg-[#8b5cf6]/25 px-2 py-0.5 text-[10px] text-[#d8ccff]">In development</span>
            </div>
            <div className="mt-3 h-2 rounded-full bg-white/10">
              <div className="h-2 w-[68%] rounded-full bg-gradient-to-r from-[#8b5cf6] to-[#c6f432]" />
            </div>
            <div className="mt-3 grid grid-cols-5 gap-1 text-center text-[9px] text-white/55">
              {stages.map((s, i) => (
                <span key={s} className="grid justify-items-center gap-1">
                  <CircleDot className={cn("size-3", i < 3 ? "text-primary" : "text-white/25")} />
                  {s}
                </span>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {[
              { k: "Progress", v: "68%" },
              { k: "Due in", v: "9 days" },
              { k: "Open tickets", v: "1" },
            ].map((s) => (
              <div key={s.k} className="rounded-xl border border-white/10 bg-white/5 p-2.5">
                <p className="text-[10px] text-white/50">{s.k}</p>
                <p className="text-sm font-bold">{s.v}</p>
              </div>
            ))}
          </div>
          <div className="grid gap-1.5 rounded-xl border border-white/10 bg-white/5 p-3 text-[11px]">
            {["Website details confirmed", "Preview link shared", "Project handover notes ready"].map((t) => (
              <p key={t} className="flex items-center gap-2 text-white/70">
                <CheckCircle2 className="size-3.5 text-primary" /> {t}
              </p>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------ Page parts ------------------------------ */

export function PageHero({ eyebrow, title, text, children }: { eyebrow: string; title: React.ReactNode; text: string; children?: React.ReactNode }) {
  return (
    <section className="relative overflow-hidden border-b border-white/10">
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <div className="absolute -top-40 left-1/2 size-[40rem] -translate-x-1/2 rounded-full bg-[#7c3aed]/25 blur-[120px]" />
        <div className="absolute inset-0 bg-[linear-gradient(to_right,rgba(255,255,255,0.04)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.04)_1px,transparent_1px)] bg-[size:56px_56px] [mask-image:radial-gradient(ellipse_at_top,black_30%,transparent_75%)]" />
      </div>
      <div className="relative mx-auto grid max-w-6xl gap-5 px-4 py-16 text-center sm:py-20">
        <Eyebrow center>{eyebrow}</Eyebrow>
        <h1 className="mx-auto max-w-3xl text-4xl font-extrabold tracking-tight text-balance sm:text-5xl lg:text-6xl">{title}</h1>
        <p className="mx-auto max-w-2xl text-lg text-pretty text-white/65">{text}</p>
        {children}
      </div>
    </section>
  );
}

export function CtaBand({ title = "Ready to grow your business online?", text = "Tell us what you need — it takes a minute and the quote is free." }: { title?: string; text?: string }) {
  const contact = siteContact();
  return (
    <section className="px-4 py-16">
      <div className="relative mx-auto grid max-w-6xl gap-6 overflow-hidden rounded-[2rem] border border-white/10 bg-gradient-to-br from-[#5b21b6] via-[#3b1d78] to-[#1c1331] p-8 sm:p-12 lg:grid-cols-[1.4fr_1fr] lg:items-center">
        <div aria-hidden className="absolute -top-20 -right-20 size-72 rounded-full bg-[#c6f432]/20 blur-[90px]" />
        <div className="relative grid gap-3">
          <h2 className="text-3xl font-extrabold tracking-tight text-balance sm:text-4xl">{title}</h2>
          <p className="text-white/75">{text}</p>
        </div>
        <div className="relative flex flex-wrap gap-3 lg:justify-end">
          <Button asChild size="lg" className="h-13 rounded-full px-7 text-base tracking-wide uppercase">
            <Link href="/contact">
              Get a free quote <ArrowRight />
            </Link>
          </Button>
          {contact.whatsappHref ? (
            <Button asChild size="lg" variant="outline" className="h-13 rounded-full border-white/30 bg-white/10 px-7 text-base text-white hover:bg-white/20 hover:text-white">
              <a href={contact.whatsappHref} target="_blank" rel="noopener noreferrer">
                <MessageCircle /> WhatsApp us
              </a>
            </Button>
          ) : contact.phoneHref ? (
            <Button asChild size="lg" variant="outline" className="h-13 rounded-full border-white/30 bg-white/10 px-7 text-base text-white hover:bg-white/20 hover:text-white">
              <a href={contact.phoneHref}>
                <Phone /> Call us
              </a>
            </Button>
          ) : (
            <Button asChild size="lg" variant="outline" className="h-13 rounded-full border-white/30 bg-white/10 px-7 text-base text-white hover:bg-white/20 hover:text-white">
              <Link href="/designs">See designs</Link>
            </Button>
          )}
        </div>
      </div>
    </section>
  );
}

/** Floating WhatsApp button (only when NEXT_PUBLIC_CONTACT_WHATSAPP is set) and a mobile quote bar. */
export function FloatingActions() {
  const { whatsappHref } = siteContact();
  return (
    <>
      {whatsappHref && (
        <a
          href={whatsappHref}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Chat with ZEP on WhatsApp"
          className="fixed right-4 bottom-20 z-40 flex size-14 items-center justify-center rounded-full bg-[#25d366] text-white shadow-xl shadow-black/40 transition hover:scale-105 sm:bottom-6"
        >
          <MessageCircle className="size-7" />
        </a>
      )}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-white/10 bg-[#120a22] p-3 sm:hidden">
        <Button asChild className="h-12 w-full rounded-full text-base tracking-wide uppercase">
          <Link href="/contact">Get a free quote</Link>
        </Button>
      </div>
    </>
  );
}
