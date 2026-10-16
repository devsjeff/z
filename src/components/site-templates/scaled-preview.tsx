"use client";

import { useEffect, useRef, useState } from "react";
import type { SiteTemplate } from "@/lib/site-templates/types";
import { SiteRenderer } from "./site-renderer";

/**
 * A real, scaled-down render of a template (not a screenshot): the design is
 * laid out at desktop width and scaled to fit the card. Non-interactive.
 */
export function ScaledPreview({ template, baseWidth = 1200, aspectRatio = "16 / 10" }: { template: SiteTemplate; baseWidth?: number; aspectRatio?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.28);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => setScale(entry.contentRect.width / baseWidth));
    observer.observe(el);
    return () => observer.disconnect();
  }, [baseWidth]);

  return (
    <div ref={ref} className="relative w-full overflow-hidden bg-muted" style={{ aspectRatio }} aria-hidden inert>
      {/* Absolutely positioned so the 1200px desktop layout never widens the card (grid/flex min-content). */}
      <div className="pointer-events-none absolute top-0 left-0 origin-top-left select-none" style={{ width: baseWidth, transform: `scale(${scale})` }}>
        <SiteRenderer template={template} mode="thumbnail" />
      </div>
    </div>
  );
}
