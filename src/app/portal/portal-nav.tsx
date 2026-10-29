"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Menu } from "lucide-react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";

const ITEMS = [
  { href: "/portal", label: "My projects" },
  { href: "/portal/payments", label: "Payments" },
  { href: "/portal/support", label: "Support" },
  { href: "/portal/account", label: "Account" },
];

export function PortalNav({ mobile = false }: { mobile?: boolean }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const active = (href: string) => (href === "/portal" ? pathname === "/portal" || pathname.startsWith("/portal/projects") : pathname.startsWith(href));
  const links = ITEMS.map((i) => (
    <Link
      key={i.href}
      href={i.href}
      onClick={() => setOpen(false)}
      aria-current={active(i.href) ? "page" : undefined}
      className={cn(
        "flex min-h-11 items-center rounded-xl px-4 text-sm font-medium transition-colors",
        active(i.href) ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-muted hover:text-foreground",
      )}
    >
      {i.label}
    </Link>
  ));

  if (mobile) {
    return (
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetTrigger asChild>
          <Button variant="ghost" size="icon" className="size-10 shrink-0 md:hidden" aria-label="Open client menu">
            <Menu />
          </Button>
        </SheetTrigger>
        <SheetContent side="left" className="h-dvh max-h-dvh w-[min(20rem,calc(100vw-1rem))] max-w-none gap-0 overflow-hidden p-0">
          <SheetHeader className="shrink-0 border-b px-5 py-4">
            <SheetTitle className="pr-10">Client menu</SheetTitle>
          </SheetHeader>
          <nav aria-label="Client portal" className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
            <div className="grid gap-1">{links}</div>
          </nav>
        </SheetContent>
      </Sheet>
    );
  }

  return (
    <nav aria-label="Client portal" className="hidden gap-1 md:flex">
      {links}
    </nav>
  );
}
