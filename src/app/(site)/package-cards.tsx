import Link from "next/link";
import { ArrowRight, CheckCircle2, Clock, Info, XCircle } from "lucide-react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { formatPackagePrice, TERMS_TEXT } from "@/lib/domain/website-packages";
import { packageStartHref, type DisplayPackage } from "@/lib/queries/display-packages";
import { PUBLIC_HANDOVER_TEXT } from "./public-offer";

/** Configured packages side by side, plus the written-quote option. */
export function PackageCards({ packages, compact = false }: { packages: DisplayPackage[]; compact?: boolean }) {
  return (
    <div className="grid gap-5">
      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-5">
        {packages.map((p) => (
          <article
            key={p.slug}
            aria-labelledby={`pkg-${p.slug}`}
            className={cn(
              "relative flex flex-col gap-4 rounded-3xl border p-6",
              p.featured ? "border-primary bg-gradient-to-b from-[#2a1a4d] to-[#1c1331] shadow-2xl shadow-[#c6f432]/10" : "border-white/10 bg-[#1c1331]",
            )}
          >
            {p.featured && <span className="absolute -top-3 left-6 rounded-full bg-primary px-3 py-1 text-xs font-bold text-primary-foreground">Most popular</span>}
            <div className="grid gap-1">
              <h3 id={`pkg-${p.slug}`} className="text-xl font-extrabold">
                {p.name}
              </h3>
              <p className="text-sm text-white/65">{p.positioning}</p>
            </div>
            <div>
              <p className="text-xs tracking-wider text-white/50 uppercase">{p.mode === "quote" ? "Package price" : "Fixed package price"}</p>
              <p className="text-2xl font-black text-primary tabular-nums">{p.displayPrice === null ? "Price temporarily unavailable" : formatPackagePrice(p.displayPrice)}</p>
            </div>
            <p className="text-xs text-white/55">
              <strong className="text-white/75">Best for:</strong> {p.idealFor}
            </p>
            <ul className="grid gap-2 text-sm text-white/85">
              {p.features.map((f) => (
                <li key={f} className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-primary" /> {f}
                </li>
              ))}
              <li className="flex items-start gap-2 text-white/70">
                <Clock className="mt-0.5 size-4 shrink-0 text-primary" />
                {p.mode === "quote" ? "Timeline confirmed in your written quote" : `About ${p.deliveryDays} working days after we get your content`}
              </li>
              {p.publicationGuidance && (
                <li className="flex items-start gap-2 text-white/70">
                  <Info className="mt-0.5 size-4 shrink-0 text-primary" /> {PUBLIC_HANDOVER_TEXT}
                </li>
              )}
            </ul>
            {!compact && p.notIncluded.length > 0 && (
              <ul className="grid gap-1.5 border-t border-white/10 pt-3 text-xs text-white/55">
                {p.notIncluded.map((f) => (
                  <li key={f} className="flex items-start gap-2">
                    <XCircle className="mt-0.5 size-3.5 shrink-0" /> Not included: {f}
                  </li>
                ))}
              </ul>
            )}
            <Button asChild className="mt-auto rounded-full" variant={p.featured ? "default" : "outline"}>
              <Link href={packageStartHref(p)}>
                Ask about this package <ArrowRight />
              </Link>
            </Button>
          </article>
        ))}
      </div>
      <div className="grid items-center gap-4 rounded-3xl border border-dashed border-white/20 bg-[#140c27] p-6 sm:grid-cols-[1fr_auto]">
        <div className="grid gap-1">
          <h3 className="text-lg font-bold">Need a different page count or design?</h3>
          <p className="text-sm text-white/65">
            Tell us about the pages and visual style you need. We review your request and send a written quote. No payment is due for an enquiry.
          </p>
        </div>
        <Button asChild variant="outline" className="rounded-full border-white/25 bg-transparent">
          <Link href="/contact?service=website#form">Request a written quote</Link>
        </Button>
      </div>
      <p className="flex items-start justify-center gap-2 text-center text-xs text-white/50">
        <Info className="mt-0.5 size-3.5 shrink-0" /> Fixed package prices include the listed scope; priced extras are shown before confirmation. Full-stack scope is confirmed in writing. {TERMS_TEXT.gst}
      </p>
    </div>
  );
}
