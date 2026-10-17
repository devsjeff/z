import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, CheckCircle2, Clock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CATEGORY_LABELS } from "@/lib/domain/page-templates";
import { formatMoney } from "@/lib/domain/money";
import { formatGstRate } from "@/lib/domain/pricing";
import { getPublicPackage } from "@/lib/queries/public-packages";
import { SITE_TEMPLATES } from "@/lib/site-templates/catalog";
import { CheckoutForm } from "../checkout-form";

export const metadata: Metadata = { title: "Checkout", robots: { index: false, follow: false } };

export default async function CheckoutPage({ params, searchParams }: PageProps<"/checkout/[slug]">) {
  const { slug } = await params;
  const design = (await searchParams).design;
  const pkg = await getPublicPackage(slug);

  if (!pkg || pkg.mode !== "instant") {
    return (
      <section className="mx-auto grid max-w-xl justify-items-center gap-4 px-4 py-24 text-center">
        <h1 className="text-3xl font-extrabold">This package is not available online</h1>
        <p className="text-white/65">It may have changed or needs a custom quote. See our current packages or ask us for a quote.</p>
        <div className="flex flex-wrap justify-center gap-3">
          <Button asChild className="rounded-full">
            <Link href="/pricing">See packages</Link>
          </Button>
          <Button asChild variant="outline" className="rounded-full border-white/20 bg-transparent">
            <Link href="/contact#form">Get a free quote</Link>
          </Button>
        </div>
      </section>
    );
  }

  const designs = SITE_TEMPLATES.map((t) => ({ id: t.id, name: `${t.name} — ${CATEGORY_LABELS[t.category]}`, category: t.category }));

  return (
    <div className="mx-auto grid max-w-6xl gap-10 px-4 py-14 lg:grid-cols-[0.8fr_1.2fr]">
      <aside className="grid content-start gap-5">
        <Link href="/pricing" className="text-sm text-white/60 hover:text-white">
          ← All packages
        </Link>
        <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">{pkg.name}</h1>
        {pkg.description && <p className="text-white/65">{pkg.description}</p>}
        <p className="text-3xl font-extrabold text-primary tabular-nums">{formatMoney(pkg.starting_total, pkg.currency)}</p>
        <p className="-mt-3 text-xs text-white/50">
          {pkg.gst_mode === "none" ? "No GST applies" : `Includes ${formatGstRate(pkg.gst_rate_bp)} GST`} · before optional extras
        </p>
        <ul className="grid gap-2 text-sm text-white/80">
          <li className="flex items-center gap-2.5">
            <CheckCircle2 className="size-4 text-primary" /> {pkg.included_pages} pages included
          </li>
          {pkg.features.map((f) => (
            <li key={f} className="flex items-center gap-2.5">
              <CheckCircle2 className="size-4 text-primary" /> {f}
            </li>
          ))}
          <li className="flex items-center gap-2.5">
            <Clock className="size-4 text-primary" /> Ready in about {pkg.delivery_days} days
          </li>
        </ul>
        <p className="rounded-2xl border border-white/10 bg-[#1c1331] p-4 text-sm text-white/65">
          Need something different?{" "}
          <Link href={`/contact?package=${pkg.slug}#form`} className="inline-flex items-center gap-1 font-semibold text-primary hover:underline">
            Ask for a custom quote <ArrowRight className="size-3.5" />
          </Link>
        </p>
      </aside>
      <CheckoutForm pkg={pkg} designs={designs} presetDesign={typeof design === "string" ? design : ""} />
    </div>
  );
}
