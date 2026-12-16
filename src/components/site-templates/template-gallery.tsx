"use client";

import { NotListedHint } from "@/components/workspace/sales-kit";
import { useMemo, useState } from "react";
import Link from "next/link";
import { Check, Copy, Download, ExternalLink, Eye, MessageCircle, PencilRuler, Search } from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { CATEGORY_LABELS, CATEGORY_LABELS_HI, type BusinessCategory } from "@/lib/domain/page-templates";
import { demoPath, searchTemplates, TEMPLATE_CATEGORIES } from "@/lib/site-templates/catalog";
import { templateTier } from "@/lib/site-templates/tiers";
import { formatPackagePrice, getTemplatePackage, type DesignTier } from "@/lib/domain/website-packages";
import { VISUAL_LOOKS, VISUAL_LOOK_LABELS, type SiteTemplate, type VisualLook } from "@/lib/site-templates/types";

type WebsiteTier = DesignTier | "custom";
const WEBSITE_TIER_LABELS: Record<WebsiteTier, string> = { basic: "Basic", standard: "Standard", premium: "Premium", custom: "Custom" };
const WEBSITE_TIER_DETAILS: Record<WebsiteTier, string> = { basic: "A focused, mobile-friendly website for essential business information.", standard: "A complete multi-section site for a growing business.", premium: "A larger, editorial design with advanced flows and premium visual detail.", custom: "A bespoke website up to 10 pages at the published fixed package price; features outside this scope need a separate written quote." };
import { PreviewFrame } from "./preview-frame";
import { ScaledPreview } from "./scaled-preview";

/** Public customer link for a design; with the agent's referral code it credits the enquiry to them. */
export function customerLink(slug: string, shareCode?: string | null): string {
  const base = `${window.location.origin}${demoPath(slug)}`;
  return shareCode && /^[A-Z0-9]{8}$/.test(shareCode) ? `${base}?ref=${shareCode}` : base;
}

export function copyCustomerLink(slug: string, shareCode?: string | null) {
  const url = customerLink(slug, shareCode);
  void navigator.clipboard.writeText(url).then(
    () => toast.success("Customer preview link copied — it shows sample content only."),
    () => toast.error(`Could not copy. The link is ${url}`),
  );
}

function selectHref(templateId: string, returnProjectId: string | null | undefined) {
  return returnProjectId ? `/projects/${returnProjectId}/edit?template=${templateId}` : `/projects/new?template=${templateId}`;
}

function whatsappTemplateHref(slug: string, shareCode?: string | null) {
  const url = customerLink(slug, shareCode);
  return `https://wa.me/?text=${encodeURIComponent(`Take a look at this website design sample: ${url}`)}`;
}

type BrowseProps = {
  mode: "browse";
  initialCategory?: BusinessCategory | "";
  canSelect: boolean;
  salesLeadMode?: boolean;
  salesOrderMode?: boolean;
  returnProjectId?: string | null;
  canDownloadAll?: boolean;
  downloadableTemplateIds?: string[];
  initialTier?: WebsiteTier | "";
  /** The signed-in agent's referral code: copied links credit enquiries to them. */
  shareCode?: string | null;
  /** Current package prices loaded server-side from the package database. */
  packagePrices?: Record<string, number | null>;
};

type PickProps = {
  mode: "pick";
  category: BusinessCategory | "";
  designMode: "template" | "custom" | "";
  selectedId: string | null;
  packageTier: WebsiteTier | "";
  onSelectTier: (tier: WebsiteTier | "") => void;
  onSelectTemplate: (template: SiteTemplate) => void;
  onSelectCustom: () => void;
  /** Current package prices loaded server-side from the package database. */
  packagePrices?: Record<string, number | null>;
};

