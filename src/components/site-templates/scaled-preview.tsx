"use client";

import { useEffect, useRef, useState } from "react";
import type { SiteTemplate } from "@/lib/site-templates/types";
import { SiteRenderer } from "./site-renderer";

/**
 * A real, scaled-down render of a template (not a screenshot): the design is
 * laid out at desktop width and scaled to fit the card. Non-interactive.
 *
 * `lazy`: render the design only when the card comes near the screen, so a
 * long gallery does not lay out dozens of full websites at once.
 */
export function ScaledPreview({
  template,
  baseWidth = 1200,
  aspectRatio = "16 / 10",
  lazy = false,
}: {
  template: SiteTemplate;
  baseWidth?: number;
  aspectRatio?: string;
  lazy?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.28);
  const [visible, setVisible] = useState(!lazy);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => setScale(entry.contentRect.width / baseWidth));
    observer.observe(el);
    return () => observer.disconnect();
  }, [baseWidth]);

  useEffect(() => {
    if (visible) return;
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return setVisible(true);
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true);
          io.disconnect();
        }
      },
      { rootMargin: "400px 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [visible]);

  return (
    <div
      ref={ref}
      className="template-static relative w-full overflow-hidden"
      style={{ aspectRatio, background: template.theme.background }}
      aria-hidden
      inert
    >
      {visible && (
        // Absolutely positioned so the 1200px desktop layout never widens the card (grid/flex min-content).
        <div className="pointer-events-none absolute top-0 left-0 origin-top-left select-none" style={{ width: baseWidth, transform: `scale(${scale})` }}>
          <SiteRenderer template={template} mode="thumbnail" />
        </div>
      )}
    </div>
  );
}
