"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "cn";

const ITEMS = [
  { href: "/portal", label: "My projects" },
  { href: "/portal/support", label: "Support" },
  { href: "/portal/account", label: "Account" },
];

export function PortalNav({ mobile = false }: { mobile?: boolean }) {
  const pathname = usePathname();
  const active = (href: string) => (href === "/portal" ? pathname === "/portal" || pathname.startsWith("/portal/projects") : pathname.startsWith(href));
  return (
    <nav aria-label="Client portal" className={cn(mobile ? "flex gap-2 overflow-x-auto" : "hidden gap-1 md:flex")}>
      {ITEMS.map((i) => (
        <Link
          key={i.href}
          href={i.href}
          aria-current={active(i.href) ? "page" : undefined}
          className={cn(
            "rounded-full px-4 py-2 text-sm font-medium whitespace-nowrap transition-colors",
            active(i.href) ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground",
          )}
        >
          {i.label}
        </Link>
      ))}
    </nav>
  );
}
