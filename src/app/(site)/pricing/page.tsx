import type { Metadata } from "next";
import Link from "next/link";
import { Check, Minus, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatPackagePrice, TERMS_TEXT } from "@/lib/domain/website-packages";
import { getDisplayPackages, packageStartHref } from "@/lib/queries/display-packages";
import { OrderSteps } from "../order-steps";
import { PackageCards } from "../package-cards";
import { Hl, PageHero, Section, SectionHeading } from "../ui";

export const metadata: Metadata = {
  title: "Website packages & pricing",
  description:
    "Website packages from ₹4,000: Basic HTML ₹4,000, Website with Hosting ₹5,000, Next.js SEO ₹9,000 and Premium Custom ₹16,000. Order online — no sales call needed.",
  alternates: { canonical: "/pricing" },
};

// Prices come from the database (what checkout charges); refresh every 5 minutes.
export const revalidate = 300;

type Row = { label: string; values: (boolean | string)[] };

export default async function PricingPage() {
  const packages = await getDisplayPackages();
  const has = (slug: string) => packages.findIndex((p) => p.slug === slug);
  const yes = (...slugs: string[]) => packages.map((p) => slugs.includes(p.slug));
  const rows: Row[] = [
    { label: "Starting price", values: packages.map((p) => formatPackagePrice(p.displayPrice)) },
    { label: "Pages included", values: packages.map((p) => `Up to ${p.includedPages}`) },
    { label: "Mobile-friendly design", values: yes("basic-html", "website-hosting", "nextjs-seo", "premium-custom") },
    { label: "Call, WhatsApp & Google Maps", values: yes("basic-html", "website-hosting", "nextjs-seo", "premium-custom") },
    { label: "Hosting set up by ZEP", values: packages.map((p) => (p.hosting ? "Included*" : false)) },
    { label: "Built with Next.js", values: yes("nextjs-seo", "premium-custom") },
    { label: "SEO setup (titles, sitemap, robots)", values: packages.map((p, i) => (i === has("nextjs-seo") || i === has("premium-custom") ? true : "Basic titles")) },
    { label: "Design", values: packages.map((p) => (p.slug === "premium-custom" ? "Made only for you" : "Ready design, your content")) },
    { label: "Typical delivery", values: packages.map((p) => `~${p.deliveryDays} working days`) },
  ];

  return (
    <>
      <PageHero
        eyebrow="Packages & pricing"
        title={
          <>
            Websites from <Hl>₹4,000</Hl>
          </>
        }
        text="Four clear packages. Choose one, pick a design and send your details — you see your exact total before you confirm, and you pay only after we approve your order."
      >
        <div className="pt-4">
          <OrderSteps current={1} />
        </div>
      </PageHero>

      <section className="mx-auto grid max-w-6xl gap-8 px-4 py-14" id="packages">
        <PackageCards packages={packages} />
      </section>

      <Section tone="deep">
        <SectionHeading eyebrow="Compare" title="Which package is right for me?" text="Not sure? The Next.js SEO Website suits most growing businesses. Ask us anytime." />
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
                        <span className={r.label === "Starting price" ? "text-lg font-black text-primary" : "text-white/80"}>{v}</span>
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
                      <Link href={packageStartHref(p)}>Choose</Link>
                    </Button>
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
        <p className="text-xs text-white/50">*{TERMS_TEXT.hosting}</p>
      </Section>

      <Section>
        <SectionHeading eyebrow="Good to know" title="What's included, what's extra" />
        <dl className="grid gap-4 sm:grid-cols-2">
          {[
            ["How do I pay?", "After you confirm your order we approve it and send a secure payment link (UPI, cards, net banking). Nothing is charged before that."],
            ["Taxes", TERMS_TEXT.gst],
            ["Hosting", TERMS_TEXT.hosting],
            ["Domain name", TERMS_TEXT.domain],
            ["Delivery time", TERMS_TEXT.delivery],
            ["Changes", TERMS_TEXT.revisions],
            ["Support after launch", TERMS_TEXT.support],
            ["Google ranking", "We set up SEO correctly, but no one can guarantee a particular Google position."],
          ].map(([q, a]) => (
            <div key={q} className="rounded-2xl border border-white/10 bg-[#1c1331] p-5">
              <dt className="font-semibold">{q}</dt>
              <dd className="mt-1 text-sm text-white/65">{a}</dd>
            </div>
          ))}
        </dl>
        <p className="flex items-start justify-center gap-2 text-center text-sm text-white/55">
          <ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" />
          You only ever pay ZEP through our secure payment page. We never ask you to pay to a personal UPI ID or bank account.
        </p>
      </Section>
    </>
  );
}
