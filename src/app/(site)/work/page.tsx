import type { Metadata } from "next";
import Link from "next/link";
import { Eye } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CATEGORY_LABELS } from "@/lib/domain/page-templates";
import { SITE_TEMPLATES, TEMPLATE_CATEGORIES } from "@/lib/site-templates/catalog";
import { CtaBand, Hl, LaptopMockup, PageHero } from "../ui";

export const metadata: Metadata = {
  title: "Our work",
  description: "Visual sample designs for informational business websites by ZEP Tech Solution.",
};

export default function WorkPage() {
  const featured = TEMPLATE_CATEGORIES.map((c) => SITE_TEMPLATES.find((t) => t.category === c)).filter((t) => t !== undefined);
  return (
    <>
      <PageHero
        eyebrow="Our work"
        title={
          <>
            Designs that make businesses <Hl>look their best</Hl>
          </>
        }
        text="These are visual samples with fictional content, shown to help you choose a style. They do not represent working shop, booking or payment features; your written quote defines the website scope."
      />
      <div className="mx-auto grid max-w-6xl gap-x-8 gap-y-14 px-4 py-20 sm:grid-cols-2 lg:grid-cols-3">
        {featured.map((t) => (
          <article key={t.id} className="grid content-start gap-4">
            <LaptopMockup template={t} />
            <div className="grid gap-2">
              <p className="text-xs font-semibold text-primary">{CATEGORY_LABELS[t.category]}</p>
              <h2 className="text-lg font-bold">{t.name}</h2>
              <p className="text-sm text-white/60">{t.description}</p>
              <div className="flex flex-wrap gap-2 pt-1">
                <Button asChild size="sm" variant="outline" className="rounded-full border-white/20 bg-transparent text-white hover:bg-white/10 hover:text-white">
                  <Link href={`/demo/${t.slug}`} target="_blank">
                    <Eye /> Sample preview
                  </Link>
                </Button>
                <Button asChild size="sm" className="rounded-full">
                    <Link href={`/contact?service=website&design=${t.id}&category=${t.category}#form`}>Ask about this design</Link>
                </Button>
              </div>
            </div>
          </article>
        ))}
      </div>
      <div className="flex justify-center pb-6">
        <Button asChild size="lg" variant="outline" className="h-12 rounded-full border-white/20 bg-white/5 px-7 text-white hover:bg-white/10 hover:text-white">
          <Link href="/designs">See all {SITE_TEMPLATES.length} designs</Link>
        </Button>
      </div>
      <CtaBand title="Like what you see?" text="Pick a design and apply — no login needed. We will call you back with a plan and price." />
    </>
  );
}
