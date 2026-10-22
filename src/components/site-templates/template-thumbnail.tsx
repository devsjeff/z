import type { SiteTemplate } from "@/lib/site-templates/types";
import { ScaleFrame } from "./scale-frame";
import { SiteRenderer } from "./site-renderer";

/**
 * Server-rendered, scaled-down preview of a template for public pages.
 * Same look as ScaledPreview, but the design is rendered on the server and
 * only the small scaling wrapper is a client component — so the page does
 * not ship each template's full content to the browser. Use ScaledPreview
 * inside client components (live previews that change as the user types).
 */
export function TemplateThumbnail({
  template,
  baseWidth = 1200,
  aspectRatio = "16 / 10",
  initialScale,
}: {
  template: SiteTemplate;
  baseWidth?: number;
  aspectRatio?: string;
  initialScale?: number;
}) {
  return (
    <ScaleFrame
      baseWidth={baseWidth}
      aspectRatio={aspectRatio}
      background={template.theme.background}
      initialScale={initialScale ?? (baseWidth <= 400 ? 0.55 : 0.28)}
    >
      <SiteRenderer template={template} mode="thumbnail" />
    </ScaleFrame>
  );
}
