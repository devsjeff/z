import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SERVICES } from "../content";
import { PackagesSection, ProcessSection, TechSection } from "../sections";
import { CtaBand, Hl, PageHero, PortalMockup } from "../ui";

export const metadata: Metadata = {
  title: "Services",
  description: "Informational business website design and website redesign services from ZEP Tech Solution.",
};

export default function ServicesPage() {
  return (
    <>
      <PageHero
        eyebrow="Our services"
        title={
          <>
            Business websites built around <Hl>your information</Hl>
          </>
        }
        text="We design and develop informational websites, or refresh an existing business website. Pages, features, timing and price are confirmed in a written quote."
      >
        <nav aria-label="Services" className="mx-auto flex max-w-4xl flex-wrap justify-center gap-2 pt-2">
          {SERVICES.map((s) => (
            <Link key={s.slug} href={`#${s.slug}`} className="rounded-full border border-white/12 bg-white/5 px-4 py-2 text-sm text-white/80 hover:border-primary/60 hover:text-white">
              {s.title}
            </Link>
          ))}
        </nav>
      </PageHero>

      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-20">
        {SERVICES.map(({ slug, lead, title, detail, icon: Icon, deliverables, points }, i) => (
          <article
            key={slug}
            id={slug}
            className="grid scroll-mt-24 items-center gap-8 rounded-[2rem] border border-white/10 bg-gradient-to-br from-[#1c1331] to-[#140c27] p-6 sm:p-10 lg:grid-cols-2"
          >
            <div className={i % 2 ? "lg:order-2" : undefined}>
              <span className="mb-4 flex size-14 items-center justify-center rounded-2xl bg-[#8b5cf6]/20 text-[#c4b5fd]">
                <Icon className="size-7" />
              </span>
              <h2 className="text-3xl font-semibold tracking-[-0.025em]">{title}</h2>
              <p className="mt-3 text-white/70">{detail}</p>
              <div className="mt-5 flex flex-wrap gap-2">
                {points.map((p) => (
                  <span key={p} className="rounded-full bg-white/8 px-3 py-1 text-xs text-white/75">
                    {p}
                  </span>
                ))}
              </div>
              <Button asChild className="mt-6 rounded-full">
                <Link href={`/contact?service=${lead}`}>
                  Get a quote for {title.toLowerCase()} <ArrowRight />
                </Link>
              </Button>
            </div>
            <div className={i % 2 ? "lg:order-1" : undefined}>
              <div className="rounded-3xl border border-white/10 bg-[#0d0719]/70 p-6">
                <p className="mb-4 text-sm font-bold tracking-wider text-primary uppercase">What you get</p>
                <ul className="grid gap-3">
                  {deliverables.map((d) => (
                    <li key={d} className="flex items-start gap-3 text-white/85">
                      <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-primary" /> {d}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </article>
        ))}
      </div>

      <section className="px-4 pb-8">
        <div className="mx-auto grid max-w-6xl items-center gap-10 lg:grid-cols-2">
          <div className="grid gap-4">
            <h2 className="text-3xl font-semibold tracking-[-0.025em] sm:text-4xl">
              Every project comes with a <Hl>client portal</Hl>
            </h2>
            <p className="text-white/65">Follow project progress, review previews and raise support requests in one place.</p>
          </div>
          <PortalMockup />
        </div>
      </section>

      <ProcessSection />
      <PackagesSection />
      <TechSection />
      <CtaBand />
    </>
  );
}
