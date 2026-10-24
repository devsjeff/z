"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "cn";
import { badgeFor, type TabItem } from "./nav-items";
import { CountBubble, navIcon } from "./sidebar-nav";

/**
 * Phones: big icon tabs fixed at the bottom for the places each role uses
 * most, with a red number when something is waiting.
 */
export function MobileTabBar({ tabs, badges }: { tabs: TabItem[]; badges?: Record<string, number> }) {
  const pathname = usePathname();
  const active = tabs
    .filter((t) => pathname === t.href || (t.href !== "/dashboard" && pathname.startsWith(`${t.href}/`)))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;
  return (
    <nav
      aria-label="Quick menu"
      className="fixed inset-x-0 bottom-0 z-40 border-t bg-background pb-[env(safe-area-inset-bottom)] lg:hidden print:hidden"
    >
      <ul className="mx-auto grid max-w-lg" style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}>
        {tabs.map((t) => {
          const Icon = navIcon(t.icon);
          const on = t.href === active;
          const count = badgeFor(t, badges);
          return (
            <li key={t.href}>
              <Link
                href={t.href}
                aria-current={on ? "page" : undefined}
                className={cn("relative flex h-16 flex-col items-center justify-center gap-1 text-xs font-bold", on ? "text-primary" : "text-muted-foreground")}
              >
                <span className={cn("relative flex h-8 w-14 items-center justify-center rounded-full", on && "bg-primary/15")}>
                  <Icon className="size-6" aria-hidden />
                  <CountBubble count={count} className="absolute -top-1.5 -right-1" />
                </span>
                {t.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
