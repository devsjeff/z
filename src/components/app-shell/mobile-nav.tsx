"use client";

import { useState } from "react";
import { Menu } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { SidebarNav } from "./sidebar-nav";
import type { NavItem } from "./nav-items";

export function MobileNav({ items, agencyName, badges }: { items: NavItem[]; agencyName: string; badges?: Record<string, number> }) {
  const [open, setOpen] = useState(false);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="ghost" size="icon" className="size-10 lg:hidden" aria-label="Open dashboard menu">
          <Menu />
        </Button>
      </SheetTrigger>
      <SheetContent side="left" className="h-dvh max-h-dvh w-[min(20rem,calc(100vw-1rem))] max-w-none gap-0 overflow-hidden p-0">
        <SheetHeader className="shrink-0 border-b px-5 py-4">
          <SheetTitle className="break-words pr-10">{agencyName}</SheetTitle>
        </SheetHeader>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <SidebarNav items={items} badges={badges} onNavigate={() => setOpen(false)} />
        </div>
      </SheetContent>
    </Sheet>
  );
}
