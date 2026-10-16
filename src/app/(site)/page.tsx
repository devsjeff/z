import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  BadgeIndianRupee,
  Bug,
  CheckCircle2,
  ChevronDown,
  Eye,
  Headset,
  Languages,
  MapPin,
  MessageCircle,
  ShieldCheck,
  Smartphone,
  Sparkles,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { ScaledPreview } from "@/components/site-templates/scaled-preview";
import { CATEGORY_LABELS } from "@/lib/domain/page-templates";
import { SITE_TEMPLATES, TEMPLATE_CATEGORIES } from "@/lib/site-templates/catalog";
import { QuoteForm } from "./quote-form";
import { categoryIcon, FAQS, SERVICES, STEPS } from "./site-data";

export const metadata: Metadata = {
  title: "ZEP Tech Solution — Websites & software for growing businesses",
  description:
    "ZEP builds mobile-first websites, online stores and custom business software for local businesses in India. See sample designs and get a free quote.",
};

function SectionHeading({ eyebrow, title, text }: { eyebrow: string; title: React.ReactNode; text?: string }) {
  return (
    <div className="mx-auto grid max-w-2xl gap-3 text-center">
      <p className="text-xs font-bold tracking-[0.2em] text-primary uppercase">{eyebrow}</p>
      <h2 className="text-3xl font-extrabold tracking-tight text-balance sm:text-4xl">{title}</h2>
      {text && <p className="text-base text-pretty text-white/65">{text}</p>}
    </div>
  );
}

