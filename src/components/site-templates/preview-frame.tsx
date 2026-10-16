"use client";

import { useState } from "react";
import { Monitor, Smartphone, Tablet } from "lucide-react";
import { cn } from "cn";
import type { SiteTemplate } from "@/lib/site-templates/types";
import { SiteRenderer } from "./site-renderer";

const DEVICES = {
  desktop: { label: "Desktop", width: 1280, icon: Monitor },
  tablet: { label: "Tablet", width: 820, icon: Tablet },
  mobile: { label: "Mobile", width: 390, icon: Smartphone },
} as const;
type Device = keyof typeof DEVICES;

/**
 * Interactive preview at desktop, tablet or phone width. The renderer uses
 * container queries, so each width shows the layout a real device would.
 */
export function PreviewFrame({ template, height = "70vh", toolbarEnd }: { template: SiteTemplate; height?: string; toolbarEnd?: React.ReactNode }) {
  const [device, setDevice] = useState<Device>("desktop");
  const width = DEVICES[device].width;
  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <div role="group" aria-label="Preview size" className="inline-flex rounded-lg border bg-background p-0.5">
          {(Object.keys(DEVICES) as Device[]).map((d) => {
            const Icon = DEVICES[d].icon;
            return (
              <button
                key={d}
                type="button"
                onClick={() => setDevice(d)}
                aria-pressed={device === d}
                className={cn(
                  "inline-flex min-h-9 items-center gap-1.5 rounded-md px-3 text-sm font-medium transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
                  device === d ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted",
                )}
              >
                <Icon className="size-4" aria-hidden />
                <span className="hidden sm:inline">{DEVICES[d].label}</span>
              </button>
            );
          })}
        </div>
        <span className="text-xs text-muted-foreground">{width}px wide</span>
        {toolbarEnd && <div className="ml-auto flex flex-wrap gap-2">{toolbarEnd}</div>}
      </div>
      <div className="overflow-auto rounded-xl border bg-muted/60 p-2 sm:p-4" style={{ height }}>
        <div
          className="mx-auto overflow-hidden rounded-lg border bg-background shadow-lg transition-[width] duration-200"
          style={{ width: device === "desktop" ? "100%" : width, maxWidth: device === "desktop" ? width : undefined }}
        >
          <SiteRenderer template={template} />
        </div>
      </div>
    </div>
  );
}
