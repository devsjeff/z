import type { Metadata } from "next";
import Link from "next/link";
import { Check, Minus, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatPackagePrice, TERMS_TEXT } from "@/lib/domain/website-packages";
import { getDisplayPackages, packageStartHref } from "@/lib/queries/display-packages";
import { PackageCards } from "../package-cards";
import { Hl, PageHero, Section, SectionHeading } from "../ui";
import { PUBLIC_HANDOVER_TEXT, PUBLIC_PAYMENT_NOTICE } from "../public-offer";

export const metadata: Metadata = {
  title: "Website packages & pricing",
  description: "Compare ZEP business website packages, including scoped full-stack websites with a Supabase or Firebase backend, and request a written quote.",
  alternates: { canonical: "/pricing" },
};

// Package prices come from the configured package records; refresh every 5 minutes.
export const revalidate = 300;

type Row = { label: string; values: (boolean | string)[] };

export default async function PricingPage() {
  const packages = await getDisplayPackages();
  const has = (slug: string) => packages.findIndex((p) => p.slug === slug);
  const yes = (...slugs: string[]) => packages.map((p) => slugs.includes(p.slug));
  const rows: Row[] = [
    { label: "Package price", values: packages.map((p) => p.displayPrice === null ? "Price temporarily unavailable" : formatPackagePrice(p.displayPrice)) },
    { label: "Pages included", values: packages.map((p) => `Up to ${p.includedPages}`) },
    { label: "Mobile-friendly design", values: yes("basic-html", "website-hosting", "nextjs-seo", "premium-custom", "fullstack-backend") },
    { label: "Call, WhatsApp & Google Maps", values: yes("basic-html", "website-hosting", "nextjs-seo", "premium-custom", "fullstack-backend") },
    { label: "Website handover checklist", values: packages.map((p) => (p.publicationGuidance ? "Included" : false)) },
    { label: "Built with Next.js", values: yes("nextjs-seo", "premium-custom", "fullstack-backend") },
    { label: "Supabase or Firebase backend", values: yes("fullstack-backend") },
    { label: "SEO setup (titles, sitemap, robots)", values: packages.map((p, i) => (i === has("nextjs-seo") || i === has("premium-custom") || i === has("fullstack-backend") ? true : "Basic titles")) },
    { label: "Design", values: packages.map((p) => (p.slug === "premium-custom" ? "Made only for you" : "Ready design, your content")) },
    { label: "Typical delivery", values: packages.map((p) => (p.mode === "quote" ? "Confirmed in written quote" : `~${p.deliveryDays} working days`)) },
  ];

  return (
    <>
      <PageHero
        eyebrow="Packages & pricing"
        title={
          <>
            Website packages for <Hl>your business</Hl>
          </>
        }
        text="Compare fixed package prices, browse sample designs and see what is included. Full-stack work is scoped in a written quote."
      />

      <div className="mx-auto mt-8 max-w-6xl rounded-2xl border border-amber-300/30 bg-amber-300/[.06] px-5 py-4 text-sm text-amber-50/90" role="status">
        {PUBLIC_PAYMENT_NOTICE}
      </div>

      <section className="mx-auto grid max-w-6xl gap-8 px-4 py-14" id="packages">
        <PackageCards packages={packages} />
      </section>

      <Section tone="deep">
        <SectionHeading eyebrow="Compare" title="Which package is right for me?" text="Package prices are fixed. Extra pages and add-ons use their displayed prices; full-stack work is confirmed in a written scope." />
        <div className="overflow-x-auto rounded-3xl border border-white/10 bg-[#1c1331]">
          <table className="w-full min-w-[640px] text-sm">
            <caption className="sr-only">Package comparison</caption>
            <thead>
              <tr className="border-b border-white/10 text-left">
                <th scope="col" className="p-4 font-semibold text-white/60">
                  Feature
                </th>
                {packages.map((p) => (
                  <th key={p.slug} scope="col" className="p-4 font-bold">
                    {p.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.label} className="border-b border-white/5 last:border-0">
                  <th scope="row" className="p-4 text-left font-medium text-white/75">
                    {r.label}
                  </th>
                  {r.values.map((v, i) => (
                    <td key={packages[i].slug} className="p-4">
                      {v === true ? (
                        <Check className="size-5 text-primary" aria-label="Included" />
                      ) : v === false ? (
                        <Minus className="size-5 text-white/30" aria-label="Not included" />
                      ) : (
                        <span className={r.label === "Package price" ? "text-lg font-black text-primary" : "text-white/80"}>{v}</span>
                      )}
                    </td>
                  ))}
                </tr>
              ))}
              <tr>
                <td className="p-4" />
                {packages.map((p) => (
                  <td key={p.slug} className="p-4">
                    <Button asChild size="sm" className="rounded-full" variant={p.featured ? "default" : "outline"}>
                      <Link href={packageStartHref(p)}>Request quote</Link>
                    </Button>
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
        <p className="text-xs text-white/50">{PUBLIC_HANDOVER_TEXT}</p>
      </Section>

      <Section>
        <SectionHeading eyebrow="Good to know" title="What's included, what's extra" />
        <dl className="grid gap-4 sm:grid-cols-2">
          {[
            ["How do I pay?", "Use the secure payment link attached to your order or written quote after any required review. Work starts after the booking payment is confirmed; final payment is due before handover."],
            ["Taxes", TERMS_TEXT.gst],
            ["Website handover", PUBLIC_HANDOVER_TEXT],
            ["Delivery time", TERMS_TEXT.delivery],
            ["Changes", TERMS_TEXT.revisions],
            ["Support after launch", TERMS_TEXT.support],
            ["Search visibility", "Page titles and descriptions can be included where listed. Search placement is never guaranteed."],
          ].map(([q, a]) => (
            <div key={q} className="rounded-2xl border border-white/10 bg-[#1c1331] p-5">
              <dt className="font-semibold">{q}</dt>
              <dd className="mt-1 text-sm text-white/65">{a}</dd>
            </div>
          ))}
        </dl>
        <p className="flex items-start justify-center gap-2 text-center text-sm text-white/55">
          <ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" />
          Requesting a quote does not charge you or require payment.
        </p>
      </Section>
    </>
  );
}
