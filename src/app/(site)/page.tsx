import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, CheckCircle2, Eye, Smartphone, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getTemplate, SITE_TEMPLATES } from "@/lib/site-templates/catalog";
import {
  AboutSection,
  FactsStrip,
  FaqSection,
  IndustriesStrip,
  OverviewSection,
  PackagesSection,
  PortalSection,
  ProcessSection,
  ProjectsSection,
  QuoteSection,
  ServicesGrid,
  ShowcaseSection,
  SupportSection,
  TechSection,
  WhyUsSection,
} from "./sections";
import { CtaBand, Hl, LaptopMockup, PhoneMockup } from "./ui";
import { PublicTeamCounts } from "./public-team-counts";

export const metadata: Metadata = {
  title: { absolute: "ZEP Tech Solution — Business website design" },
  description:
    "ZEP builds mobile-friendly business websites and scoped full-stack features for businesses across India. Browse sample designs and request a written quote.",
};

// Package prices come from the database; refresh the cached page every 5 minutes.
export const revalidate = 300;

export default function HomePage() {
  const laptop = getTemplate("realestate-premium") ?? SITE_TEMPLATES[0];
  const phone = getTemplate("cafe-casual") ?? SITE_TEMPLATES[1];

  return (
    <>
      {/* 1. Hero */}
      <section className="relative overflow-hidden">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute -top-40 left-1/2 size-[46rem] -translate-x-1/2 rounded-full bg-[#7c3aed]/30 blur-[120px]" />
          <div className="absolute top-40 -right-40 size-96 rounded-full bg-[#c6f432]/10 blur-[100px]" />
          <div className="absolute inset-0 bg-[linear-gradient(to_right,rgba(255,255,255,0.04)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.04)_1px,transparent_1px)] bg-[size:56px_56px] [mask-image:radial-gradient(ellipse_at_top,black_30%,transparent_75%)]" />
        </div>
        <div className="relative mx-auto grid max-w-7xl grid-cols-1 items-center gap-12 px-5 pt-10 pb-14 lg:grid-cols-[0.9fr_1.1fr] lg:pt-20 lg:pb-24">
          <div className="grid gap-6">
            <p className="inline-flex w-fit items-center gap-2 rounded-full border border-white/12 bg-white/[0.05] px-4 py-1.5 text-xs font-medium text-white/80 backdrop-blur">
              <Sparkles className="size-3.5 text-primary" /> Web design for Indian businesses
            </p>
            <h1 className="text-[2.6rem] leading-[1.04] font-semibold tracking-[-0.03em] text-balance sm:text-6xl lg:text-[4.25rem]">
              A website that fits <Hl>your business.</Hl>
            </h1>
            <p className="max-w-xl text-lg text-pretty text-white/70">
              Explore working previews, choose a style and get a written quote. We build your site around the services you offer and the people you serve.
            </p>
            <div className="flex flex-wrap gap-3">
              <Button asChild size="lg" className="h-13 rounded-full px-7 text-base">
                <Link href="/contact">
                  Get a free quote <ArrowRight />
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline" className="h-13 rounded-full border-white/15 bg-white/[0.05] px-7 text-base text-white hover:bg-white/10 hover:text-white">
                <Link href="/designs">
                  <Eye /> Browse {SITE_TEMPLATES.length} designs
                </Link>
              </Button>
            </div>
            <ul className="grid gap-3 pt-2 text-sm text-white/75 sm:grid-cols-2">
              {[
                { icon: Smartphone, text: "Mobile-first and fast" },
                { icon: CheckCircle2, text: "English and Hindi content" },
                { icon: CheckCircle2, text: "Clear contact information" },
                { icon: CheckCircle2, text: "Written quote before work" },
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
          <div className="relative min-w-0 pb-10 pr-12 sm:pr-20">
            <LaptopMockup template={laptop} />
            <PhoneMockup template={phone} className="absolute -right-1 -bottom-2 w-[26%] min-w-24 sm:right-0" />
            <Link href={`/demo/${laptop.slug}`} target="_blank" rel="noopener noreferrer" className="absolute bottom-0 left-0 inline-flex items-center gap-2 text-sm font-medium text-white/80 hover:text-primary">
              <Eye className="size-4"/> Preview {laptop.demo.businessName} <ArrowRight className="size-4"/>
            </Link>
          </div>
        </div>
      </section>

      <IndustriesStrip />
      {/* Customer journey first: prices → designs → how it works. */}
      <PackagesSection />
      <ShowcaseSection />
      <ProcessSection />
      <FactsStrip />
      <AboutSection />
      <PublicTeamCounts />
      <ServicesGrid limit={6} />
      <ProjectsSection />
      <WhyUsSection />
      <PortalSection />
      <TechSection />
      <SupportSection />
      <OverviewSection />
      <FaqSection />
      <CtaBand />
      <QuoteSection />
    </>
  );
}
