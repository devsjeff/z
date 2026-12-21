import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { ArrowRight, Eye, Search, X } from "lucide-react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { TemplateThumbnail } from "@/components/site-templates/template-thumbnail";
import { CATEGORY_LABELS, CATEGORY_LABELS_HI, isCategory } from "@/lib/domain/page-templates";
import { DESIGN_TIER_LABELS, DESIGN_TIERS, formatPackagePrice, getTemplatePackage, getWebsitePackage, type DesignTier } from "@/lib/domain/website-packages";
import { searchTemplates, SITE_TEMPLATES, TEMPLATE_CATEGORIES } from "@/lib/site-templates/catalog";
import { latestTemplates, STYLE_LABELS, STYLE_TAGS, templateStyles, templateTier, type StyleTag } from "@/lib/site-templates/tiers";
import type { SiteTemplate } from "@/lib/site-templates/types";
import { getAppOrigin } from "@/lib/app-url";
import { TemplateShareButtons } from "@/components/site-templates/template-share-buttons";
import { getDisplayPackages } from "@/lib/queries/display-packages";
import { OrderSteps } from "../order-steps";
import { categoryIcon } from "../site-data";

export const metadata: Metadata = {
  title: "Website designs",
  description: "Browse visual sample designs for informational business websites and request a written quote. Samples use fictional content.",
  alternates: { canonical: "/designs" },
};

/** Cards rendered per step. Each card is a scaled website, so phones get a few at a time. */
const PAGE_SIZE = 12;

function one(v: string | string[] | undefined) {
  return (Array.isArray(v) ? v[0] : v)?.slice(0, 80) ?? "";
}

/** Cheapest package whose recommended tiers include this design's tier. */
function packageFor(t: SiteTemplate) {
  return getTemplatePackage(templateTier(t));
}

