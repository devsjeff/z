import { Suspense } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, CheckCircle2, ChevronDown, Download, Eye, FileText, Mail, MapPin, MessageCircle, Phone } from "lucide-react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { ScaledPreview } from "@/components/site-templates/scaled-preview";
import { CATEGORY_LABELS } from "@/lib/domain/page-templates";
import { SITE_TEMPLATES, TEMPLATE_CATEGORIES } from "@/lib/site-templates/catalog";
import { ABOUT_IMAGES, FACTS, FACTS_NOTE, FAQS, PACKAGES, PROCESS, SERVICES, siteContact, SUPPORT_OPTIONS, TEAM, TECH, WHY_US } from "./content";
import { QuoteForm } from "./quote-form";
import { categoryIcon } from "./site-data";
import { Eyebrow, Hl, LaptopMockup, PortalMockup, Section, SectionHeading } from "./ui";

const outlineBtn = "rounded-full border-white/20 bg-white/5 text-white hover:bg-white/10 hover:text-white";

export function IndustriesStrip() {
  return (
    <section aria-labelledby="industries" className="border-y border-white/10 bg-[#0d0719]/60">
      <div className="mx-auto grid max-w-6xl gap-6 px-4 py-10">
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
  );
}

export function FactsStrip() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-12">
      <dl className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {FACTS.map((f) => (
          <div key={f.label} className="rounded-3xl border border-white/10 bg-gradient-to-b from-[#1c1331] to-[#160e29] p-6 text-center">
            <dt className="sr-only">{f.label}</dt>
            <dd className="grid gap-1">
              <span className="text-4xl font-black text-primary sm:text-5xl">{f.value}</span>
              <span className="text-sm text-white/65">{f.label}</span>
            </dd>
          </div>
        ))}
      </dl>
      <p className="mt-3 text-center text-xs text-white/40">{FACTS_NOTE}</p>
    </div>
  );
}

export function AboutSection({ more = true }: { more?: boolean }) {
  return (
    <Section id="about">
      <div className="grid items-center gap-12 lg:grid-cols-2">
        <div className="grid gap-5">
          <Eyebrow>About us</Eyebrow>
          <h2 className="text-3xl font-extrabold tracking-tight text-balance sm:text-5xl">
            Your growth partner in the <Hl>digital era</Hl>
          </h2>
          <p className="text-lg text-white/70">
            ZEP Tech Solution is a team of designers, developers and digital specialists who help local businesses look professional online and win more customers.
          </p>
          <p className="text-white/60">
            We combine strategy, design and technology — and we keep it simple. You always know what we are building, when it will be ready and what it costs.
          </p>
          <ul className="grid gap-2 text-sm text-white/80 sm:grid-cols-2">
            {["One team from idea to launch", "Transparent pricing in ₹", "Your own client portal", "Support after launch"].map((t) => (
              <li key={t} className="flex items-center gap-2">
                <CheckCircle2 className="size-4 text-primary" /> {t}
              </li>
            ))}
          </ul>
          {more && (
            <Button asChild size="lg" className="w-fit rounded-full px-7">
              <Link href="/about">
                Learn more about us <ArrowRight />
              </Link>
            </Button>
          )}
        </div>
        <div className="relative">
          <div className="absolute -inset-4 -z-10 rounded-[2rem] bg-gradient-to-br from-[#7c3aed]/40 to-[#c6f432]/10 blur-2xl" />
          <Image src={ABOUT_IMAGES.team} alt="The ZEP team at work" width={1200} height={800} unoptimized className="w-full rounded-3xl border border-white/10 object-cover" />
          <div className="absolute -bottom-6 left-6 rounded-2xl border border-white/10 bg-[#1c1331]/95 px-5 py-4 shadow-xl backdrop-blur">
            <p className="text-sm font-bold text-primary">Client portal from day one</p>
            <p className="text-xs text-white/65">Track every step of your project</p>
          </div>
        </div>
      </div>
    </Section>
  );
}

