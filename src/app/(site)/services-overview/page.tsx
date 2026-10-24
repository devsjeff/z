import type { Metadata } from "next";
import { CheckCircle2 } from "lucide-react";
import { ZepMark } from "@/components/brand/zep-logo";
import { SITE_TEMPLATES, TEMPLATE_CATEGORIES } from "@/lib/site-templates/catalog";
import { COMPANY, PROCESS, SERVICES, siteContact } from "../content";
import { formatPackagePrice, TERMS_TEXT } from "@/lib/domain/website-packages";
import { getDisplayPackages } from "@/lib/queries/display-packages";
import { PrintButton } from "./print-button";
import { PUBLIC_HANDOVER_TEXT, PUBLIC_PAYMENT_NOTICE } from "../public-offer";

export const metadata: Metadata = {
  title: "Services overview",
  description: "A one-page overview of ZEP business website design packages and quote process.",
};

export const revalidate = 300;

export default async function ServicesOverviewPage() {
  const contact = siteContact();
  const packages = await getDisplayPackages();
  return (
    <div className="mx-auto max-w-4xl px-4 py-10 print:max-w-none print:p-0">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <p className="text-sm text-white/60">Use your browser&apos;s “Save as PDF” option to download.</p>
        <PrintButton />
      </div>
      <article className="overflow-hidden rounded-3xl bg-white text-[#150b26] shadow-2xl print:rounded-none print:shadow-none">
        <header className="flex flex-wrap items-center justify-between gap-4 bg-gradient-to-r from-[#1c1331] to-[#3b1d78] p-8 text-white">
          <div className="flex items-center gap-3">
            <ZepMark className="size-14" />
            <div>
              <h1 className="text-2xl font-black">{COMPANY.name}</h1>
              <p className="text-sm text-[#c6f432]">{COMPANY.tagline}</p>
            </div>
          </div>
          <p className="max-w-xs text-sm text-white/80">{COMPANY.description}</p>
        </header>
        <div className="grid gap-8 p-8">
          <section>
            <h2 className="mb-3 text-lg font-black text-[#5b21b6]">Our services</h2>
            <div className="grid gap-3 sm:grid-cols-2 print:grid-cols-2">
              {SERVICES.map(({ slug, title, short, icon: Icon }) => (
                <div key={slug} className="flex gap-3 rounded-xl border border-[#e9e3f5] p-3">
                  <Icon className="mt-0.5 size-5 shrink-0 text-[#7c3aed]" />
                  <div>
                    <p className="font-bold">{title}</p>
                    <p className="text-sm text-[#4b4560]">{short}</p>
                  </div>
                </div>
              ))}
            </div>
          </section>
          <section>
            <h2 className="mb-3 text-lg font-black text-[#5b21b6]">Packages</h2>
            <div className="grid gap-3 sm:grid-cols-4 print:grid-cols-4">
              {packages.map((p) => (
                <div key={p.slug} className="rounded-xl bg-[#f6f3fc] p-3">
                  <p className="font-bold">{p.name}</p>
                  <p className="text-lg font-black text-[#5b21b6]">{p.displayPrice === null ? "Ask for current price" : formatPackagePrice(p.displayPrice)}</p>
                  <p className="mb-2 text-xs text-[#4b4560]">{p.positioning}</p>
                  <ul className="grid gap-1 text-xs">
                    {p.features.slice(0, 4).map((f) => (
                      <li key={f} className="flex items-center gap-1.5">
                        <CheckCircle2 className="size-3 text-[#65a30d]" /> {f}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
            <p className="mt-2 text-xs text-[#4b4560]">
              Starting prices. {TERMS_TEXT.gst} {PUBLIC_HANDOVER_TEXT}
            </p>
          </section>
          <section>
            <h2 className="mb-3 text-lg font-black text-[#5b21b6]">How we work</h2>
            <ol className="grid gap-2 sm:grid-cols-5 print:grid-cols-5">
              {PROCESS.map((s, i) => (
                <li key={s.title} className="rounded-xl border border-[#e9e3f5] p-3 text-sm">
                  <span className="font-black text-[#7c3aed]">{i + 1}. </span>
                  <span className="font-semibold">{s.title}</span>
                </li>
              ))}
            </ol>
          </section>
          <section className="rounded-2xl bg-[#150b26] p-6 text-white">
            <p className="text-lg font-bold">
              {SITE_TEMPLATES.length}+ visual sample designs across {TEMPLATE_CATEGORIES.length} industries · Written quotes · Secure payment links
            </p>
            <p className="text-sm text-white/75">{PUBLIC_PAYMENT_NOTICE}</p>
            <div className="mt-3 grid gap-1 text-sm text-white/80">
              {contact.phone && <p>Phone: {contact.phone}</p>}
              {contact.email && <p>Email: {contact.email}</p>}
              {contact.address && <p>Address: {contact.address}</p>}
              {!contact.phone && !contact.email && <p>Get a free quote on our website — no login needed.</p>}
            </div>
          </section>
        </div>
      </article>
    </div>
  );
}
