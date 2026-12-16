import Link from "next/link";
import Form from "next/form";
import { ArrowRight, type LucideIcon, Search } from "lucide-react";
import { cn } from "cn";

/**
 * Dashboard building blocks: few words, large numbers, large tap targets and
 * an icon for every item, so a screen can be understood at a glance (also by
 * people who are not comfortable with long text).
 *
 * Look: fine 1px edges, a soft tinted icon chip, calm surfaces. Colour only
 * appears when something needs attention.
 */

export type TileTone = "red" | "amber" | "green" | "blue" | "violet" | "pink" | "slate";

const TONES: Record<TileTone, { chip: string; ring: string; num: string }> = {
  red: { chip: "bg-red-500/15 text-red-300", ring: "border-red-500/40 from-red-500/12", num: "text-red-200" },
  amber: { chip: "bg-amber-400/15 text-amber-300", ring: "border-amber-400/40 from-amber-400/12", num: "text-amber-100" },
  green: { chip: "bg-emerald-500/15 text-emerald-300", ring: "border-emerald-500/40 from-emerald-500/12", num: "text-emerald-100" },
  blue: { chip: "bg-sky-500/15 text-sky-300", ring: "border-sky-500/40 from-sky-500/12", num: "text-sky-100" },
  violet: { chip: "bg-violet-500/20 text-violet-200", ring: "border-violet-500/40 from-violet-500/14", num: "text-violet-100" },
  pink: { chip: "bg-fuchsia-500/15 text-fuchsia-300", ring: "border-fuchsia-500/40 from-fuchsia-500/12", num: "text-fuchsia-100" },
  slate: { chip: "bg-slate-500/20 text-slate-300", ring: "border-slate-500/40 from-slate-500/12", num: "text-slate-100" },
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

/** Counts that need attention. Tiles with 0 stay but look calm. */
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
                "surface group flex h-full min-h-32 flex-col justify-between gap-3 rounded-2xl border p-4 transition duration-200 hover:-translate-y-0.5 hover:border-primary/40 motion-reduce:hover:translate-y-0",
                busy ? cn("bg-gradient-to-br to-transparent", tone.ring) : "border-border",
              )}
            >
              <span className="flex items-start justify-between gap-2">
                <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-xl", busy ? tone.chip : "bg-muted text-muted-foreground")}>
                  <Icon className="size-5" aria-hidden />
                </span>
                <span className={cn("text-4xl leading-none font-semibold tracking-tight tabular-nums", busy ? tone.num : "text-muted-foreground/70")}>{t.count}</span>
              </span>
              <span>
                <span className="block text-[0.95rem] leading-tight font-semibold">{t.label}</span>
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
          "flex min-h-16 items-center justify-center gap-2.5 rounded-2xl border px-3 text-center text-[0.95rem] font-semibold transition active:scale-[0.98]",
          a.primary ? "glow-primary border-primary bg-primary text-primary-foreground hover:brightness-105" : "surface border-border hover:border-primary/50",
        );
        return (
          <li key={a.label}>
            {a.external ? (
              <a href={a.href} target="_blank" rel="noopener noreferrer" className={cls}>
                <Icon className="size-5 shrink-0" aria-hidden /> {a.label}
              </a>
            ) : (
              <Link href={a.href} className={cls}>
                <Icon className="size-5 shrink-0" aria-hidden /> {a.label}
              </Link>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export interface HeroAction {
  /** English label, kept to one or two simple words. */
  label: string;
  /** The same in simple Hindi. */
  hi: string;
  /** One short line under the label. */
  hint: string;
  href: string;
  icon: LucideIcon;
  primary?: boolean;
  /** Opens outside the app. */
  external?: boolean;
}

/**
 * The two or three things the person does all day, as large cards. The
 * primary card is lime; the others are quiet surfaces with a gradient edge.
 */
export function HeroActions({ actions, className }: { actions: HeroAction[]; className?: string }) {
  return (
    <ul className={cn("grid gap-3", actions.length > 2 ? "sm:grid-cols-3" : "sm:grid-cols-2", className)}>
      {actions.map((a) => {
        const Icon = a.icon;
        const cls = cn(
          "group relative flex min-h-28 items-center gap-4 overflow-hidden rounded-3xl p-5 transition duration-200 active:scale-[0.985] sm:min-h-36 sm:flex-col sm:items-start sm:justify-between sm:gap-6",
          a.primary
            ? "glow-primary bg-primary text-primary-foreground hover:brightness-105"
            : "surface edge-gradient text-foreground hover:-translate-y-0.5 motion-reduce:hover:translate-y-0",
        );
        const body = (
          <>
            <span
              className={cn(
                "relative z-10 flex size-14 shrink-0 items-center justify-center rounded-2xl",
                a.primary ? "bg-black/15 text-primary-foreground" : "bg-primary/15 text-primary",
              )}
            >
              <Icon className="size-7" aria-hidden />
            </span>
            <span className="relative z-10 grid min-w-0 flex-1 gap-0.5 sm:flex-none">
              <span className="flex items-center gap-2 text-2xl leading-tight font-semibold tracking-tight">
                {a.label}
                <ArrowRight className="size-5 opacity-60 transition group-hover:translate-x-1 group-hover:opacity-100" aria-hidden />
              </span>
              <span className={cn("text-base font-medium", a.primary ? "text-primary-foreground/80" : "text-primary")}>{a.hi}</span>
              <span className={cn("text-sm", a.primary ? "text-primary-foreground/70" : "text-muted-foreground")}>{a.hint}</span>
            </span>
          </>
        );
        return (
          <li key={a.label}>
            {a.external ? (
              <a href={a.href} target="_blank" rel="noopener noreferrer" className={cls}>
                {body}
              </a>
            ) : (
              <Link href={a.href} className={cls}>
                {body}
              </Link>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** Section heading with an icon chip, a count bubble and an optional "see all" link. */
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
      <div className="flex items-start gap-3">
        <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/12 text-primary">
          <Icon className="size-[1.15rem]" aria-hidden />
        </span>
        <div>
          <h2 className="flex items-center gap-2 text-lg leading-tight font-semibold tracking-tight">
            {title}
            {count !== undefined && count > 0 && (
              <span className="rounded-full bg-red-500/90 px-2 py-0.5 text-xs font-bold text-white tabular-nums">{count}</span>
            )}
          </h2>
          {hint && <p className="mt-0.5 text-sm text-muted-foreground">{hint}</p>}
        </div>
      </div>
      {href && (
        <Link href={href} className="flex items-center gap-1 rounded-full px-3 py-1.5 text-sm font-semibold text-primary transition hover:bg-primary/10">
          {hrefLabel} <ArrowRight className="size-4" aria-hidden />
        </Link>
      )}
    </div>
  );
}

function greetingFor(hour: number) {
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

/** Page heading: the date, a time-of-day greeting (or your own title) and one helpful line. */
export function Greeting({ name, line, title, children }: { name: string; line: string; title?: string; children?: React.ReactNode }) {
  const now = new Date();
  const date = new Intl.DateTimeFormat("en-IN", { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Kolkata" }).format(now);
  const hour = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hour12: false, timeZone: "Asia/Kolkata" }).format(now)) % 24;
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="grid gap-1.5">
        <p className="w-fit rounded-full border border-primary/25 bg-primary/10 px-3 py-0.5 text-xs font-semibold tracking-wide text-primary">{date}</p>
        <h1 className="text-3xl leading-tight font-semibold tracking-tight text-balance sm:text-4xl">{title ?? `${greetingFor(hour)}, ${name}`}</h1>
        <p className="max-w-2xl text-base text-pretty text-muted-foreground">{line}</p>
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
        className="h-12 w-full rounded-2xl border bg-card/80 pr-3 pl-11 text-base transition outline-none placeholder:text-muted-foreground/70 focus:border-primary focus:ring-4 focus:ring-primary/15"
      />
    </Form>
  );
}