export default async function DesignsPage({ searchParams }: PageProps<"/designs">) {
  const sp = await searchParams;
  // Public samples can use the visitor's browser origin if no canonical URL is configured.
  const appOrigin = await getAppOrigin().catch(() => "");
  const livePackages = await getDisplayPackages();
  const q = one(sp.q).trim();
  const rawCategory = one(sp.category);
  const category = rawCategory && isCategory(rawCategory) && rawCategory !== "other" ? rawCategory : "";
  const pkg = getWebsitePackage(one(sp.package));
  const rawTier = one(sp.tier);
  const tierFilter = (DESIGN_TIERS as readonly string[]).includes(rawTier) ? (rawTier as DesignTier) : "";
  const rawStyle = one(sp.style);
  const styleFilter = (STYLE_TAGS as readonly string[]).includes(rawStyle) ? (rawStyle as StyleTag) : "";
  const sort = one(sp.sort) === "newest" ? "newest" : "recommended";
  const showAll = one(sp.all) === "1";

  let results = searchTemplates(q, category);
  // With a package chosen, show designs that suit it unless the customer asks for all.
  if (pkg && !showAll && !tierFilter) results = results.filter((t) => pkg.designTiers.includes(templateTier(t)));
  if (tierFilter) results = results.filter((t) => templateTier(t) === tierFilter);
  if (styleFilter) results = results.filter((t) => templateStyles(t).includes(styleFilter));
  if (sort === "newest") results = latestTemplates(results, results.length);
  else if (!category) {
    // Give each industry a turn before repeating one on the gallery's opening row.
    const seen = new Map<string, number>();
    results = results
      .map((template) => {
        const rank = seen.get(template.category) ?? 0;
        seen.set(template.category, rank + 1);
        return { template, rank };
      })
      .sort((a, b) => a.rank - b.rank)
      .map((item) => item.template);
  }
  const shown = Math.min(Math.max(Number.parseInt(one(sp.n), 10) || PAGE_SIZE, PAGE_SIZE), results.length);
  const visible = results.slice(0, shown);

  const params = { q, category, package: pkg?.slug ?? "", tier: tierFilter, style: styleFilter, sort: sort === "newest" ? "newest" : "", all: showAll ? "1" : "" };
  const href = (over: Partial<typeof params>) => {
    const p = new URLSearchParams(Object.entries({ ...params, ...over }).filter(([, v]) => v));
    const s = p.toString();
    return s ? `/designs?${s}` : "/designs";
  };
  const chip = (active: boolean) =>
    cn(
      "flex items-center gap-2 rounded-full border px-4 py-2 text-sm whitespace-nowrap transition",
      active ? "border-primary bg-primary text-primary-foreground" : "border-white/12 bg-white/5 text-white/80 hover:border-white/30 hover:text-white",
    );
  const smallChip = (active: boolean) =>
    cn(
      "rounded-full border px-3 py-1.5 text-xs whitespace-nowrap transition",
      active ? "border-[#8b5cf6] bg-[#8b5cf6]/25 text-white" : "border-white/12 text-white/70 hover:text-white",
    );
  const enquiryHrefFor = (t: SiteTemplate) =>
    `/contact?service=website&package=${(pkg?.designTiers.includes(templateTier(t)) ? pkg : packageFor(t)).slug}&design=${t.id}&category=${t.category}#form`;

  return (
    <div className="mx-auto grid max-w-7xl grid-cols-1 gap-5 px-4 py-10">
      {pkg && <OrderSteps current={2} packageSlug={pkg.slug} />}
      <div className="grid gap-3 text-center">
        <p className="text-xs font-bold tracking-[0.2em] text-primary uppercase">{pkg ? "Step 2 · Choose a design" : "Website designs"}</p>
        <h1 className="text-4xl font-semibold tracking-[-0.025em] text-balance sm:text-5xl">{pkg ? `Pick a design for your ${pkg.name}` : "Find a design you love"}</h1>
        <p className="mx-auto max-w-2xl text-white/65">
          {SITE_TEMPLATES.length} sample sites across {TEMPLATE_CATEGORIES.length} industries. Open a preview to explore each page, then share your pick or ask for a quote.
        </p>
        {pkg && (
          <p className="mx-auto flex flex-wrap items-center justify-center gap-2 rounded-full border border-primary/40 bg-primary/10 px-4 py-2 text-sm">
            Package selected: <strong>{pkg.name}</strong>
            <Link href="/pricing" className="text-primary underline">
              change
            </Link>
          </p>
        )}
      </div>

      <Form action="/designs" className="mx-auto flex w-full max-w-xl items-center gap-2" role="search">
        {Object.entries(params)
          .filter(([k, v]) => k !== "q" && v)
          .map(([k, v]) => (
            <input key={k} type="hidden" name={k} value={v} />
          ))}
        <span className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-white/40" aria-hidden />
          <input
          key={q}
          type="search"
          name="q"
          defaultValue={q}
          placeholder="Search: luxury, menu, clean, dark…"
          aria-label="Search designs"
          className="h-13 w-full rounded-full border border-white/12 bg-[#1c1331] pr-4 pl-12 text-base text-white placeholder:text-white/35 outline-none focus:border-[#8b5cf6] focus:ring-3 focus:ring-[#8b5cf6]/30"
          />
        </span>
        <Button type="submit" className="h-13 shrink-0 rounded-full px-5">
          Search
        </Button>
      </Form>

      <nav aria-label="Categories" className="-mx-4 overflow-x-auto px-4 pb-1">
        <ul className="flex w-max gap-2 lg:w-auto lg:flex-wrap lg:justify-center">
          <li>
            <Link href={href({ category: "" })} className={chip(!category)} aria-current={!category ? "page" : undefined}>
              All businesses
            </Link>
          </li>
          {TEMPLATE_CATEGORIES.map((c) => {
            const Icon = categoryIcon(c);
            return (
              <li key={c}>
                <Link href={href({ category: c })} className={chip(category === c)} aria-current={category === c ? "page" : undefined}>
                  <Icon className="size-4" /> {CATEGORY_LABELS[c]}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <details open={Boolean(tierFilter || styleFilter || sort==="newest")} className="rounded-2xl border border-white/10 bg-[#140c27] px-4 py-3">
        <summary className="cursor-pointer text-sm font-medium text-white/85">Filter by style or level, or sort designs</summary>
        <div className="mt-4 grid gap-3 sm:grid-cols-[auto_1fr] sm:items-center">
        <span className="text-xs font-semibold tracking-wider text-white/50 uppercase">Level</span>
        <div className="flex flex-wrap gap-2">
          <Link href={href({ tier: "" })} className={smallChip(!tierFilter)}>
            {pkg && !showAll ? "Suits my package" : "Any level"}
          </Link>
          {DESIGN_TIERS.map((t) => (
            <Link key={t} href={href({ tier: t })} className={smallChip(tierFilter === t)}>
              {DESIGN_TIER_LABELS[t]}
            </Link>
          ))}
        </div>
        <span className="text-xs font-semibold tracking-wider text-white/50 uppercase">Style</span>
        <div className="flex flex-wrap gap-2">
          <Link href={href({ style: "" })} className={smallChip(!styleFilter)}>
            Any style
          </Link>
          {STYLE_TAGS.map((s) => (
            <Link key={s} href={href({ style: s })} className={smallChip(styleFilter === s)}>
              {STYLE_LABELS[s]}
            </Link>
          ))}
        </div>
        <span className="text-xs font-semibold tracking-wider text-white/50 uppercase">Sort</span>
        <div className="flex flex-wrap items-center gap-2">
          <Link href={href({ sort: "" })} className={smallChip(sort === "recommended")}>
            Recommended
          </Link>
          <Link href={href({ sort: "newest" })} className={smallChip(sort === "newest")}>
            Newest
          </Link>
          {!(q || category) && (tierFilter || styleFilter) && (
            <Link href={href({ q: "", category: "", tier: "", style: "" })} className="ml-auto inline-flex items-center gap-1 text-xs text-white/60 hover:text-white">
              <X className="size-3.5" /> Clear filters
            </Link>
          )}
        </div>
      </div>
      </details>

      {category && (
        <p className="text-center text-sm text-white/55" lang="hi">
          {CATEGORY_LABELS_HI[category]}
        </p>
      )}

      <p className="text-sm text-white/70" aria-live="polite">
        {(q || category) && <Link className="mr-3 text-primary underline" href={href({q:"",category:"",style:"",tier:""})}>Clear filters</Link>}
        Showing {shown < results.length ? `${shown} of ${results.length}` : results.length} design{results.length === 1 ? "" : "s"}
        {pkg && !showAll && !tierFilter && (
          <>
            {" "}
            that suit {pkg.name} ·{" "}
            <Link href={href({ all: "1" })} className="text-primary underline">
              show all designs
            </Link>
          </>
        )}
      </p>

      {results.length === 0 ? (
        <div className="grid justify-items-center gap-3 rounded-3xl border border-white/10 bg-[#1c1331] p-12 text-center">
          <p className="text-lg font-semibold">No designs match these filters.</p>
          <p className="text-white/60">Try another word or filter, or ask us about a custom website design.</p>
          <div className="flex flex-wrap justify-center gap-2">
            <Button asChild variant="outline" className="rounded-full border-white/20 bg-transparent text-white hover:bg-white/10 hover:text-white">
              <Link href={href({ q: "", category:"", tier: "", style: "" })}>Clear filters</Link>
            </Button>
            <Button asChild className="rounded-full">
              <Link href="/contact?service=website&package=premium-custom&design=custom#form">Ask about a custom design</Link>
            </Button>
          </div>
        </div>
      ) : (
        <ul className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3">
          {visible.map((t) => {
            const tier = templateTier(t);
            const suggestedPackage = pkg?.designTiers.includes(tier) ? pkg : packageFor(t);
            const livePrice = livePackages.find((item) => item.slug === suggestedPackage.slug);
            return (
              <li key={t.id} className="min-w-0">
                <article className="group flex h-full flex-col overflow-hidden rounded-3xl border border-white/10 bg-[#1c1331] transition hover:border-[#8b5cf6]/60 hover:shadow-2xl hover:shadow-[#7c3aed]/20">
                  {/* Place the link over the inert preview so anchors are never nested. */}
                  <div className="relative overflow-hidden">
                    <div className="transition duration-500 group-hover:scale-[1.03]">
                      <TemplateThumbnail template={t} />
                    </div>
                    <span
                      className={cn(
                        "absolute top-1.5 right-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold shadow",
                        tier === "premium" ? "bg-[#c6f432] text-[#150b26]" : tier === "standard" ? "bg-[#8b5cf6] text-white" : "bg-white text-[#150b26]",
                      )}
                    >
                      {DESIGN_TIER_LABELS[tier]}
                    </span>
                    <Link href={`/demo/${t.slug}`} target="_blank" rel="noopener noreferrer" aria-label={`Open ${t.name} preview in a new tab`} className="absolute inset-0 rounded-t-3xl focus-visible:ring-4 focus-visible:ring-primary focus-visible:ring-inset"/>
                  </div>
                  <div className="flex flex-1 flex-col gap-3 p-5">
                    <div>
                      <p className="text-xs font-semibold text-primary">{CATEGORY_LABELS[t.category]}</p>
                      <h2 className="text-lg font-bold">{t.name}</h2>
                      <p className="text-sm text-white/60">{t.style}</p>
                    </div>
                    <details className="text-sm text-white/70"><summary className="cursor-pointer hover:text-white">{t.pageMode==="multi"?`${t.pages.length} pages`:"Single page"} · View sections</summary><p className="mt-2 text-xs leading-relaxed">{t.pageMode==="multi"?t.pages.join(" · "):t.sections.map(s=>s.title).join(" · ")}</p></details>
                    <div className="rounded-xl border border-[#c6f432]/35 bg-[#c6f432]/[.08] px-4 py-3">
                      <p className="text-xs font-semibold tracking-wide text-white/65 uppercase">
                        {livePrice?.mode === "quote" ? "Scope-based package price" : "Fixed package price"}
                      </p>
                      <p className="mt-1 text-lg font-extrabold text-[#d8ff69]">
                        {livePrice?.displayPrice !== null && livePrice?.displayPrice !== undefined
                          ? `${livePrice.mode === "quote" ? "From " : ""}${formatPackagePrice(livePrice.displayPrice)}`
                          : "Price temporarily unavailable"}
                      </p>
                      <p className="text-xs text-white/65">
                        {suggestedPackage.name} · {livePrice?.mode === "quote" ? "Written scope confirmed before payment" : "Listed scope and price are fixed; 30% booking payment, balance after approved preview"}
                      </p>
                    </div>
                    <ul className="flex flex-wrap gap-1.5">
                      {templateStyles(t).map((s) => (
                        <li key={s} className="rounded-full bg-white/8 px-2.5 py-1 text-xs text-white/70">
                          {STYLE_LABELS[s]}
                        </li>
                      ))}
                    </ul>
                    <div className="mt-auto flex flex-wrap gap-2 pt-2">
                      <Button asChild size="sm" variant="outline" className="rounded-full border-white/20 bg-transparent text-white hover:bg-white/10 hover:text-white">
                        <Link href={`/demo/${t.slug}`} target="_blank" rel="noopener noreferrer">
                          <Eye /> Sample preview
                        </Link>
                      </Button>
                      <Button asChild size="sm" className="rounded-full">
                        <Link href={enquiryHrefFor(t)}>
                          Ask about this design <ArrowRight />
                        </Link>
                      </Button>
                    </div>
                    <details className="text-sm text-white/70">
                      <summary className="cursor-pointer hover:text-white">Share design</summary>
                      <TemplateShareButtons className="mt-3" origin={appOrigin} slug={t.slug} title={t.name} />
                    </details>
                    <p className="text-[11px] text-white/45">
                      Prices inside the demo are fictional. The package price is checked before payment.
                    </p>
                  </div>
                </article>
              </li>
            );
          })}
        </ul>
      )}
      {shown < results.length && (
        <div className="flex justify-center">
          <Button asChild variant="outline" className="rounded-full border-white/20 bg-transparent text-white hover:bg-white/10 hover:text-white">
            <Link href={`${href({})}${href({}).includes("?") ? "&" : "?"}n=${shown + PAGE_SIZE}`} scroll={false}>
              Show {Math.min(PAGE_SIZE, results.length - shown)} more designs
            </Link>
          </Button>
        </div>
      )}

      <div className="grid justify-items-center gap-3 rounded-3xl border border-white/10 bg-gradient-to-r from-[#2a1650] to-[#1c1331] p-10 text-center">
        <h2 className="text-2xl font-bold">Want a design made only for you?</h2>
        <p className="max-w-xl text-white/65">Tell us the page count, style and content you need. We will confirm what is included and provide a written quote before work starts.</p>
        <div className="flex flex-wrap justify-center gap-3">
          <Button asChild size="lg" className="rounded-full px-7">
            <Link href="/contact?service=website&package=premium-custom&design=custom#form">Request a custom website quote</Link>
          </Button>
          <Button asChild size="lg" variant="outline" className="rounded-full border-white/25 bg-transparent px-7">
            <Link href="/pricing">Compare website packages</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
