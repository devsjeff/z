import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { ArrowRight, CheckCircle2, Clock, FileText, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatMoney } from "@/lib/domain/money";
import { formatGstRate } from "@/lib/domain/pricing";
import { getPublicPackages } from "@/lib/queries/public-packages";
import { Hl, PageHero } from "../ui";

export const metadata: Metadata = {
  title: "Website packages & pricing",
  description: "Clear website packages in rupees with GST shown upfront. Buy a ready package online or ask ZEP Tech Solution for a custom quote.",
};

export default async function PricingPage() {
  // Prices change in Settings → Packages: always render per request, never at build time.
  await connection();
  const packages = await getPublicPackages();

  return (
    <>
      <PageHero
        eyebrow="Packages & pricing"
        title={
          <>
            Simple, <Hl>honest pricing</Hl>
          </>
        }
        text="Pick a ready package and pay securely online, or ask for a quote tailored to your business. Prices are in rupees and GST is always shown."
      />
      <section className="mx-auto grid max-w-6xl gap-8 px-4 py-16">
        {!packages || packages.length === 0 ? (
          <div className="grid justify-items-center gap-4 rounded-3xl border border-white/10 bg-[#1c1331] p-10 text-center">
            <FileText className="size-10 text-primary" />
            <h2 className="text-2xl font-bold">Packages are being updated</h2>
            <p className="max-w-md text-white/65">Tell us what you need and we will send you a clear quote — usually within one working day.</p>
            <Button asChild size="lg" className="rounded-full">
              <Link href="/contact#form">
                Get a free quote <ArrowRight />
              </Link>
            </Button>
          </div>
        ) : (
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {packages.map((p) => (
              <article key={p.slug} className="flex flex-col gap-5 rounded-3xl border border-white/10 bg-[#1c1331] p-7" aria-labelledby={`pkg-${p.slug}`}>
                <div className="grid gap-2">
                  <h2 id={`pkg-${p.slug}`} className="text-2xl font-bold">
                    {p.name}
                  </h2>
                  {p.description && <p className="text-sm text-white/65">{p.description}</p>}
                </div>
                <div>
                  <p className="text-xs tracking-wider text-white/50 uppercase">{p.mode === "instant" ? "Price" : "Starting from"}</p>
                  <p className="text-3xl font-extrabold text-primary tabular-nums">{formatMoney(p.starting_total, p.currency)}</p>
                  <p className="text-xs text-white/50">
                    {p.gst_mode === "exclusive" && `Includes ${formatGstRate(p.gst_rate_bp)} GST on ${formatMoney(p.base_price, p.currency)}`}
                    {p.gst_mode === "inclusive" && `Includes ${formatGstRate(p.gst_rate_bp)} GST`}
                    {p.gst_mode === "none" && "No GST applies"}
                  </p>
                </div>
                <ul className="grid gap-2 text-sm text-white/80">
                  <li className="flex items-center gap-2.5">
                    <CheckCircle2 className="size-4 shrink-0 text-primary" /> {p.included_pages} pages included
                  </li>
                  {p.features.map((f) => (
                    <li key={f} className="flex items-center gap-2.5">
                      <CheckCircle2 className="size-4 shrink-0 text-primary" /> {f}
                    </li>
                  ))}
                  <li className="flex items-center gap-2.5">
                    <Clock className="size-4 shrink-0 text-primary" /> Ready in about {p.delivery_days} days
                  </li>
                </ul>
                {(p.addons.length > 0 || p.max_extra_pages > 0) && (
                  <p className="text-xs text-white/50">
                    Optional:{" "}
                    {[
                      ...(p.max_extra_pages > 0 ? [`extra pages ${formatMoney(p.extra_page_price, p.currency)} each`] : []),
                      ...p.addons.map((a) => `${a.name} ${formatMoney(a.price, p.currency)}`),
                    ].join(" · ")}
                  </p>
                )}
                <div className="mt-auto">
                  {p.mode === "instant" ? (
                    <Button asChild size="lg" className="w-full rounded-full">
                      <Link href={`/checkout/${p.slug}`}>
                        Buy now <ArrowRight />
                      </Link>
                    </Button>
                  ) : (
                    <Button asChild size="lg" variant="outline" className="w-full rounded-full border-white/20 bg-transparent">
                      <Link href={`/contact?package=${p.slug}#form`}>
                        Get a quote <ArrowRight />
                      </Link>
                    </Button>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
        <p className="flex items-start justify-center gap-2 text-center text-sm text-white/55">
          <ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" />
          You only ever pay ZEP through our secure payment page. We never ask you to pay to a personal UPI ID or bank account.
        </p>
      </section>
    </>
  );
}
