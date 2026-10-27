import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, CheckCircle2, Eye, LogIn, Smartphone, Sparkles, TrendingUp } from "lucide-react";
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
        <div className="relative mx-auto grid max-w-6xl items-center gap-14 px-4 pt-14 pb-20 lg:grid-cols-[1fr_1.05fr] lg:pt-20">
          <div className="grid gap-6">
            <p className="inline-flex w-fit items-center gap-2 rounded-full border border-white/15 bg-white/5 px-4 py-1.5 text-xs font-semibold text-white/80">
              <Sparkles className="size-3.5 text-primary" /> Informational websites for Indian businesses
            </p>
            <h1 className="text-4xl leading-[1.05] font-extrabold tracking-tight text-balance sm:text-6xl">
              A clear website for <Hl>your business.</Hl>
            </h1>
            <p className="max-w-xl text-lg text-pretty text-white/70">
              ZEP builds mobile-friendly business websites, with scoped full-stack options when you need a feature connected to business data. Browse sample designs, request a written quote or place an eligible package order online.
            </p>
            <div className="flex flex-wrap gap-3">
              <Button asChild size="lg" className="h-13 rounded-full px-7 text-base tracking-wide uppercase">
                <Link href="/pricing">
                  Request a quote <ArrowRight />
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline" className="h-13 rounded-full border-white/20 bg-white/5 px-7 text-base text-white hover:bg-white/10 hover:text-white">
                <Link href="#pricing">View pricing</Link>
              </Button>
              <Button asChild size="lg" variant="outline" className="h-13 rounded-full border-white/20 bg-white/5 px-7 text-base text-white hover:bg-white/10 hover:text-white">
                <Link href="/designs">
                  <Eye /> Browse {SITE_TEMPLATES.length}+ designs
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline" className="h-13 rounded-full border-primary/50 bg-primary/10 px-7 text-base text-white hover:bg-primary/20 hover:text-white">
                <Link href="/login?for=client">
                  <LogIn /> Client login
                </Link>
              </Button>
            </div>
            <p className="-mt-3 text-sm text-white/55">
              Already working with ZEP? Sign in to check your project, payment updates and support.
            </p>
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
          <div className="relative pb-10 sm:pr-10">
            <LaptopMockup template={laptop} />
            <PhoneMockup template={phone} className="absolute -right-1 -bottom-2 w-[30%] min-w-28 sm:right-0" />
            <div className="absolute -top-4 left-4 hidden items-center gap-2 rounded-2xl border border-white/10 bg-[#1c1331]/95 px-4 py-3 shadow-xl backdrop-blur sm:flex">
              <TrendingUp className="size-5 text-primary" />
              <div className="text-xs">
                <p className="font-bold">Easy to contact</p>
                <p className="text-white/55">Call, WhatsApp & form</p>
              </div>
            </div>
            <div className="absolute bottom-6 -left-4 hidden items-center gap-3 rounded-2xl border border-white/10 bg-[#1c1331]/95 px-4 py-3 shadow-xl backdrop-blur sm:flex">
              <span className="flex size-9 items-center justify-center rounded-xl bg-primary text-primary-foreground">
                <CheckCircle2 className="size-5" />
              </span>
              <div className="text-xs">
                <p className="font-bold">Live progress tracking</p>
                <p className="text-white/55">In your client portal</p>
              </div>
            </div>
            <p className="absolute -top-3 right-14 rounded-full bg-[#8b5cf6] px-3 py-1 text-xs font-semibold shadow-lg">Sample designs</p>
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