export function ServicesGrid({ limit }: { limit?: number }) {
  const items = limit ? SERVICES.slice(0, limit) : SERVICES;
  return (
    <Section id="services" tone="deep">
      <SectionHeading
        eyebrow="What we do"
        title={
          <>
            Everything you need to <Hl>grow digitally</Hl>
          </>
        }
        text="From your first website to apps, SEO and automation — designed, built and supported by one team."
      />
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {items.map(({ slug, lead, title, short, icon: Icon, points }) => (
          <article
            key={slug}
            id={slug}
            className="group relative grid scroll-mt-24 content-start gap-4 rounded-3xl border border-white/10 bg-gradient-to-b from-[#1c1331] to-[#160e29] p-6 transition hover:-translate-y-1 hover:border-[#8b5cf6]/60 hover:shadow-2xl hover:shadow-[#7c3aed]/20"
          >
            <span className="flex size-12 items-center justify-center rounded-2xl bg-[#8b5cf6]/20 text-[#c4b5fd] transition group-hover:bg-primary group-hover:text-primary-foreground">
              <Icon className="size-6" />
            </span>
            <h3 className="text-xl font-bold">{title}</h3>
            <p className="text-sm text-white/65">{short}</p>
            <ul className="grid gap-1.5 text-sm text-white/75">
              {points.map((p) => (
                <li key={p} className="flex items-center gap-2">
                  <CheckCircle2 className="size-4 text-primary" /> {p}
                </li>
              ))}
            </ul>
            <div className="mt-1 flex flex-wrap gap-4 text-sm font-semibold">
              <Link href={`/services#${slug}`} className="text-white/80 hover:text-white hover:underline">
                Details
              </Link>
              <Link href={`/contact?service=${lead}`} className="inline-flex items-center gap-1.5 text-primary hover:underline">
                Get a quote <ArrowRight className="size-4" />
              </Link>
            </div>
          </article>
        ))}
      </div>
      {limit && (
        <div className="flex justify-center">
          <Button asChild size="lg" variant="outline" className={cn(outlineBtn, "h-12 px-7")}>
            <Link href="/services">
              All services <ArrowRight />
            </Link>
          </Button>
        </div>
      )}
    </Section>
  );
}

const PROJECT_PICKS = ["realestate-premium", "clinic-modern", "cafe-casual", "interior-luxury"];

export function ProjectsSection() {
  const picks = PROJECT_PICKS.map((id) => SITE_TEMPLATES.find((t) => t.id === id)).filter((t) => t !== undefined);
  const list = picks.length >= 4 ? picks : SITE_TEMPLATES.slice(0, 4);
  return (
    <Section id="work">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <SectionHeading
          align="left"
          eyebrow="Our work"
          title={
            <>
              Websites that create <Hl>impact</Hl>
            </>
          }
          text="A look at the kind of websites we build. These are sample designs with fictional content."
        />
        <Button asChild variant="outline" className={outlineBtn}>
          <Link href="/work">
            View all work <ArrowRight />
          </Link>
        </Button>
      </div>
      <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
        {list.map((t) => (
          <article key={t.id} className="group grid gap-4">
            {/* Not wrapped in a link: the preview contains the sample site's own anchors. */}
            <div className="transition duration-500 group-hover:-translate-y-1.5">
              <LaptopMockup template={t} />
            </div>
            <div>
              <Link href={`/demo/${t.slug}`} target="_blank" className="font-bold hover:text-primary">
                {t.name.split(" — ")[0]}
              </Link>
              <p className="text-xs text-white/55">{CATEGORY_LABELS[t.category]} · Website development</p>
            </div>
          </article>
        ))}
      </div>
    </Section>
  );
}

