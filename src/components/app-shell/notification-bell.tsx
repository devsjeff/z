"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bell, CheckCheck, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { formatRelative } from "@/lib/format";
import { getNotificationFeedAction, markNotificationReadAction, type FeedItem } from "@/lib/notifications/actions";
import { markAllNotificationsReadAction } from "@/app/(app)/settings/actions";

const POLL_MS = 30_000;

/** Only in-app paths (notification links are written by the database, but stay safe). */
function safeLink(link: string | null): string | null {
  return link && link.startsWith("/") && !link.startsWith("//") ? link : null;
}

/**
 * Header bell: shows the unread count, opens a popup with the latest
 * notifications (click to open and mark read), and pops a toast when
 * something new arrives while the page is open. Loads after the page, so it
 * never slows the first paint.
 */
export function NotificationBell({ allHref }: { allHref: string }) {
  const router = useRouter();
  const [unread, setUnread] = useState<number | null>(null);
  const [items, setItems] = useState<FeedItem[]>([]);
  const [pending, start] = useTransition();
  const seen = useRef<Set<string> | null>(null);

  const load = useCallback(async () => {
    const r = await getNotificationFeedAction();
    if (!r.ok) return;
    setUnread(r.data.unread);
    setItems(r.data.items);
    const fresh = r.data.items.filter((n) => !n.read_at && seen.current && !seen.current.has(n.id));
    // First load only remembers what is there; later loads announce new items.
    if (seen.current) {
      for (const n of fresh.slice(0, 3).reverse()) {
        const href = safeLink(n.link);
        toast(n.title, {
          description: n.body || undefined,
          action: href
            ? {
                label: "Open",
                onClick: () => {
                  void markNotificationReadAction(n.id);
                  router.push(href);
                },
              }
            : undefined,
        });
      }
      if (fresh.length) router.refresh();
    }
    seen.current = new Set(r.data.items.map((n) => n.id));
  }, [router]);

  useEffect(() => {
    // Defer the first fetch so it never competes with the page's own data.
    const first = setTimeout(() => void load(), 300);
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void load();
    }, POLL_MS);
    const onVisible = () => document.visibilityState === "visible" && void load();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [load]);

  function open(n: FeedItem) {
    const href = safeLink(n.link);
    if (!n.read_at) {
      setItems((list) => list.map((x) => (x.id === n.id ? { ...x, read_at: new Date().toISOString() } : x)));
      setUnread((u) => (u ? u - 1 : u));
      void markNotificationReadAction(n.id);
    }
    if (href) router.push(href);
  }

  function markAll() {
    start(async () => {
      const r = await markAllNotificationsReadAction();
      if (!r.ok) return void toast.error(r.error);
      setUnread(0);
      setItems((list) => list.map((x) => ({ ...x, read_at: x.read_at ?? new Date().toISOString() })));
      router.refresh();
    });
  }

  const count = unread ?? 0;
  return (
    <DropdownMenu onOpenChange={(o) => o && void load()}>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="relative size-10" aria-label={`Notifications${count ? ` (${count} unread)` : ""}`}>
          <Bell className={cn(count > 0 && "animate-[wiggle_1s_ease-in-out_1]")} />
          {count > 0 && (
            <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-semibold text-white">
              {count > 99 ? "99+" : count}
            </span>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-[min(22rem,calc(100vw-1.5rem))] p-0">
        <div className="flex items-center justify-between gap-2 px-3 py-2">
          <DropdownMenuLabel className="p-0 text-sm">Notifications</DropdownMenuLabel>
          {count > 0 && (
            <Button variant="ghost" size="sm" className="h-7 text-xs" disabled={pending} onClick={markAll}>
              {pending ? <Loader2 className="animate-spin" /> : <CheckCheck />} Mark all read
            </Button>
          )}
        </div>
        <DropdownMenuSeparator className="m-0" />
        <div className="max-h-[60vh] overflow-y-auto">
          {unread === null ? (
            <p className="flex items-center gap-2 px-3 py-6 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" /> Loading…
            </p>
          ) : items.length === 0 ? (
            <p className="px-3 py-6 text-center text-sm text-muted-foreground">You&apos;re all caught up.</p>
          ) : (
            items.map((n) => (
              <DropdownMenuItem key={n.id} onSelect={() => open(n)} className="flex items-start gap-2.5 rounded-none px-3 py-2.5">
                <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", n.read_at ? "bg-transparent" : "bg-primary")} aria-hidden />
                <span className="grid min-w-0 flex-1 gap-0.5">
                  <span className={cn("text-sm", !n.read_at && "font-semibold")}>{n.title}</span>
                  {n.body && <span className="line-clamp-2 text-xs text-muted-foreground">{n.body}</span>}
                  <span className="text-[11px] text-muted-foreground">{formatRelative(n.created_at)}</span>
                </span>
              </DropdownMenuItem>
            ))
          )}
        </div>
        <DropdownMenuSeparator className="m-0" />
        <Link href={allHref} className="block px-3 py-2 text-center text-sm text-primary hover:underline">
          See all notifications
        </Link>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