export default function HomePage() {
  const showcase = TEMPLATE_CATEGORIES.map((c) => SITE_TEMPLATES.find((t) => t.category === c)).filter((t) => t !== undefined).slice(0, 6);
  const heroTemplate = showcase[1] ?? SITE_TEMPLATES[0];
  const designs = SITE_TEMPLATES.map((t) => ({ id: t.id, name: `${t.name} — ${CATEGORY_LABELS[t.category]}` }));

  return (
    <>
      {/* Hero */}
      <section className="relative overflow-hidden">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute -top-40 left-1/2 size-[46rem] -translate-x-1/2 rounded-full bg-[#7c3aed]/30 blur-[120px]" />
          <div className="absolute top-40 -right-40 size-96 rounded-full bg-[#c6f432]/10 blur-[100px]" />
          <div className="absolute inset-0 bg-[linear-gradient(to_right,rgba(255,255,255,0.04)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.04)_1px,transparent_1px)] bg-[size:56px_56px] [mask-image:radial-gradient(ellipse_at_top,black_30%,transparent_75%)]" />
        </div>
        <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-4 pt-16 pb-20 lg:grid-cols-[1.05fr_1fr] lg:pt-24">
          <div className="grid gap-6">
            <p className="inline-flex w-fit items-center gap-2 rounded-full border border-white/15 bg-white/5 px-4 py-1.5 text-xs font-semibold text-white/80">
              <Sparkles className="size-3.5 text-primary" /> Web & software studio for Indian businesses
            </p>
            <h1 className="text-4xl leading-[1.05] font-extrabold tracking-tight text-balance sm:text-6xl">
              Websites that bring you <span className="text-primary">more customers.</span>
            </h1>
            <p className="max-w-xl text-lg text-pretty text-white/70">
              ZEP designs and builds fast, mobile-first websites, online stores and business software — with WhatsApp, calls, maps and UPI payments
              built in. Track every step in your own client portal.
            </p>
            <div className="flex flex-wrap gap-3">
              <Button asChild size="lg" className="h-13 rounded-full px-7 text-base tracking-wide uppercase">
                <Link href="#quote">
                  Get a free quote <ArrowRight />
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline" className="h-13 rounded-full border-white/20 bg-white/5 px-7 text-base text-white hover:bg-white/10 hover:text-white">
                <Link href="/designs">
                  <Eye /> See website designs
                </Link>
              </Button>
            </div>
            <ul className="grid gap-3 pt-2 text-sm text-white/75 sm:grid-cols-2">
              {[
                { icon: Smartphone, text: "Mobile-first and fast" },
                { icon: Languages, text: "English + Hindi content" },
                { icon: MessageCircle, text: "WhatsApp & click-to-call" },
                { icon: BadgeIndianRupee, text: "UPI & card payments" },
              ].map(({ icon: Icon, text }) => (
                <li key={text} className="flex items-center gap-2.5">
                  <span className="flex size-8 items-center justify-center rounded-lg bg-white/8 text-primary">
                    <Icon className="size-4" />
                  </span>
                  {text}
                </li>
              ))}
            </ul>
          </div>
          {heroTemplate && (
            <div className="relative">
              <div className="overflow-hidden rounded-2xl border border-white/15 bg-[#1c1331] shadow-2xl shadow-[#7c3aed]/30">
                <div className="flex items-center gap-1.5 border-b border-white/10 px-4 py-3">
                  <span className="size-2.5 rounded-full bg-red-400/80" />
                  <span className="size-2.5 rounded-full bg-amber-300/80" />
                  <span className="size-2.5 rounded-full bg-emerald-400/80" />
                  <span className="ml-3 truncate rounded-md bg-white/8 px-3 py-1 text-xs text-white/50">your-business.in</span>
                </div>
                <ScaledPreview template={heroTemplate} aspectRatio="4 / 3" />
              </div>
              <div className="absolute -bottom-6 -left-4 hidden items-center gap-3 rounded-2xl border border-white/10 bg-[#1c1331]/95 px-4 py-3 shadow-xl backdrop-blur sm:flex">
                <span className="flex size-10 items-center justify-center rounded-xl bg-primary text-primary-foreground">
                  <CheckCircle2 className="size-5" />
                </span>
                <div className="text-sm">
                  <p className="font-semibold">Live progress tracking</p>
                  <p className="text-white/55">Know exactly where your project is</p>
                </div>
              </div>
              <p className="absolute -top-3 right-4 rounded-full bg-[#8b5cf6] px-3 py-1 text-xs font-semibold shadow-lg">Sample design</p>
            </div>
          )}
        </div>
      </section>

      {/* Industries */}
      <section aria-labelledby="industries" className="border-y border-white/10 bg-[#0d0719]/60">
        <div className="mx-auto grid max-w-6xl gap-6 px-4 py-12">
          <p id="industries" className="text-center text-sm font-semibold text-white/60">
            Ready-made designs for {TEMPLATE_CATEGORIES.length} types of business
          </p>
          <ul className="flex flex-wrap justify-center gap-2.5">
            {TEMPLATE_CATEGORIES.map((c) => {
              const Icon = categoryIcon(c);
              return (
                <li key={c}>
                  <Link
                    href={`/designs?category=${c}`}
                    className="flex items-center gap-2 rounded-full border border-white/12 bg-white/5 px-4 py-2 text-sm text-white/80 transition hover:border-primary/60 hover:bg-primary/10 hover:text-white"
                  >
                    <Icon className="size-4 text-primary" />
                    {CATEGORY_LABELS[c]}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      {/* Services */}
      <section id="services" className="scroll-mt-20">
        <div className="mx-auto grid max-w-6xl gap-12 px-4 py-20">
          <SectionHeading eyebrow="What we do" title="Everything your business needs online" text="From a simple business website to custom software — designed, built and supported by one team." />
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {SERVICES.map(({ id, title, text, icon: Icon, points }) => (
              <article
                key={id}
                className="group relative grid content-start gap-4 rounded-3xl border border-white/10 bg-gradient-to-b from-[#1c1331] to-[#160e29] p-6 transition hover:-translate-y-1 hover:border-[#8b5cf6]/60 hover:shadow-2xl hover:shadow-[#7c3aed]/20"
              >
                <span className="flex size-12 items-center justify-center rounded-2xl bg-[#8b5cf6]/20 text-[#c4b5fd] transition group-hover:bg-primary group-hover:text-primary-foreground">
                  <Icon className="size-6" />
                </span>
                <h3 className="text-xl font-bold">{title}</h3>
                <p className="text-sm text-white/65">{text}</p>
                <ul className="grid gap-1.5 text-sm text-white/75">
                  {points.map((p) => (
                    <li key={p} className="flex items-center gap-2">
                      <CheckCircle2 className="size-4 text-primary" /> {p}
                    </li>
                  ))}
                </ul>
                <Link href={`/?service=${id}#quote`} className="mt-1 inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline">
                  Ask for a quote <ArrowRight className="size-4" />
                </Link>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* Design showcase */}
      <section id="designs" className="scroll-mt-20 bg-[#0d0719]/60">
        <div className="mx-auto grid max-w-6xl gap-12 px-4 py-20">
          <SectionHeading
            eyebrow="Website designs"
            title={
              <>
                Pick a design. <span className="text-primary">We make it yours.</span>
              </>
            }
            text={`${SITE_TEMPLATES.length} ready designs across ${TEMPLATE_CATEGORIES.length} industries. Open any live demo, then tell us which one you like.`}
          />
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {showcase.map((t) => (
              <article key={t.id} className="group overflow-hidden rounded-3xl border border-white/10 bg-[#1c1331] transition hover:border-[#8b5cf6]/60">
                <div className="overflow-hidden">
                  <div className="transition duration-500 group-hover:scale-[1.03]">
                    <ScaledPreview template={t} />
                  </div>
                </div>
                <div className="grid gap-3 p-5">
                  <div>
                    <p className="text-xs font-semibold text-primary">{CATEGORY_LABELS[t.category]}</p>
                    <h3 className="text-lg font-bold">{t.name}</h3>
                    <p className="line-clamp-2 text-sm text-white/60">{t.style}</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button asChild size="sm" variant="outline" className="rounded-full border-white/20 bg-transparent text-white hover:bg-white/10 hover:text-white">
                      <Link href={`/demo/${t.slug}`} target="_blank">
                        <Eye /> Live demo
                      </Link>
                    </Button>
                    <Button asChild size="sm" className="rounded-full">
                      <Link href={`/?design=${t.id}&category=${t.category}#quote`}>I like this</Link>
                    </Button>
                  </div>
                </div>
              </article>
            ))}
          </div>
          <div className="flex justify-center">
            <Button asChild size="lg" variant="outline" className="h-12 rounded-full border-white/20 bg-white/5 px-7 text-white hover:bg-white/10 hover:text-white">
              <Link href="/designs">
                Browse all {SITE_TEMPLATES.length} designs <ArrowRight />
              </Link>
            </Button>
          </div>
        </div>
      </section>

      {/* How we work */}
      <section id="how" className="scroll-mt-20">
        <div className="mx-auto grid max-w-6xl gap-12 px-4 py-20">
          <SectionHeading eyebrow="How we work" title="Simple, clear and on time" text="You always know what is happening and what comes next." />
          <ol className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((s, i) => (
              <li key={s.title} className="relative grid content-start gap-3 rounded-3xl border border-white/10 bg-[#1c1331] p-6">
                <span className="text-5xl font-black text-white/10">{String(i + 1).padStart(2, "0")}</span>
                <h3 className="text-lg font-bold">{s.title}</h3>
                <p className="text-sm text-white/65">{s.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Client portal & support */}
      <section className="bg-[#0d0719]/60">
        <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 py-20 lg:grid-cols-2">
          <div className="grid gap-5">
            <p className="text-xs font-bold tracking-[0.2em] text-primary uppercase">For our clients</p>
            <h2 className="text-3xl font-extrabold tracking-tight sm:text-4xl">Your own client portal — from day one</h2>
            <p className="text-white/65">Every ZEP client gets a private login to follow their project and get help, without chasing anyone on the phone.</p>
            <div className="flex flex-wrap gap-3">
              <Button asChild className="rounded-full">
                <Link href="/login">Client login</Link>
              </Button>
              <Button asChild variant="outline" className="rounded-full border-white/20 bg-transparent text-white hover:bg-white/10 hover:text-white">
                <Link href="/support-centre">Support centre</Link>
              </Button>
            </div>
          </div>
          <ul className="grid gap-4 sm:grid-cols-2">
            {[
              { icon: Eye, title: "Track progress", text: "See the current stage, pages, deadline and preview link." },
              { icon: Bug, title: "Report bugs", text: "Raise an issue with details and follow it until it is fixed." },
              { icon: Headset, title: "Remote support", text: "Request a screen-share session with our team." },
              { icon: ShieldCheck, title: "Secure payments", text: "Pay invoices online and see every receipt in one place." },
            ].map(({ icon: Icon, title, text }) => (
              <li key={title} className="grid gap-2 rounded-2xl border border-white/10 bg-[#1c1331] p-5">
                <Icon className="size-6 text-primary" />
                <p className="font-bold">{title}</p>
                <p className="text-sm text-white/60">{text}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="scroll-mt-20">
        <div className="mx-auto grid max-w-3xl gap-10 px-4 py-20">
          <SectionHeading eyebrow="FAQ" title="Questions we hear often" />
          <div className="grid gap-3">
            {FAQS.map((f) => (
              <details key={f.q} className="group rounded-2xl border border-white/10 bg-[#1c1331] px-5 open:border-[#8b5cf6]/50">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 font-semibold marker:hidden">
                  {f.q}
                  <ChevronDown className="size-5 shrink-0 text-white/50 transition group-open:rotate-180" />
                </summary>
                <p className="pb-5 text-sm text-white/65">{f.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* Quote */}
      <section id="quote" className="relative scroll-mt-20 overflow-hidden bg-gradient-to-b from-[#1a0f33] to-[#120a22]">
        <div aria-hidden className="pointer-events-none absolute -bottom-40 left-1/2 size-[40rem] -translate-x-1/2 rounded-full bg-[#7c3aed]/25 blur-[120px]" />
        <div className="relative mx-auto grid max-w-6xl gap-10 px-4 py-20 lg:grid-cols-[0.8fr_1.2fr]">
          <div className="grid content-start gap-5">
            <p className="text-xs font-bold tracking-[0.2em] text-primary uppercase">Free quote</p>
            <h2 className="text-3xl font-extrabold tracking-tight sm:text-4xl">Tell us about your business</h2>
            <p className="text-white/65">Share a few details and our team will call you with ideas, a timeline and a clear price. It takes about a minute.</p>
            <ul className="grid gap-3 text-sm text-white/80">
              {["No obligation — the quote is free", "Clear pricing in rupees", "Talk in English or Hindi"].map((t) => (
                <li key={t} className="flex items-center gap-2.5">
                  <CheckCircle2 className="size-5 text-primary" /> {t}
                </li>
              ))}
              <li className="flex items-center gap-2.5">
                <MapPin className="size-5 text-primary" /> Serving businesses across India
              </li>
            </ul>
          </div>
          <Suspense fallback={<div className="h-[640px] animate-pulse rounded-3xl border border-white/10 bg-[#1c1331]" />}>
            <QuoteForm designs={designs} />
          </Suspense>
        </div>
      </section>
    </>
  );
}