export function ShowcaseSection() {
  const showcase = TEMPLATE_CATEGORIES.map((c) => SITE_TEMPLATES.find((t) => t.category === c))
    .filter((t) => t !== undefined)
    .slice(4, 10);
  return (
    <Section id="designs" tone="deep">
      <SectionHeading
        eyebrow="Website designs"
        title={
          <>
            Pick a design. <Hl>We make it yours.</Hl>
          </>
        }
        text={`${SITE_TEMPLATES.length} ready designs across ${TEMPLATE_CATEGORIES.length} industries. Open any live demo, then apply directly — no login needed.`}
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
                <Button asChild size="sm" variant="outline" className={cn(outlineBtn, "bg-transparent")}>
                  <Link href={`/demo/${t.slug}`} target="_blank">
                    <Eye /> Live demo
                  </Link>
                </Button>
                <Button asChild size="sm" className="rounded-full">
                  <Link href={`/contact?design=${t.id}&category=${t.category}`}>Apply with this design</Link>
                </Button>
              </div>
            </div>
          </article>
        ))}
      </div>
      <div className="flex justify-center">
        <Button asChild size="lg" variant="outline" className={cn(outlineBtn, "h-12 px-7")}>
          <Link href="/designs">
            Browse all {SITE_TEMPLATES.length} designs <ArrowRight />
          </Link>
        </Button>
      </div>
    </Section>
  );
}

export function ProcessSection() {
  return (
    <Section id="how">
      <SectionHeading
        eyebrow="How we work"
        title={
          <>
            A simple process. <Hl>Real results.</Hl>
          </>
        }
        text="A clear, collaborative process that turns your idea into a website your customers love."
      />
      <ol className="relative grid gap-5 sm:grid-cols-2 lg:grid-cols-5">
        <div aria-hidden className="absolute top-8 right-[10%] left-[10%] hidden h-px bg-gradient-to-r from-transparent via-[#8b5cf6]/60 to-transparent lg:block" />
        {PROCESS.map(({ title, text, icon: Icon }, i) => (
          <li key={title} className="relative grid content-start justify-items-center gap-3 rounded-3xl border border-white/10 bg-[#1c1331] p-6 text-center">
            <span className="relative flex size-16 items-center justify-center rounded-2xl bg-gradient-to-br from-[#8b5cf6] to-[#5b21b6] shadow-lg shadow-[#7c3aed]/40">
              <Icon className="size-7" />
              <span className="absolute -top-2 -right-2 flex size-7 items-center justify-center rounded-full bg-primary text-xs font-black text-primary-foreground">
                {String(i + 1).padStart(2, "0")}
              </span>
            </span>
            <h3 className="font-bold">{title}</h3>
            <p className="text-sm text-white/60">{text}</p>
          </li>
        ))}
      </ol>
    </Section>
  );
}

export function WhyUsSection() {
  return (
    <Section id="why" tone="deep">
      <div className="grid items-start gap-12 lg:grid-cols-[0.9fr_1.1fr]">
        <div className="grid gap-6 lg:sticky lg:top-24">
          <SectionHeading
            align="left"
            eyebrow="Why ZEP"
            title={
              <>
                Why businesses <Hl>choose ZEP</Hl>
              </>
            }
            text="We don't just deliver a website and disappear. We become your long-term technology partner."
          />
          <Image src={ABOUT_IMAGES.strategy} alt="ZEP strategy session" width={1200} height={800} unoptimized className="w-full rounded-3xl border border-white/10" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {WHY_US.map(({ title, text, icon: Icon }) => (
            <div key={title} className="grid content-start gap-3 rounded-3xl border border-white/10 bg-[#1c1331] p-6 transition hover:border-[#8b5cf6]/50">
              <span className="flex size-11 items-center justify-center rounded-xl bg-primary/15 text-primary">
                <Icon className="size-5" />
              </span>
              <h3 className="font-bold">{title}</h3>
              <p className="text-sm text-white/60">{text}</p>
            </div>
          ))}
        </div>
      </div>
    </Section>
  );
}

