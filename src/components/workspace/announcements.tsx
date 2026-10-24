"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, Loader2, Megaphone, Siren } from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { markAnnouncementReadAction } from "@/app/(app)/workspace/actions";

export interface AnnouncementItem {
  id: string;
  title: string;
  body: string;
  important: boolean;
  created_at: string;
  created_by_name: string;
  read: boolean;
}

function when(iso: string) {
  return new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }).format(new Date(iso));
}

/** Unread announcements at the top of a dashboard, each with a big "Got it" button. */
export function AnnouncementStrip({ items, allHref = "/announcements" }: { items: AnnouncementItem[]; allHref?: string | null }) {
  const [hidden, setHidden] = useState<string[]>([]);
  const unread = items.filter((a) => !a.read && !hidden.includes(a.id));
  if (unread.length === 0) return null;
  return (
    <section aria-label="Announcements" className="grid gap-3">
      {unread.slice(0, 3).map((a) => (
        <AnnouncementCard key={a.id} item={a} onRead={() => setHidden((h) => [...h, a.id])} />
      ))}
      {(unread.length > 3 || allHref) && allHref && (
        <Link href={allHref} className="text-sm font-bold text-primary hover:underline">
          {unread.length > 3 ? `${unread.length - 3} more announcements →` : "All announcements →"}
        </Link>
      )}
    </section>
  );
}

export function AnnouncementCard({ item, onRead, showButton = true }: { item: AnnouncementItem; onRead?: () => void; showButton?: boolean }) {
  const [pending, start] = useTransition();
  const router = useRouter();
  const Icon = item.important ? Siren : Megaphone;
  return (
    <article
      className={cn(
        "flex flex-col gap-3 rounded-2xl border-2 p-4 sm:flex-row sm:items-center",
        item.important ? "border-red-500/70 bg-red-500/10" : "border-sky-500/50 bg-sky-500/10",
        item.read && "opacity-70",
      )}
    >
      <span className={cn("flex size-12 shrink-0 items-center justify-center rounded-xl", item.important ? "bg-red-500 text-white" : "bg-sky-500 text-white")}>
        <Icon className="size-6" aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-lg leading-tight font-extrabold">
          {item.important && <span className="mr-2 rounded bg-red-500 px-1.5 py-0.5 align-middle text-xs font-black text-white uppercase">Important</span>}
          {item.title}
        </p>
        {item.body && <p className="mt-1 text-sm whitespace-pre-line">{item.body}</p>}
        <p className="mt-1 text-xs text-muted-foreground">
          From {item.created_by_name} · {when(item.created_at)}
        </p>
      </div>
      {showButton && !item.read && (
        <Button
          type="button"
          size="lg"
          className="h-12 shrink-0 rounded-xl text-base font-bold"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const res = await markAnnouncementReadAction(item.id);
              if (res.ok) {
                onRead?.();
                router.refresh();
              } else toast.error(res.error);
            })
          }
        >
          {pending ? <Loader2 className="animate-spin" /> : <Check />} Got it
        </Button>
      )}
    </article>
  );
}
