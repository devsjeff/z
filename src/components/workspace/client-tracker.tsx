import Link from "next/link";
import { cn } from "cn";
import { CLIENT_TRACK, clientTrackStep } from "@/lib/domain/sales-kit";

export interface TrackedClient {
  id: string;
  business: string;
  status: string;
  paymentStage: string | null;
}

/** Sales: every client with a project on one line, with a 6-step progress bar. */
export function ClientTracker({ clients }: { clients: TrackedClient[] }) {
  if (clients.length === 0) {
    return (
      <p className="rounded-2xl border-2 border-dashed p-4 text-sm text-muted-foreground">
        No projects yet. When a client chooses a design, fill the website request — it shows up here. · डिज़ाइन चुनने के बाद रिक्वेस्ट भरें, क्लाइंट यहाँ दिखेगा।
      </p>
    );
  }
  return (
    <ul className="grid gap-2">
      {clients.map((c) => {
        const step = clientTrackStep(c.status, c.paymentStage);
        return (
          <li key={c.id}>
            <Link href={`/projects/${c.id}`} className="grid gap-2 rounded-2xl border-2 bg-card p-3 transition hover:border-primary/60">
              <span className="flex items-center justify-between gap-2">
                <span className="min-w-0 truncate text-base font-extrabold">{c.business}</span>
                <span className="shrink-0 text-sm font-bold text-primary">
                  {CLIENT_TRACK[step].en} · {CLIENT_TRACK[step].hi}
                </span>
              </span>
              <span className="grid grid-cols-6 gap-1" aria-label={`Step ${step + 1} of 6`}>
                {CLIENT_TRACK.map((s, i) => (
                  <span key={s.en} className={cn("h-2 rounded-full", i < step ? "bg-emerald-500" : i === step ? "bg-primary" : "bg-muted")} />
                ))}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
