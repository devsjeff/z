import Link from "next/link";
import { AlertTriangle, ExternalLink, Info, Palette, PencilRuler } from "lucide-react";
import { CATEGORY_LABELS } from "@/lib/domain/page-templates";
import { demoPath, getTemplate } from "@/lib/site-templates/catalog";
import type { ProjectRow } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { DetailRow } from "@/components/page-header";
import { ScaledPreview } from "@/components/site-templates/scaled-preview";
import { CopyDemoLinkButton } from "@/components/site-templates/template-actions";

/**
 * The design agreed with the client. Uses the snapshot saved on the project,
 * so later catalog edits never change what this project asked for.
 */
export function DesignCard({
  project,
  canChange,
  isDeveloperView,
}: {
  project: Pick<ProjectRow, "id" | "design_mode" | "template_id" | "template_version" | "template_snapshot" | "status">;
  canChange: boolean;
  isDeveloperView: boolean;
}) {
  const snapshot = project.template_snapshot;
  const current = getTemplate(project.template_id);
  const changeHref = `/projects/${project.id}/edit`;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Palette className="size-4" /> Website design
        </CardTitle>
        <CardDescription>The design reference chosen with the client.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        {project.design_mode === "template" && snapshot ? (
          <>
            <div className="grid gap-4 sm:grid-cols-[240px_1fr] sm:items-start">
              {current ? (
                <Link href={`/templates/${current.slug}`} className="overflow-hidden rounded-lg border" aria-label={`Preview ${snapshot.name}`}>
                  <ScaledPreview template={current} />
                </Link>
              ) : (
                <div className="flex aspect-[16/10] items-center justify-center rounded-lg border bg-muted text-xs text-muted-foreground">
                  Preview no longer available
                </div>
              )}
              <dl className="grid gap-2">
                <DetailRow label="Template">{snapshot.name}</DetailRow>
                <DetailRow label="Category">{CATEGORY_LABELS[snapshot.category] ?? snapshot.category}</DetailRow>
                <DetailRow label="Style">{snapshot.style}</DetailRow>
                <DetailRow label="Version">
                  v{project.template_version} <span className="font-mono text-xs text-muted-foreground">({snapshot.id})</span>
                </DetailRow>
                <DetailRow label="Template pages">{snapshot.pages.join(" · ")}</DetailRow>
                <DetailRow label="Features">{snapshot.features.join(" · ")}</DetailRow>
              </dl>
            </div>

            {!current && (
              <p className="flex gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-200">
                <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                This template has been removed from the catalog. The saved details above are still the agreed reference.
              </p>
            )}
            {current && current.version !== project.template_version && (
              <p className="flex gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-200">
                <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                The catalog design has been updated since it was chosen (saved v{project.template_version}, now v{current.version}). Follow
                the saved version; check with a manager before using newer changes.
              </p>
            )}

            <div className="flex flex-wrap gap-2">
              {current && (
                <>
                  <Button variant="outline" size="sm" asChild>
                    <Link href={`/templates/${current.slug}`}>Open preview</Link>
                  </Button>
                  <Button variant="outline" size="sm" asChild>
                    <a href={demoPath(current.slug)} target="_blank" rel="noopener noreferrer">
                      <ExternalLink /> Customer view
                    </a>
                  </Button>
                  <CopyDemoLinkButton slug={current.slug} />
                </>
              )}
              {canChange && (
                <Button variant="ghost" size="sm" asChild>
                  <Link href={changeHref}>Change design</Link>
                </Button>
              )}
            </div>
          </>
        ) : project.design_mode === "custom" ? (
          <div className="flex items-start gap-3">
            <PencilRuler className="mt-0.5 size-5 shrink-0 text-primary" />
            <div className="grid gap-1 text-sm">
              <p className="font-medium">Custom design — no template</p>
              <p className="text-muted-foreground">Design from the requirements, reference links and photos on this page.</p>
              {canChange && (
                <Link href={changeHref} className="w-fit text-primary hover:underline">
                  Choose a template instead
                </Link>
              )}
            </div>
          </div>
        ) : (
          <div className="grid gap-1 text-sm">
            <p className="font-medium">No design recorded</p>
            <p className="text-muted-foreground">This request was created before design templates were available, or no design was chosen yet.</p>
            {canChange && (
              <Link href={changeHref} className="w-fit text-primary hover:underline">
                Choose a design
              </Link>
            )}
          </div>
        )}

        {isDeveloperView && project.design_mode === "template" && (
          <p className="flex gap-2 rounded-lg bg-muted/60 p-3 text-xs text-muted-foreground">
            <Info className="mt-0.5 size-4 shrink-0" />
            This template is the agreed <strong className="font-semibold text-foreground">design reference</strong> — layout, style and
            sections. It is not a built website. Use the client&apos;s real business details, photos and prices, and share your own preview
            and live URLs below as usual.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