export function PortalSection() {
  return (
    <Section id="portal" tone="glow">
      <div className="grid items-center gap-12 lg:grid-cols-2">
        <div className="grid gap-5">
          <Eyebrow>Client portal app</Eyebrow>
          <h2 className="text-3xl font-extrabold tracking-tight text-balance sm:text-5xl">
            Track your project <Hl>live</Hl>, from any device
          </h2>
          <p className="text-white/65">
            Every ZEP client gets a private login. See the current stage and deadline, open preview links, pay invoices and raise support requests — without chasing anyone on the phone.
          </p>
          <ul className="grid gap-3 sm:grid-cols-2">
            {["Live progress & timeline", "Preview and live links", "Secure online payments", "Bug reports & questions", "Remote support requests", "Notifications on every update"].map((t) => (
              <li key={t} className="flex items-center gap-2 text-sm text-white/80">
                <CheckCircle2 className="size-4 text-primary" /> {t}
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap gap-3">
            <Button asChild className="rounded-full">
              <Link href="/login">Client login</Link>
            </Button>
            <Button asChild variant="outline" className={cn(outlineBtn, "bg-transparent")}>
              <Link href="/support-centre">How support works</Link>
            </Button>
          </div>
        </div>
        <div className="relative">
          <div aria-hidden className="absolute -inset-6 -z-10 rounded-[2.5rem] bg-[#7c3aed]/25 blur-3xl" />
          <PortalMockup />
        </div>
      </div>
    </Section>
  );
}

export function PackagesSection() {
  return (
    <Section id="packages">
      <SectionHeading
        eyebrow="Packages"
        title={
          <>
            A plan for every <Hl>stage of growth</Hl>
          </>
        }
        text="Choose Basic, Standard, Premium or Custom with your designer. You receive a written rupee quote before payment, and your selected tier is recorded in your customer portal."
      />
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {PACKAGES.map((p) => (
          <article
            key={p.name}
            className={cn(
              "relative grid content-start gap-4 rounded-3xl border p-6",
              p.name === "Premium" && "lg:z-10 lg:scale-[1.04] lg:shadow-2xl",
              p.featured ? "border-primary bg-gradient-to-b from-[#2a1a4d] to-[#1c1331] shadow-2xl shadow-[#c6f432]/10" : "border-white/10 bg-[#1c1331]",
            )}
          >
            {p.featured && <span className="absolute -top-3 left-6 rounded-full bg-primary px-3 py-1 text-xs font-bold text-primary-foreground">{p.name === "Premium" ? "Most complete" : "Most popular"}</span>}
            <div>
              <h3 className="text-2xl font-extrabold">{p.name}</h3>
              <p className="text-sm text-white/60">{p.for}</p>
            </div>
            <div className="rounded-xl border border-primary/25 bg-primary/5 px-3 py-2.5">
              <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Price</p>
              <p className="text-base font-extrabold text-primary">Written quote before payment</p>
            </div>
            <ul className="grid gap-2 text-sm text-white/80">
              {p.features.map((f) => (
                <li key={f} className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-primary" /> {f}
                </li>
              ))}
            </ul>
            <Button asChild className="mt-auto rounded-full" variant={p.featured ? "default" : "outline"}>
              <Link href={`/contact?service=${p.service}`}>Get my price</Link>
            </Button>
          </article>
        ))}
      </div>
    </Section>
  );
}

export function TechSection() {
  return (
    <Section id="technology" tone="deep">
      <SectionHeading eyebrow="Technology" title="Modern technology, built in" text="The same tools used by leading tech companies — set up for Indian customers." />
      <ul className="flex flex-wrap justify-center gap-3">
        {TECH.map(({ name, icon: Icon }) => (
          <li key={name} className="flex items-center gap-2.5 rounded-2xl border border-white/10 bg-[#1c1331] px-5 py-3.5 text-sm font-semibold">
            <Icon className="size-5 text-primary" /> {name}
          </li>
        ))}
      </ul>
    </Section>
  );
}

export function TeamSection() {
  return (
    <Section id="team">
      <SectionHeading
        eyebrow="Our team"
        title={
          <>
            The people behind <Hl>your website</Hl>
          </>
        }
        text="A dedicated team that plans, designs, builds and supports your project."
      />
      <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {TEAM.map((m) => (
          <li key={m.role} className="group overflow-hidden rounded-3xl border border-white/10 bg-[#1c1331]">
            <div className="overflow-hidden">
              <Image
                src={m.photo}
                alt={m.name ? `${m.name}, ${m.role}` : m.role}
                width={600}
                height={720}
                unoptimized
                className="aspect-[5/6] w-full object-cover transition duration-500 group-hover:scale-105"
              />
            </div>
            <div className="grid gap-1 p-5">
              <p className="text-lg font-bold">{m.name || m.role}</p>
              {m.name && <p className="text-sm font-semibold text-primary">{m.role}</p>}
              <p className="text-sm text-white/60">{m.bio}</p>
            </div>
          </li>
        ))}
      </ul>
    </Section>
  );
}

export function SupportSection() {
  const contact = siteContact();
  return (
    <Section id="support" tone="glow">
      <div className="grid items-center gap-12 lg:grid-cols-2">
        <div className="grid gap-5">
          <Eyebrow>Support desk</Eyebrow>
          <h2 className="text-3xl font-extrabold tracking-tight text-balance sm:text-5xl">
            Help for every ZEP <Hl>website, app and service</Hl>
          </h2>
          <p className="text-white/65">Raise a request, ask a question or book a remote session — everything is handled from one central support desk and tracked until it is solved.</p>
          <div className="flex flex-wrap gap-3">
            <Button asChild size="lg" className="rounded-full px-7">
              <Link href="/login?next=/portal/support/new">Raise a support request</Link>
            </Button>
            <Button asChild size="lg" variant="outline" className={cn(outlineBtn, "px-7")}>
              <Link href="/support-centre">Support centre</Link>
            </Button>
          </div>
        </div>
        <div className="grid gap-3 rounded-3xl border border-white/10 bg-[#1c1331] p-6">
          <p className="text-lg font-bold">Need help? Choose what&apos;s easiest.</p>
          {SUPPORT_OPTIONS.map(({ title, text, icon: Icon }) => (
            <div key={title} className="flex gap-4 rounded-2xl border border-white/10 bg-white/5 p-4">
              <Icon className="mt-0.5 size-5 shrink-0 text-primary" />
              <div>
                <p className="font-semibold">{title}</p>
                <p className="text-sm text-white/60">{text}</p>
              </div>
            </div>
          ))}
          {(contact.email || contact.phone) && (
            <div className="rounded-2xl bg-[#0d0719] p-4 text-sm">
              <p className="font-semibold">Central support</p>
              {contact.email && <p className="text-white/70">{contact.email}</p>}
              {contact.phone && <p className="text-white/70">{contact.phone}</p>}
            </div>
          )}
        </div>
      </div>
    </Section>
  );
}

export function OverviewSection() {
  return (
    <Section id="overview">
      <div className="grid items-center gap-10 rounded-[2rem] border border-white/10 bg-gradient-to-br from-[#1c1331] to-[#120a22] p-8 sm:p-12 lg:grid-cols-2">
        <div className="grid gap-4">
          <Eyebrow>Services overview</Eyebrow>
          <h2 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
            Download our <Hl>services overview</Hl>
          </h2>
          <p className="text-white/65">One page with all ZEP services, packages and how we work — share it with your partners or save it as a PDF.</p>
          <div className="flex flex-wrap gap-3">
            <Button asChild className="rounded-full">
              <Link href="/services-overview">
                <Download /> Open & save as PDF
              </Link>
            </Button>
          </div>
        </div>
        <div className="relative mx-auto w-full max-w-sm rotate-2 rounded-2xl border border-white/15 bg-white p-6 text-[#150b26] shadow-2xl">
          <div className="flex items-center gap-2 border-b pb-3">
            <FileText className="size-5 text-[#7c3aed]" />
            <p className="font-black">ZEP Tech Solution</p>
          </div>
          <p className="mt-3 text-sm font-bold">We build. You grow.</p>
          <ul className="mt-3 grid gap-1.5 text-xs">
            {SERVICES.slice(0, 7).map((s) => (
              <li key={s.slug} className="flex items-center gap-2">
                <span className="size-1.5 rounded-full bg-[#7c3aed]" /> {s.title}
              </li>
            ))}
          </ul>
          <div className="mt-4 h-2 rounded-full bg-gradient-to-r from-[#7c3aed] to-[#c6f432]" />
        </div>
      </div>
    </Section>
  );
}

export function FaqSection() {
  return (
    <Section id="faq" tone="deep">
      <SectionHeading eyebrow="FAQ" title="Questions we hear often" />
      <div className="mx-auto grid w-full max-w-3xl gap-3">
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
    </Section>
  );
}

export function QuoteSection({ id = "quote" }: { id?: string }) {
  const contact = siteContact();
  const designs = SITE_TEMPLATES.map((t) => ({ id: t.id, name: `${t.name} — ${CATEGORY_LABELS[t.category]}` }));
  return (
    <section id={id} className="relative scroll-mt-20 overflow-hidden bg-gradient-to-b from-[#1a0f33] to-[#120a22]">
      <div aria-hidden className="pointer-events-none absolute -bottom-40 left-1/2 size-[40rem] -translate-x-1/2 rounded-full bg-[#7c3aed]/25 blur-[120px]" />
      <div className="relative mx-auto grid max-w-6xl gap-10 px-4 py-20 lg:grid-cols-[0.8fr_1.2fr]">
        <div className="grid content-start gap-5">
          <Eyebrow>Free quote</Eyebrow>
          <h2 className="text-3xl font-extrabold tracking-tight sm:text-4xl">Tell us about your business</h2>
          <p className="text-white/65">Share your name and phone number — no account or login needed. Our team will call you with ideas, a timeline and a clear price.</p>
          <ul className="grid gap-3 text-sm text-white/80">
            {["No obligation — the quote is free", "Clear pricing in rupees", "Talk in English or Hindi", "Reply within one working day"].map((t) => (
              <li key={t} className="flex items-center gap-2.5">
                <CheckCircle2 className="size-5 text-primary" /> {t}
              </li>
            ))}
          </ul>
          {(contact.phone || contact.email || contact.whatsappHref || contact.address) && (
            <div className="grid gap-3 rounded-2xl border border-white/10 bg-[#1c1331] p-5 text-sm">
              {contact.phone && (
                <a href={contact.phoneHref} className="flex items-center gap-3 hover:text-primary">
                  <Phone className="size-4 text-primary" /> {contact.phone}
                </a>
              )}
              {contact.whatsappHref && (
                <a href={contact.whatsappHref} target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 hover:text-primary">
                  <MessageCircle className="size-4 text-primary" /> Chat on WhatsApp
                </a>
              )}
              {contact.email && (
                <a href={`mailto:${contact.email}`} className="flex items-center gap-3 hover:text-primary">
                  <Mail className="size-4 text-primary" /> {contact.email}
                </a>
              )}
              {contact.address && (
                <p className="flex items-start gap-3">
                  <MapPin className="mt-0.5 size-4 shrink-0 text-primary" /> {contact.address}
                </p>
              )}
            </div>
          )}
        </div>
        <Suspense fallback={<div className="h-[640px] animate-pulse rounded-3xl border border-white/10 bg-[#1c1331]" />}>
          <QuoteForm designs={designs} />
        </Suspense>
      </div>
    </section>
  );
}
