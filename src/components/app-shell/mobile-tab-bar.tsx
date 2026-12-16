"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "cn";
import { badgeFor, type TabItem } from "./nav-items";
import { CountBubble, navIcon } from "./sidebar-nav";

/**
 * Phones: a floating bar with the 4–5 places each role uses most, a red number
 * when something is waiting, and (for sales) a raised lime button in the middle
 * for the one thing they do all day: registering a customer.
 */
export function MobileTabBar({ tabs, badges }: { tabs: TabItem[]; badges?: Record<string, number> }) {
  const pathname = usePathname();
  const active = tabs
    .filter((t) => pathname === t.href || (t.href !== "/dashboard" && pathname.startsWith(`${t.href}/`)))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;
  return (
    <nav aria-label="Quick menu" className="pointer-events-none fixed inset-x-0 bottom-0 z-40 px-3 pb-[max(0.5rem,env(safe-area-inset-bottom))] lg:hidden print:hidden">
      <ul
        className="pointer-events-auto mx-auto grid max-w-md items-end rounded-[1.75rem] border border-white/10 bg-[#171029]/90 px-1 shadow-[0_12px_40px_-8px_rgb(0_0_0/0.7)] backdrop-blur-xl"
        style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}
      >
        {tabs.map((t) => {
          const Icon = navIcon(t.icon);
          const on = t.href === active;
          const count = badgeFor(t, badges);
          if (t.emphasis) {
            return (
              <li key={t.href} className="flex justify-center">
                <Link
                  href={t.href}
                  aria-current={on ? "page" : undefined}
                  className="-mt-6 flex flex-col items-center gap-1 text-[0.7rem] font-semibold text-primary"
                >
                  <span className="glow-primary flex size-14 items-center justify-center rounded-full bg-primary text-primary-foreground ring-4 ring-[#120a22] transition active:scale-95">
                    <Icon className="size-7" aria-hidden />
                  </span>
                  {t.label}
                </Link>
              </li>
            );
          }
          return (
            <li key={t.href}>
              <Link
                href={t.href}
                aria-current={on ? "page" : undefined}
                className={cn(
                  "relative flex h-16 flex-col items-center justify-center gap-0.5 text-[0.7rem] font-semibold transition-colors",
                  on ? "text-primary" : "text-muted-foreground",
                )}
              >
                <span className={cn("relative flex h-8 w-12 items-center justify-center rounded-full transition-colors", on && "bg-primary/15")}>
                  <Icon className="size-[1.35rem]" aria-hidden />
                  <CountBubble count={count} className="absolute -top-1 -right-0.5 min-w-5 px-1 py-0.5 text-[0.65rem]" />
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
