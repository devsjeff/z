"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Scales already-rendered (server) content laid out at `baseWidth` to the
 * width of its box. Only this tiny wrapper runs in the browser: the design
 * itself arrives as finished HTML, so phones do not download the template
 * data or re-render it. Off-screen frames skip layout and paint entirely
 * (content-visibility), which keeps long galleries smooth on low-end phones.
 */
export function ScaleFrame({
  baseWidth,
  aspectRatio,
  background,
  initialScale,
  children,
}: {
  baseWidth: number;
  aspectRatio: string;
  background: string;
  /** Best guess before the first measurement, to avoid a visible jump. */
  initialScale: number;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(initialScale);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => {
      const next = entry.contentRect.width / baseWidth;
      if (next > 0) setScale(next);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [baseWidth]);

  return (
    <div
      ref={ref}
      className="template-static relative w-full overflow-hidden"
      style={{ aspectRatio, background, contentVisibility: "auto", containIntrinsicSize: "auto 220px" }}
      aria-hidden
      inert
    >
      <div
        className="pointer-events-none absolute top-0 left-0 origin-top-left select-none"
        style={{ width: baseWidth, transform: `scale(${scale})` }}
      >
        {children}
      </div>
    </div>
  );
}
