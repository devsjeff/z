"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Check, Copy, Download, ExternalLink, Eye, PencilRuler, Search } from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { CATEGORY_LABELS, CATEGORY_LABELS_HI, type BusinessCategory } from "@/lib/domain/page-templates";
import { demoPath, searchTemplates, TEMPLATE_CATEGORIES } from "@/lib/site-templates/catalog";
import { VISUAL_LOOKS, VISUAL_LOOK_LABELS, type SiteTemplate, type VisualLook } from "@/lib/site-templates/types";
import { PreviewFrame } from "./preview-frame";
import { ScaledPreview } from "./scaled-preview";

export function copyCustomerLink(slug: string) {
  const url = `${window.location.origin}${demoPath(slug)}`;
  void navigator.clipboard.writeText(url).then(
    () => toast.success("Customer preview link copied — it shows sample content only."),
    () => toast.error(`Could not copy. The link is ${url}`),
  );
}

function selectHref(templateId: string, returnProjectId: string | null | undefined) {
  return returnProjectId ? `/projects/${returnProjectId}/edit?template=${templateId}` : `/projects/new?template=${templateId}`;
}

type BrowseProps = {
  mode: "browse";
  initialCategory?: BusinessCategory | "";
  canSelect: boolean;
  returnProjectId?: string | null;
  canDownloadAll?: boolean;
  downloadableTemplateIds?: string[];
};

type PickProps = {
  mode: "pick";
  category: BusinessCategory | "";
  designMode: "template" | "custom" | "";
  selectedId: string | null;
  onSelectTemplate: (template: SiteTemplate) => void;
  onSelectCustom: () => void;
};

export function TemplateGallery(props: BrowseProps | PickProps) {
  const [query, setQuery] = useState("");
  const [look, setLook] = useState<VisualLook | "">("");
  const [browseCategory, setBrowseCategory] = useState<BusinessCategory | "">(props.mode === "browse" ? (props.initialCategory ?? "") : "");
  const [previewing, setPreviewing] = useState<SiteTemplate | null>(null);
  const category = props.mode === "pick" ? props.category : browseCategory;
  const results = useMemo(() => searchTemplates(query, category, look), [query, category, look]);
  const canDownload = (template: SiteTemplate) => props.mode === "browse" && (props.canDownloadAll === true || props.downloadableTemplateIds?.includes(template.id) === true);

  return (
    <div className="grid gap-4">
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

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {props.mode === "pick" && (
          <CustomDesignCard selected={props.designMode === "custom"} onSelect={props.onSelectCustom} />
        )}
        {results.map((t) => {
          const selected = props.mode === "pick" && props.designMode === "template" && props.selectedId === t.id;
          return (
            <article
              key={t.id}
              className={cn(
                "flex flex-col overflow-hidden rounded-xl border bg-card shadow-xs transition-shadow [content-visibility:auto] hover:shadow-md",
                selected && "border-primary ring-3 ring-primary/30",
              )}
            >
              <button
                type="button"
                onClick={() => setPreviewing(t)}
                className="block text-left focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                aria-label={`Preview ${t.name}`}
              >
                <ScaledPreview template={t} />
              </button>
              <div className="flex flex-1 flex-col gap-2 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2">
                    <h3 className="leading-snug font-semibold">{t.name}</h3>
                    {t.tier === "premium" && <span className="shrink-0 rounded-full border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 text-[10px] font-semibold text-amber-800 dark:text-amber-300">Premium</span>}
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
                        {selected ? "Selected" : "Select template"}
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
                      {props.canSelect && (
                        <Button size="lg" asChild>
                          <Link href={selectHref(t.id, props.returnProjectId)}>Select template</Link>
                        </Button>
                      )}
                      <Button variant="ghost" size="lg" onClick={() => copyCustomerLink(t.slug)} aria-label={`Copy customer preview link for ${t.name}`}>
                        <Copy /> Link
                      </Button>
                    </>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {results.length === 0 && (
        <p className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
          No designs match “{query}”. Try a simpler word{props.mode === "pick" ? ", or choose Custom design." : "."}
        </p>
      )}

      <Dialog open={previewing !== null} onOpenChange={(open) => !open && setPreviewing(null)}>
        <DialogContent className="max-h-[96svh] w-[min(1320px,96vw)] max-w-none overflow-y-auto sm:max-w-none">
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
                height="62vh"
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
                    <Button variant="outline" size="sm" onClick={() => copyCustomerLink(previewing.slug)}>
                      <Copy /> Copy link
                    </Button>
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
                      props.canSelect && (
                        <Button size="sm" asChild>
                          <Link href={selectHref(previewing.id, props.returnProjectId)}>Select template</Link>
                        </Button>
                      )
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

function CustomDesignCard({ selected, onSelect }: { selected: boolean; onSelect: () => void }) {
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
          The client wants something different. The developer designs from your notes, reference links and photos.
        </p>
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
