import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { Eye, Search } from "lucide-react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { ScaledPreview } from "@/components/site-templates/scaled-preview";
import { CATEGORY_LABELS, CATEGORY_LABELS_HI, isCategory } from "@/lib/domain/page-templates";
import { searchTemplates, SITE_TEMPLATES, TEMPLATE_CATEGORIES } from "@/lib/site-templates/catalog";
import { categoryIcon } from "../site-data";

export const metadata: Metadata = {
  title: "Website designs — ZEP Tech Solution",
  description: "Browse ready website designs for gyms, restaurants, clinics, salons, hotels, shops and more. Open a live demo and ask for a free quote.",
};

function one(v: string | string[] | undefined) {
  return (Array.isArray(v) ? v[0] : v)?.slice(0, 80) ?? "";
}

export default async function DesignsPage({ searchParams }: PageProps<"/designs">) {
  const sp = await searchParams;
  const q = one(sp.q).trim();
  const rawCategory = one(sp.category);
  const category = rawCategory && isCategory(rawCategory) && rawCategory !== "other" ? rawCategory : "";
  const results = searchTemplates(q, category);
  const chip = (active: boolean) =>
    cn(
      "flex items-center gap-2 rounded-full border px-4 py-2 text-sm whitespace-nowrap transition",
      active ? "border-primary bg-primary text-primary-foreground" : "border-white/12 bg-white/5 text-white/80 hover:border-white/30 hover:text-white",
    );
  const href = (c: string) => {
    const p = new URLSearchParams();
    if (c) p.set("category", c);
    if (q) p.set("q", q);
    const s = p.toString();
    return s ? `/designs?${s}` : "/designs";
  };

  return (
    <div className="mx-auto grid max-w-6xl gap-8 px-4 py-14">
      <div className="grid gap-3 text-center">
        <p className="text-xs font-bold tracking-[0.2em] text-primary uppercase">Website designs</p>
        <h1 className="text-4xl font-extrabold tracking-tight text-balance sm:text-5xl">Find a design you love</h1>
        <p className="mx-auto max-w-2xl text-white/65">
          {SITE_TEMPLATES.length} designs for {TEMPLATE_CATEGORIES.length} industries. Every demo uses fictional sample content — your site will carry your own
          name, photos and details.
        </p>
      </div>

      <Form action="/designs" className="relative mx-auto w-full max-w-xl" role="search">
        {category && <input type="hidden" name="category" value={category} />}
        <Search className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-white/40" aria-hidden />
        <input
          type="search"
          name="q"
          defaultValue={q}
          placeholder="Search: luxury, booking, menu, Hindi…"
          aria-label="Search designs"
          className="h-13 w-full rounded-full border border-white/12 bg-[#1c1331] pr-28 pl-12 text-base text-white placeholder:text-white/35 outline-none focus:border-[#8b5cf6] focus:ring-3 focus:ring-[#8b5cf6]/30"
        />
        <Button type="submit" className="absolute top-1/2 right-1.5 h-10 -translate-y-1/2 rounded-full px-5">
          Search
        </Button>
      </Form>

      <nav aria-label="Categories" className="-mx-4 overflow-x-auto px-4 pb-1">
        <ul className="flex w-max gap-2 lg:w-auto lg:flex-wrap lg:justify-center">
          <li>
            <Link href={href("")} className={chip(!category)} aria-current={!category ? "page" : undefined}>
              All designs
            </Link>
          </li>
          {TEMPLATE_CATEGORIES.map((c) => {
            const Icon = categoryIcon(c);
            return (
              <li key={c}>
                <Link href={href(c)} className={chip(category === c)} aria-current={category === c ? "page" : undefined}>
                  <Icon className="size-4" /> {CATEGORY_LABELS[c]}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      {category && (
        <p className="text-center text-sm text-white/55" lang="hi">
          {CATEGORY_LABELS_HI[category]}
        </p>
      )}

      {results.length === 0 ? (
        <div className="grid justify-items-center gap-3 rounded-3xl border border-white/10 bg-[#1c1331] p-12 text-center">
          <p className="text-lg font-semibold">No designs match “{q}”.</p>
          <p className="text-white/60">Try another word, or ask us for a fully custom design.</p>
          <div className="flex flex-wrap justify-center gap-2">
            <Button asChild variant="outline" className="rounded-full border-white/20 bg-transparent text-white hover:bg-white/10 hover:text-white">
              <Link href={href(category)}>Clear search</Link>
            </Button>
            <Button asChild className="rounded-full">
              <Link href="/?service=website#quote">Ask for a custom design</Link>
            </Button>
          </div>
        </div>
      ) : (
        <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {results.map((t) => (
            <li key={t.id} className="min-w-0">
              <article className="group flex h-full flex-col overflow-hidden rounded-3xl border border-white/10 bg-[#1c1331] transition hover:border-[#8b5cf6]/60 hover:shadow-2xl hover:shadow-[#7c3aed]/20">
                {/* Not a link: the preview contains the sample site's own anchors (nested <a> is invalid). */}
                <div className="overflow-hidden">
                  <div className="transition duration-500 group-hover:scale-[1.03]">
                    <ScaledPreview template={t} />
                  </div>
                </div>
                <div className="flex flex-1 flex-col gap-3 p-5">
                  <div>
                    <p className="text-xs font-semibold text-primary">{CATEGORY_LABELS[t.category]}</p>
                    <h2 className="text-lg font-bold">{t.name}</h2>
                    <p className="text-sm text-white/60">{t.style}</p>
                  </div>
                  <p className="line-clamp-2 text-sm text-white/70">{t.description}</p>
                  <ul className="flex flex-wrap gap-1.5">
                    {t.features.slice(0, 3).map((f) => (
                      <li key={f} className="rounded-full bg-white/8 px-2.5 py-1 text-xs text-white/70">
                        {f}
                      </li>
                    ))}
                  </ul>
                  <div className="mt-auto flex flex-wrap gap-2 pt-2">
                    <Button asChild size="sm" variant="outline" className="rounded-full border-white/20 bg-transparent text-white hover:bg-white/10 hover:text-white">
                      <Link href={`/demo/${t.slug}`} target="_blank">
                        <Eye /> Live demo
                      </Link>
                    </Button>
                    <Button asChild size="sm" className="rounded-full">
                      <Link href={`/?design=${t.id}&category=${t.category}#quote`}>I like this design</Link>
                    </Button>
                  </div>
                </div>
              </article>
            </li>
          ))}
        </ul>
      )}

      <div className="grid justify-items-center gap-3 rounded-3xl border border-white/10 bg-gradient-to-r from-[#2a1650] to-[#1c1331] p-10 text-center">
        <h2 className="text-2xl font-bold">Want something completely your own?</h2>
        <p className="max-w-xl text-white/65">We also design fully custom websites and software. Tell us your idea and we will suggest the best approach.</p>
        <Button asChild size="lg" className="rounded-full px-7 uppercase">
          <Link href="/?service=website#quote">Get a free quote</Link>
        </Button>
      </div>
    </div>
  );
}