export function TemplateGallery(props: BrowseProps | PickProps) {
  const [query, setQuery] = useState("");
  const [look, setLook] = useState<VisualLook | "">("");
  const [browseCategory, setBrowseCategory] = useState<BusinessCategory | "">(props.mode === "browse" ? (props.initialCategory ?? "") : "");
  const [browseTier, setBrowseTier] = useState<WebsiteTier | "">(props.mode === "browse" ? (props.initialTier ?? "") : "");
  const [previewing, setPreviewing] = useState<SiteTemplate | null>(null);
  const category = props.mode === "pick" ? props.category : browseCategory;
  const activeTier = props.mode === "pick" ? props.packageTier : browseTier;
  const filterKey = `${query}\u0000${category}\u0000${look}\u0000${activeTier}`;
  const [visibleState, setVisibleState] = useState({ filterKey, count: 12 });
  const results = useMemo(() => searchTemplates(query, category, look).filter((t) => !activeTier || templateTier(t) === activeTier), [query, category, look, activeTier]);
  const visibleCount = visibleState.filterKey === filterKey ? visibleState.count : 12;
  const visibleResults = results.slice(0, visibleCount);
  const canDownload = (template: SiteTemplate) => props.mode === "browse" && (props.canDownloadAll === true || props.downloadableTemplateIds?.includes(template.id) === true);

  return (
    <div className="grid gap-4">
      {props.mode === "browse" && props.salesOrderMode && (
        <section className="grid gap-3 rounded-2xl border-2 border-primary/50 bg-primary/5 p-4 sm:p-5" aria-labelledby="sales-order-guide">
          <div>
            <h2 id="sales-order-guide" className="text-lg font-black">Customer ready to order?</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Pick the design and fixed package price you discussed. You will add the customer details and website brief next, then share the official ZEP payment link. Do not collect money yourself.
            </p>
          </div>
          <NotListedHint where="design" />
          <ol className="grid gap-2 text-sm sm:grid-cols-3">
            <li className="rounded-xl border bg-background/70 p-3"><strong>1. Choose a design</strong><br /><span className="text-muted-foreground">Share the sample first if needed.</span></li>
            <li className="rounded-xl border bg-background/70 p-3"><strong>2. Add customer details</strong><br /><span className="text-muted-foreground">Complete the website brief after.</span></li>
            <li className="rounded-xl border bg-background/70 p-3"><strong>3. Share payment link</strong><br /><span className="text-muted-foreground">Work starts after booking is confirmed.</span></li>
          </ol>
        </section>
      )}
      <div className="grid gap-3">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search designs — e.g. dark, menu, WhatsApp, pricing"
            aria-label="Search templates"
            className="h-11 pl-9 text-base"
          />
        </div>
        <div className="grid gap-2">
          {props.mode === "browse" && <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Website package</p>}
          <div className={cn("-mx-1 flex gap-2 overflow-x-auto px-1 pb-1", props.mode === "pick" && "hidden")} role="group" aria-label="Filter by website package">
            {props.mode === "browse" ? (
              <>
                <CategoryChip active={browseTier === ""} onClick={() => setBrowseTier("")} label="All packages" />
                {(["basic", "standard", "premium", "custom"] as const).map((tier) => (
                  <CategoryChip key={tier} active={browseTier === tier} onClick={() => setBrowseTier(tier)} label={WEBSITE_TIER_LABELS[tier]} />
                ))}
              </>
            ) : null}
          </div>
          {props.mode === "pick" ? (
            <PlanPicker tier={props.packageTier} onSelect={props.onSelectTier} prices={props.packagePrices ?? {}} />
          ) : (
            <p className="text-xs text-muted-foreground">Each design card shows its recommended package price. The server checks the package and template match before creating any order or payment.</p>
          )}
        </div>
        {props.mode === "browse" && activeTier && (
          <div className={cn("rounded-xl border p-4", activeTier === "premium" ? "border-amber-500/40 bg-amber-500/5" : "bg-muted/35")}>
            <p className="font-semibold">{WEBSITE_TIER_LABELS[activeTier]} website package</p>
            <p className="mt-1 text-sm text-muted-foreground">{WEBSITE_TIER_DETAILS[activeTier]}</p>
            <p className="mt-2 text-sm font-bold">Packages: ₹4,000 Basic · ₹5,000 Standard · ₹9,000 Next.js · ₹16,000 custom</p>
          </div>
        )}
        {props.mode === "browse" && (
          <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1" role="group" aria-label="Filter by business category">
            <CategoryChip active={browseCategory === ""} onClick={() => setBrowseCategory("")} label="All" />
            {TEMPLATE_CATEGORIES.map((c) => (
              <CategoryChip key={c} active={browseCategory === c} onClick={() => setBrowseCategory(c)} label={CATEGORY_LABELS[c]} hi={CATEGORY_LABELS_HI[c]} />
            ))}
          </div>
        )}
        <div className="grid gap-2">
          <p className="text-xs font-medium text-muted-foreground">Browse by visual style</p>
          <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1" role="group" aria-label="Filter by visual style">
            <CategoryChip active={look === ""} onClick={() => setLook("")} label="All looks" />
            {VISUAL_LOOKS.map((item) => (
              <CategoryChip key={item} active={look === item} onClick={() => setLook(item)} label={VISUAL_LOOK_LABELS[item]} />
            ))}
          </div>
        </div>
        <p className="text-sm text-muted-foreground" aria-live="polite">
          {results.length} {results.length === 1 ? "design" : "designs"}
          {category && category !== "other" ? ` for ${CATEGORY_LABELS[category]}` : ""}
          {look ? ` · ${VISUAL_LOOK_LABELS[look]}` : ""}
          {props.mode === "pick" && category === "other" ? " — all categories shown for other businesses" : ""}
        </p>
      </div>

      {props.mode === "pick" && !props.packageTier ? (
        <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
          Choose the website plan above first. Matching designs appear here.
        </p>
      ) : (
      <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-2">
        {props.mode === "pick" && activeTier === "custom" && (
          <CustomDesignCard selected={props.designMode === "custom"} onSelect={props.onSelectCustom} price={props.packagePrices?.["premium-custom"] ?? null} />
        )}
        {props.mode === "browse" && activeTier === "custom" && (
          <CustomBrowseCard canSelect={props.canSelect} returnProjectId={props.returnProjectId} price={props.packagePrices?.["premium-custom"] ?? null} />
        )}
        {visibleResults.map((t) => {
          const selected = props.mode === "pick" && props.designMode === "template" && props.selectedId === t.id;
          const tier = templateTier(t);
          const suggestedPackage = getTemplatePackage(tier);
          return (
            <article
              key={t.id}
              className={cn(
                "flex flex-col overflow-hidden rounded-2xl border bg-card shadow-xs transition-shadow [content-visibility:auto] hover:shadow-lg",
                selected && "border-primary ring-3 ring-primary/30",
                tier === "premium" && "sm:col-span-2",
              )}
            >
              <button
                type="button"
                onClick={() => setPreviewing(t)}
                className="block text-left focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                aria-label={`Preview ${t.name}`}
              >
                <ScaledPreview template={t} aspectRatio="16 / 9" />
              </button>
              <div className="flex flex-1 flex-col gap-2 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="grid gap-1">
                    <span className={cn("w-fit rounded-full px-2.5 py-1 text-xs font-bold uppercase tracking-wide", tier === "premium" ? "bg-amber-500/15 text-amber-700 dark:text-amber-300" : "bg-muted text-muted-foreground")}>{WEBSITE_TIER_LABELS[tier]} website</span>
                    <h3 className="text-lg leading-snug font-semibold">{t.name}</h3>
                  </div>
                  {selected && (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-primary px-2 py-0.5 text-xs font-semibold text-primary-foreground">
                      <Check className="size-3" aria-hidden /> Selected
                    </span>
                  )}
                </div>
                <p className="text-xs font-medium text-primary">{CATEGORY_LABELS[t.category]}</p>
                <p className="text-sm text-muted-foreground">{t.style}</p>
                <p className="text-xs text-muted-foreground">
                  <span className="font-medium text-foreground">Best for:</span> {t.idealFor}
                </p>
                <p className="text-xs text-muted-foreground">
                  {t.pageMode === "multi" ? (
                    <><span className="font-medium text-foreground">{t.pages.length} separate pages:</span> {t.pages.join(" · ")}</>
                  ) : <span className="font-medium text-foreground">Single-page preview · Starter-friendly</span>}
                </p>
                <div className="rounded-xl border border-primary/25 bg-primary/5 px-4 py-3">
                  <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Fixed package price</p>
                  <p className="mt-1 text-lg font-extrabold">
                    {suggestedPackage && props.packagePrices?.[suggestedPackage.slug] != null
                      ? formatPackagePrice(props.packagePrices[suggestedPackage.slug]!)
                      : "Price temporarily unavailable"}
                  </p>
                  <p className="text-xs text-muted-foreground">{suggestedPackage.name} · 30% booking payment; remaining balance after preview approval.</p>
                  <p className="mt-1 text-xs text-muted-foreground">Prices inside the design are fictional sample business prices, separate from this website package.</p>
                </div>
                <ul className="flex flex-wrap gap-1.5 pt-1">
                  {t.features.slice(0, 4).map((f) => (
                    <li key={f} className="rounded-full bg-muted px-2 py-0.5 text-[11px]">
                      {f}
                    </li>
                  ))}
                </ul>
                <div className="mt-auto flex flex-wrap gap-2 pt-3">
                  {props.mode === "pick" ? (
                    <>
                      <Button type="button" variant="outline" size="lg" onClick={() => setPreviewing(t)}>
                        <Eye /> Preview
                      </Button>
                      <Button type="button" size="lg" variant={selected ? "secondary" : "default"} onClick={() => props.onSelectTemplate(t)}>
                        {selected ? "Design selected" : "Use this design"}
                      </Button>
                    </>
                  ) : (
                    <>
                      <Button variant="outline" size="lg" asChild>
                        <Link href={`/templates/${t.slug}${props.returnProjectId ? `?project=${props.returnProjectId}` : ""}`}>
                          <Eye /> Preview
                        </Link>
                      </Button>
                      {canDownload(t) && <Button variant="outline" size="lg" asChild>
                        <a href={`/api/templates/${t.slug}/download`} download>
                          <Download /> Source
                        </a>
                      </Button>}
                      {props.canSelect && !props.salesLeadMode && (
                        <Button size="lg" asChild>
                          <Link href={selectHref(t.id, props.returnProjectId)}>Select template</Link>
                        </Button>
                      )}
                      {props.salesLeadMode && (
                        <Button size="lg" asChild>
                          <Link href={`/leads/new?intent=project&template=${encodeURIComponent(t.id)}`}>{props.salesOrderMode ? "Make order" : "Start order"}</Link>
                        </Button>
                      )}
                      <Button variant="ghost" size="lg" onClick={() => copyCustomerLink(t.slug, props.mode === "browse" ? props.shareCode : null)} aria-label={`Copy customer preview link for ${t.name}`}>
                        <Copy /> Copy link
                      </Button>
                      {props.salesLeadMode && (
                        <Button variant="ghost" size="lg" asChild>
                          <a href={whatsappTemplateHref(t.slug, props.shareCode)} target="_blank" rel="noopener noreferrer">
                            <MessageCircle /> WhatsApp
                          </a>
                        </Button>
                      )}
                    </>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </div>
      )}

      {!(props.mode === "pick" && !props.packageTier) && visibleCount < results.length && (
        <div className="flex justify-center">
          <Button type="button" variant="outline" onClick={() => setVisibleState({ filterKey, count: Math.min(visibleCount + 12, results.length) })}>
            Show {Math.min(12, results.length - visibleCount)} more designs
          </Button>
        </div>
      )}

      {!(props.mode === "pick" && !props.packageTier) && results.length === 0 && (
        <p className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
          {activeTier === "custom" ? "Custom websites are designed from your brief without a template." : `No ${activeTier ? `${WEBSITE_TIER_LABELS[activeTier]} ` : ""}designs match “${query}”. Try another search.`}
        </p>
      )}

      <Dialog open={previewing !== null} onOpenChange={(open) => !open && setPreviewing(null)}>
        <DialogContent className="max-h-[98svh] w-[min(1480px,98vw)] max-w-none overflow-y-auto sm:max-w-none">
          {previewing && (
            <>
              <DialogHeader>
                <DialogTitle>{previewing.name}</DialogTitle>
                <DialogDescription>
                  {CATEGORY_LABELS[previewing.category]} · {previewing.style}. Sample business and content — not a real website.
                </DialogDescription>
              </DialogHeader>
              <PreviewFrame
                template={previewing}
                height="76vh"
                toolbarEnd={
                  <>
                    <Button variant="outline" size="sm" asChild>
                      <a href={demoPath(previewing.slug)} target="_blank" rel="noopener noreferrer">
                        <ExternalLink /> Open customer view
                      </a>
                    </Button>
                    {canDownload(previewing) && <Button variant="outline" size="sm" asChild>
                      <a href={`/api/templates/${previewing.slug}/download`} download>
                        <Download /> Download source
                      </a>
                    </Button>}
                    <Button variant="outline" size="sm" onClick={() => copyCustomerLink(previewing.slug, props.mode === "browse" ? props.shareCode : null)}>
                      <Copy /> Copy link
                    </Button>
                    {props.mode === "browse" && props.salesLeadMode && (
                      <Button variant="outline" size="sm" asChild>
                        <a href={whatsappTemplateHref(previewing.slug, props.shareCode)} target="_blank" rel="noopener noreferrer">
                          <MessageCircle /> WhatsApp
                        </a>
                      </Button>
                    )}
                    {props.mode === "pick" ? (
                      <Button
                        size="sm"
                        onClick={() => {
                          props.onSelectTemplate(previewing);
                          setPreviewing(null);
                        }}
                      >
                        <Check /> Select this design
                      </Button>
                    ) : (
                      props.canSelect && !props.salesLeadMode && (
                        <Button size="sm" asChild>
                          <Link href={selectHref(previewing.id, props.returnProjectId)}>Select template</Link>
                        </Button>
                      )
                    )}
                    {props.mode === "browse" && props.salesLeadMode && (
                      <Button size="sm" asChild>
                        <Link href={`/leads/new?intent=project&template=${encodeURIComponent(previewing.id)}`}>{props.salesOrderMode ? "Make order" : "Start order"}</Link>
                      </Button>
                    )}
                  </>
                }
              />
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function CategoryChip({ active, onClick, label, hi }: { active: boolean; onClick: () => void; label: string; hi?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "min-h-10 shrink-0 rounded-full border px-4 text-sm font-medium whitespace-nowrap transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
        active ? "border-primary bg-primary text-primary-foreground" : "bg-background hover:bg-muted",
      )}
    >
      {label}
      {hi && (
        <span lang="hi" className={cn("ml-1.5 text-xs", active ? "opacity-80" : "text-muted-foreground")}>
          {hi}
        </span>
      )}
    </button>
  );
}

function CustomDesignCard({ selected, onSelect, price }: { selected: boolean; onSelect: () => void; price: number | null }) {
  return (
    <article
      className={cn(
        "flex flex-col justify-between gap-4 rounded-xl border border-dashed bg-card p-5",
        selected && "border-solid border-primary ring-3 ring-primary/30",
      )}
    >
      <div className="grid gap-2">
        <span className="flex size-11 items-center justify-center rounded-full bg-primary/10 text-primary">
          <PencilRuler className="size-5" aria-hidden />
        </span>
        <h3 className="font-semibold">
          Custom design / No template
          <span lang="hi" className="ml-1.5 text-sm font-normal text-muted-foreground">
            कस्टम डिज़ाइन
          </span>
        </h3>
        <p className="text-sm text-muted-foreground">
          A bespoke website up to 10 pages. The developer uses your notes, reference links and photos; features outside this scope need a separate written quote.
        </p>
        <p className="text-lg font-black">{price != null ? formatPackagePrice(price) : "Price currently unavailable"}</p>
      </div>
      <Button type="button" size="lg" variant={selected ? "secondary" : "outline"} onClick={onSelect}>
        {selected ? (
          <>
            <Check /> Custom design selected
          </>
        ) : (
          "Choose custom design"
        )}
      </Button>
    </article>
  );
}

function CustomBrowseCard({ canSelect, returnProjectId, price }: { canSelect: boolean; returnProjectId?: string | null; price: number | null }) {
  return (
    <article className="flex min-h-72 flex-col justify-between gap-6 rounded-2xl border border-dashed bg-card p-7">
      <div className="grid gap-3">
        <span className="flex size-12 items-center justify-center rounded-full bg-primary/10 text-primary"><PencilRuler className="size-6" aria-hidden /></span>
        <h3 className="text-xl font-bold">Custom website</h3>
        <p className="max-w-xl text-sm text-muted-foreground">A bespoke website up to 10 pages. Work outside this package is separately scoped and confirmed in writing.</p>
        <p className="text-xl font-black">{price != null ? formatPackagePrice(price) : "Price currently unavailable"}</p>
      </div>
      {canSelect && <Button size="lg" asChild><Link href={returnProjectId ? `/projects/${returnProjectId}/edit` : "/projects/new"}>Start a custom request</Link></Button>}
    </article>
  );
}

const PLAN_SLUGS: Record<WebsiteTier, string> = {
  basic: "basic-html",
  standard: "website-hosting",
  premium: "nextjs-seo",
  custom: "premium-custom",
};

/** Step 1 of choosing a design: the website plan. Designs are shown only after a plan is picked. */
function PlanPicker({ tier, onSelect, prices }: { tier: WebsiteTier | ""; onSelect: (tier: WebsiteTier) => void; prices: Record<string, number | null> }) {
  return (
    <fieldset className="grid gap-3">
      <legend className="mb-1 text-base font-bold">
        1. Choose the website plan <span className="font-normal text-muted-foreground">— required before choosing a design</span>
      </legend>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" role="radiogroup" aria-label="Website plan">
        {(["basic", "standard", "premium", "custom"] as const).map((t) => {
          const active = tier === t;
          const price = prices[PLAN_SLUGS[t]];
          return (
            <button
              key={t}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => onSelect(t)}
              className={cn(
                "relative grid content-start gap-2 rounded-2xl border-2 bg-card p-4 text-left transition hover:border-primary/60",
                active ? "border-primary bg-primary/10 ring-3 ring-primary/25" : "border-border",
              )}
            >
              {active && (
                <span className="absolute top-3 right-3 flex size-6 items-center justify-center rounded-full bg-primary text-primary-foreground">
                  <Check className="size-4" />
                </span>
              )}
              <span className="text-lg font-black">{WEBSITE_TIER_LABELS[t]}</span>
              <span className="text-xl font-bold text-primary tabular-nums">{price != null ? formatPackagePrice(price) : "Price on request"}</span>
              <span className="text-xs text-muted-foreground">{WEBSITE_TIER_DETAILS[t]}</span>
            </button>
          );
        })}
      </div>
      {tier && <p className="text-sm font-semibold">2. Now choose a {WEBSITE_TIER_LABELS[tier]} design below.</p>}
    </fieldset>
  );
}
