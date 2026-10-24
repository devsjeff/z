import Link from "next/link";
import Form from "next/form";
import { ArrowRight, type LucideIcon, Search } from "lucide-react";
import { cn } from "cn";

/**
 * Big, bold dashboard building blocks: few words, large numbers, large tap
 * targets and an icon for every item, so the screen can be understood at a
 * glance (also by people who are not comfortable with long text).
 */

export type TileTone = "red" | "amber" | "green" | "blue" | "violet" | "pink" | "slate";

const TONES: Record<TileTone, { icon: string; ring: string; num: string }> = {
  red: { icon: "bg-red-500 text-white", ring: "border-red-500/60 bg-red-500/10", num: "text-red-300" },
  amber: { icon: "bg-amber-400 text-amber-950", ring: "border-amber-400/60 bg-amber-400/10", num: "text-amber-200" },
  green: { icon: "bg-emerald-500 text-white", ring: "border-emerald-500/60 bg-emerald-500/10", num: "text-emerald-300" },
  blue: { icon: "bg-sky-500 text-white", ring: "border-sky-500/60 bg-sky-500/10", num: "text-sky-200" },
  violet: { icon: "bg-violet-500 text-white", ring: "border-violet-500/60 bg-violet-500/10", num: "text-violet-200" },
  pink: { icon: "bg-fuchsia-500 text-white", ring: "border-fuchsia-500/60 bg-fuchsia-500/10", num: "text-fuchsia-200" },
  slate: { icon: "bg-slate-500 text-white", ring: "border-slate-500/50 bg-slate-500/10", num: "text-slate-200" },
};

export interface Tile {
  label: string;
  count: number;
  href: string;
  icon: LucideIcon;
  tone: TileTone;
  /** A few words under the label. */
  hint?: string;
}

/** Counts that need attention, biggest first. Tiles with 0 stay but look calm. */
export function BigTiles({ tiles, className }: { tiles: Tile[]; className?: string }) {
  return (
    <ul className={cn("grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4", className)}>
      {tiles.map((t) => {
        const tone = TONES[t.tone];
        const Icon = t.icon;
        const busy = t.count > 0;
        return (
          <li key={t.label}>
            <Link
              href={t.href}
              className={cn(
                "group flex h-full min-h-32 flex-col justify-between gap-3 rounded-2xl border-2 p-4 transition hover:-translate-y-0.5 hover:shadow-lg motion-reduce:hover:translate-y-0",
                busy ? tone.ring : "border-border bg-card",
              )}
            >
              <span className="flex items-start justify-between gap-2">
                <span className={cn("flex size-12 shrink-0 items-center justify-center rounded-xl", busy ? tone.icon : "bg-muted text-muted-foreground")}>
                  <Icon className="size-6" aria-hidden />
                </span>
                <span className={cn("text-4xl leading-none font-black tabular-nums", busy ? tone.num : "text-muted-foreground")}>{t.count}</span>
              </span>
              <span>
                <span className="block text-base leading-tight font-extrabold">{t.label}</span>
                {t.hint && <span className="mt-0.5 block text-xs text-muted-foreground">{t.hint}</span>}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export interface QuickAction {
  label: string;
  href: string;
  icon: LucideIcon;
  primary?: boolean;
  /** Opens outside the app (tel:, WhatsApp). */
  external?: boolean;
}

/** The 2–4 things this person does most, as big buttons. */
export function QuickActions({ actions }: { actions: QuickAction[] }) {
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {actions.map((a) => {
        const Icon = a.icon;
        const cls = cn(
          "flex min-h-16 items-center justify-center gap-2.5 rounded-2xl border-2 px-3 text-center text-base font-extrabold transition active:scale-[0.98]",
          a.primary ? "border-primary bg-primary text-primary-foreground hover:brightness-110" : "border-border bg-card hover:border-primary/60",
        );
        return (
          <li key={a.label}>
            {a.external ? (
              <a href={a.href} target="_blank" rel="noopener noreferrer" className={cls}>
                <Icon className="size-6 shrink-0" aria-hidden /> {a.label}
              </a>
            ) : (
              <Link href={a.href} className={cls}>
                <Icon className="size-6 shrink-0" aria-hidden /> {a.label}
              </Link>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** Section heading with an icon, a count bubble and an optional "see all" link. */
export function SectionTitle({
  icon: Icon,
  title,
  count,
  href,
  hrefLabel = "See all",
  hint,
}: {
  icon: LucideIcon;
  title: string;
  count?: number;
  href?: string;
  hrefLabel?: string;
  hint?: string;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-2">
      <div>
        <h2 className="flex items-center gap-2 text-xl font-black tracking-tight">
          <Icon className="size-6 text-primary" aria-hidden />
          {title}
          {count !== undefined && count > 0 && (
            <span className="rounded-full bg-red-500 px-2.5 py-0.5 text-sm font-black text-white tabular-nums">{count}</span>
          )}
        </h2>
        {hint && <p className="mt-0.5 text-sm text-muted-foreground">{hint}</p>}
      </div>
      {href && (
        <Link href={href} className="flex items-center gap-1 text-sm font-bold text-primary hover:underline">
          {hrefLabel} <ArrowRight className="size-4" aria-hidden />
        </Link>
      )}
    </div>
  );
}

/** Big greeting line with the date. */
export function Greeting({ name, line, title, children }: { name: string; line: string; title?: string; children?: React.ReactNode }) {
  const date = new Intl.DateTimeFormat("en-IN", { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Kolkata" }).format(new Date());
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <p className="text-sm font-bold tracking-wide text-primary uppercase">{date}</p>
        <h1 className="text-3xl font-black tracking-tight sm:text-4xl">{title ?? `Hello, ${name}`}</h1>
        <p className="mt-1 text-base text-muted-foreground">{line}</p>
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}

/** Founder / manager: find anyone by name, phone or email (opens the Team page). */
export function PeopleSearch() {
  return (
    <Form action="/team" role="search" className="relative w-full sm:w-80">
      <Search className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-muted-foreground" aria-hidden />
      <input
        name="q"
        type="search"
        placeholder="Find a person: name, phone, email"
        aria-label="Find a person by name, phone or email"
        className="h-12 w-full rounded-2xl border-2 bg-card pr-3 pl-11 text-base outline-none focus:border-primary"
      />
    </Form>
  );
}
