"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";

export interface QuickViewEntry {
  id: string;
  label: string;
  sub: string;
  href: string;
}

/**
 * A to-do row that opens a side panel with the exact projects behind it, so
 * people can jump straight to the one to work on. Without entries it is a link.
 */
export function QuickViewRow({
  title,
  detail,
  entries,
  fullHref,
  className,
  children,
}: {
  title: string;
  detail: string;
  entries: QuickViewEntry[];
  fullHref: string;
  className: string;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={className} aria-haspopup="dialog">
        {children}
      </button>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent className="w-full gap-0 sm:max-w-md">
          <SheetHeader className="border-b">
            <SheetTitle className="pr-8 first-letter:uppercase">{title}</SheetTitle>
            <SheetDescription>{detail}</SheetDescription>
          </SheetHeader>
          <ul className="flex-1 divide-y overflow-y-auto">
            {entries.map((e) => (
              <li key={e.id}>
                <Link href={e.href} onClick={() => setOpen(false)} className="flex items-center gap-3 px-4 py-3 hover:bg-muted/50">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{e.label}</span>
                    <span className="block truncate text-xs text-muted-foreground">{e.sub}</span>
                  </span>
                  <span className="flex items-center gap-1 text-xs font-medium text-primary">
                    Open <ExternalLink className="size-3.5" />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          <div className="border-t p-4">
            <Button asChild variant="outline" className="w-full">
              <Link href={fullHref} onClick={() => setOpen(false)}>
                See the full list <ArrowRight />
              </Link>
            </Button>
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
