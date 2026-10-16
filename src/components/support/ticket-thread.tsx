import { Lock } from "lucide-react";
import { cn } from "cn";
import { formatDateTime, initials } from "@/lib/format";
import type { TicketMessageRow } from "@/lib/domain/support";

/** Conversation view. Author names of staff are hidden from clients (they see "ZEP team"). */
export function TicketThread({
  description,
  createdAt,
  createdByName,
  messages,
  viewerId,
  viewerIsClient,
}: {
  description: string;
  createdAt: string;
  createdByName: string;
  messages: TicketMessageRow[];
  viewerId: string;
  viewerIsClient: boolean;
}) {
  const items = [
    { id: "first", body: description || "(No details given.)", internal: false, created_at: createdAt, author: createdByName, mine: false, team: false },
    ...messages.map((m) => {
      const mine = m.author_id === viewerId;
      // Clients cannot read staff profiles, so for them every other author is the ZEP team.
      const team = viewerIsClient ? !mine : m.author?.role !== "client";
      const name = mine ? "You" : viewerIsClient ? "ZEP team" : (m.author?.full_name ?? "Client");
      return { id: m.id, body: m.body, internal: m.internal, created_at: m.created_at, author: name, mine, team };
    }),
  ];
  return (
    <ol className="grid gap-4">
      {items.map((m) => (
        <li key={m.id} className={cn("flex gap-3", m.mine && "flex-row-reverse")}>
          <span
            className={cn(
              "flex size-9 shrink-0 items-center justify-center rounded-full text-xs font-bold",
              m.team ? "bg-gradient-to-br from-[#7c3aed] to-[#9d5cff] text-white" : "bg-muted text-foreground",
            )}
            aria-hidden
          >
            {m.team && viewerIsClient ? "Z" : initials(m.author)}
          </span>
          <div
            className={cn(
              "max-w-[85%] rounded-2xl border px-4 py-3",
              m.internal ? "border-amber-700/60 bg-amber-950/40" : m.mine ? "border-primary/30 bg-primary/10" : "bg-card",
            )}
          >
            <p className="mb-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <span className="font-semibold text-foreground">{m.author}</span>
              <time dateTime={m.created_at}>{formatDateTime(m.created_at)}</time>
              {m.internal && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-900/60 px-2 py-0.5 text-amber-200">
                  <Lock className="size-3" /> Internal
                </span>
              )}
            </p>
            <p className="text-sm whitespace-pre-wrap break-words">{m.body}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}
