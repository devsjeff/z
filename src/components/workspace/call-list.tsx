"use client";

import { CALL_LEVELS, callLevel, DAILY_CALL_GOAL } from "@/lib/domain/sales-training";
import { createElement, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlarmClock,
  Ban,
  Hourglass,
  Loader2,
  MessageCircle,
  NotebookPen,
  Phone,
  PhoneMissed,
  ThumbsDown,
  ThumbsUp,
  type LucideIcon,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import { CATEGORY_LABELS, type BusinessCategory } from "@/lib/domain/page-templates";
import { CALL_OUTCOME_HELP, CALL_OUTCOME_LABELS, type CallOutcome } from "@/lib/domain/workspace";
import { categoryIcon } from "@/app/(site)/site-data";
import { recordCallAction } from "@/app/(app)/workspace/actions";
import { MESSAGE_LABELS, suggestedMessage, whatsappMessage, whatsappUrl } from "@/lib/domain/sales-kit";

export interface CallItem {
  id: string;
  reference: string;
  name: string;
  business_name: string;
  phone: string;
  category: BusinessCategory | null;
  city: string;
  status: string;
  follow_up_on: string | null;
  callback_at: string | null;
  last_outcome: CallOutcome | null;
  call_attempts: number;
  message: string;
}

const OUTCOME_LOOK: Record<CallOutcome, { icon: LucideIcon; cls: string }> = {
  interested: { icon: ThumbsUp, cls: "border-emerald-500/70 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25" },
  call_back: { icon: AlarmClock, cls: "border-sky-500/70 bg-sky-500/15 text-sky-200 hover:bg-sky-500/25" },
  no_answer: { icon: PhoneMissed, cls: "border-amber-400/70 bg-amber-400/10 text-amber-200 hover:bg-amber-400/20" },
  busy: { icon: Hourglass, cls: "border-amber-400/70 bg-amber-400/10 text-amber-200 hover:bg-amber-400/20" },
  not_interested: { icon: ThumbsDown, cls: "border-red-500/60 bg-red-500/10 text-red-200 hover:bg-red-500/20" },
  wrong_number: { icon: Ban, cls: "border-slate-500/60 bg-slate-500/10 text-slate-200 hover:bg-slate-500/20" },
};
const OUTCOME_ORDER: CallOutcome[] = ["interested", "call_back", "no_answer", "busy", "not_interested", "wrong_number"];

function time(iso: string) {
  return new Intl.DateTimeFormat("en-IN", { weekday: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }).format(new Date(iso));
}

/** WhatsApp with the message that fits this client's stage already typed in. */
function waLink(lead: CallItem, kit: { me?: string; shareLink?: string | null }) {
  const kind = suggestedMessage(lead.status, lead.last_outcome);
  return { href: whatsappUrl(lead.phone, whatsappMessage(kind, { name: lead.name, me: kit.me, link: kit.shareLink })), label: MESSAGE_LABELS[kind].en };
}

/** Quick call-back choices, as ISO times. */
function callbackChoices(now = new Date()) {
  const at = (days: number, hour: number) => {
    const d = new Date(now);
    d.setDate(d.getDate() + days);
    d.setHours(hour, 0, 0, 0);
    return d;
  };
  const inOneHour = new Date(now.getTime() + 60 * 60_000);
  const evening = at(0, 18);
  return [
    { label: "In 1 hour", at: inOneHour },
    ...(evening.getTime() - now.getTime() > 30 * 60_000 ? [{ label: "Today 6 PM", at: evening }] : []),
    { label: "Tomorrow 11 AM", at: at(1, 11) },
    { label: "Tomorrow 5 PM", at: at(1, 17) },
  ];
}

/**
 * Today's calls. Each client card: one tap to call or WhatsApp, then one tap
 * to say what happened. The client then leaves the list until it is due again.
 */
export function CallList({
  leads,
  callsToday,
  later,
  limit,
  me,
  shareLink,
}: {
  leads: CallItem[];
  callsToday: number;
  later: number;
  /** First name of the sales person, used in WhatsApp messages. */
  me?: string;
  /** Their design-gallery link with referral, used in the "Send designs" message. */
  shareLink?: string | null;
  /** Show only the first N (dashboard). */
  limit?: number;
}) {
  const [filter, setFilter] = useState<string>("all");
  const [doneIds, setDoneIds] = useState<string[]>([]);
  const [doneCount, setDoneCount] = useState(0);
  const visible = leads.filter((l) => !doneIds.includes(l.id));
  const categories = useMemo(() => {
    const m = new Map<string, number>();
    for (const l of visible) m.set(l.category ?? "other", (m.get(l.category ?? "other") ?? 0) + 1);
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  }, [visible]);
  const shown = visible.filter((l) => filter === "all" || (l.category ?? "other") === filter);
  const list = limit ? shown.slice(0, limit) : shown;
  const made = callsToday + doneCount;
  const level = callLevel(made);
  const pace = level === "low" ? "red" : level === "average" ? "yellow" : "green";
  const levelInfo = CALL_LEVELS.find((l) => l.level === level)!;

  return (
    <div className="grid gap-4">
      <div className="surface flex items-center gap-4 rounded-3xl border p-4 sm:gap-6 sm:p-5">
        <div className="relative size-24 shrink-0 sm:size-28" role="img" aria-label={`${made} of ${DAILY_CALL_GOAL} calls made today`}>
          <svg viewBox="0 0 100 100" className="size-full -rotate-90">
            <circle cx="50" cy="50" r="42" fill="none" strokeWidth="9" className="stroke-white/10" />
            <circle
              cx="50"
              cy="50"
              r="42"
              fill="none"
              strokeWidth="9"
              strokeLinecap="round"
              strokeDasharray={2 * Math.PI * 42}
              strokeDashoffset={2 * Math.PI * 42 * (1 - Math.min(1, made / DAILY_CALL_GOAL))}
              className={cn("transition-[stroke-dashoffset] duration-700", pace === "red" ? "stroke-red-400" : pace === "yellow" ? "stroke-amber-300" : "stroke-emerald-400")}
            />
          </svg>
          <span className="absolute inset-0 flex flex-col items-center justify-center leading-none">
            <span className="text-3xl font-semibold tracking-tight tabular-nums">{made}</span>
            <span className="mt-1 text-[0.7rem] font-medium text-muted-foreground">of {DAILY_CALL_GOAL}</span>
          </span>
        </div>
        <div className="grid min-w-0 gap-1">
          <p className="text-lg leading-tight font-semibold tracking-tight">Calls today · आज की कॉल</p>
          <p className={cn("text-sm font-medium", pace === "red" ? "text-red-300" : pace === "yellow" ? "text-amber-200" : "text-emerald-300")}>
            {levelInfo.label.en}
            <span className="block text-xs font-normal text-muted-foreground">{levelInfo.label.hi}</span>
          </p>
          <p className="text-sm text-muted-foreground">
            <strong className="font-semibold text-foreground">{visible.length}</strong> left to call · 100 में से सिर्फ़ 2–3 हाँ कहते हैं, इसलिए ज़्यादा कॉल ज़रूरी हैं।
          </p>
        </div>
      </div>

      {categories.length > 1 && (
        <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1" role="tablist" aria-label="Filter by business type">
          <FilterChip active={filter === "all"} onClick={() => setFilter("all")} label="All" count={visible.length} />
          {categories.map(([cat, n]) => (
            <FilterChip
              key={cat}
              active={filter === cat}
              onClick={() => setFilter(cat)}
              label={CATEGORY_LABELS[cat as BusinessCategory] ?? "Other"}
              count={n}
              icon={categoryIcon(cat)}
            />
          ))}
        </div>
      )}

      {list.length === 0 ? (
        <div className="grid justify-items-center gap-3 rounded-2xl border-2 border-dashed p-8 text-center">
          <Phone className="size-10 text-muted-foreground" aria-hidden />
          <p className="text-lg font-extrabold">No calls due right now</p>
          <p className="text-sm text-muted-foreground">
            {later > 0 ? `${later} client${later === 1 ? " is" : "s are"} planned for later.` : "Add a new client to start calling."}
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            <Link href="/register" className="rounded-xl bg-primary px-4 py-3 text-base font-bold text-primary-foreground">
              Register customer
            </Link>
            {later > 0 && (
              <Link href="/leads?due=upcoming&owner=me" className="rounded-xl border-2 px-4 py-3 text-base font-bold">
                See later calls
              </Link>
            )}
          </div>
        </div>
      ) : (
        <ul className="grid gap-3 lg:grid-cols-2">
          {list.map((l) => (
            <li key={l.id} className="min-w-0">
              <CallCard
                lead={l}
                me={me}
                shareLink={shareLink}
                onDone={() => {
                  setDoneIds((d) => [...d, l.id]);
                  setDoneCount((c) => c + 1);
                }}
              />
            </li>
          ))}
        </ul>
      )}
      {limit && shown.length > limit && (
        <Link href="/calls" className="justify-self-start rounded-xl border-2 px-4 py-3 text-base font-bold hover:border-primary">
          See all {shown.length} calls →
        </Link>
      )}
    </div>
  );
}

function FilterChip({ active, onClick, label, count, icon: Icon }: { active: boolean; onClick: () => void; label: string; count: number; icon?: LucideIcon }) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={cn(
        "flex min-h-11 shrink-0 items-center gap-2 rounded-full border-2 px-4 text-sm font-bold whitespace-nowrap",
        active ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card hover:border-primary/60",
      )}
    >
      {Icon && <Icon className="size-4" aria-hidden />}
      {label}
      <span className={cn("rounded-full px-2 text-xs tabular-nums", active ? "bg-primary-foreground/20" : "bg-muted")}>{count}</span>
    </button>
  );
}

function CallCard({ lead, onDone, me, shareLink }: { lead: CallItem; onDone: () => void; me?: string; shareLink?: string | null }) {
  const wa = waLink(lead, { me, shareLink });
  const [picking, setPicking] = useState(false);
  const [noteOpen, setNoteOpen] = useState(false);
  const [note, setNote] = useState("");
  const [custom, setCustom] = useState("");
  const [pending, start] = useTransition();
  const router = useRouter();
  const title = lead.business_name || lead.name;
  const callbackDue = lead.callback_at ? new Date(lead.callback_at) : null;

  function save(outcome: CallOutcome, callbackAt?: Date) {
    start(async () => {
      const res = await recordCallAction({ leadId: lead.id, outcome, note, callbackAt: callbackAt ? callbackAt.toISOString() : "" });
      if (res.ok) {
        toast.success(`${title}: ${CALL_OUTCOME_LABELS[outcome]}`);
        onDone();
        router.refresh();
      } else {
        toast.error(res.error);
      }
    });
  }

  return (
    <article className={cn("grid min-w-0 gap-3 rounded-2xl border-2 bg-card p-4", callbackDue && "border-sky-500/60")}>
      <header className="flex items-start gap-3">
        <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary">
          {createElement(categoryIcon(lead.category ?? "other"), { className: "size-6", "aria-hidden": true })}
        </span>
        <div className="min-w-0 flex-1">
          <Link href={`/leads/${lead.id}`} className="block truncate text-lg leading-tight font-extrabold hover:underline">
            {title}
          </Link>
          <p className="truncate text-sm text-muted-foreground">
            {lead.business_name ? `${lead.name} · ` : ""}
            {lead.city || "—"} · {CATEGORY_LABELS[lead.category ?? "other"] ?? "Other"}
          </p>
          <p className="mt-1 flex flex-wrap gap-1.5 text-xs font-bold">
            {lead.status === "new" && <span className="rounded-full bg-red-500 px-2 py-0.5 text-white">NEW</span>}
            {callbackDue && <span className="rounded-full bg-sky-500 px-2 py-0.5 text-white">Call back {time(lead.callback_at!)}</span>}
            {lead.last_outcome && <span className="rounded-full bg-muted px-2 py-0.5">Last: {CALL_OUTCOME_LABELS[lead.last_outcome]}</span>}
            {lead.call_attempts > 0 && <span className="rounded-full bg-muted px-2 py-0.5">Tried {lead.call_attempts}×</span>}
          </p>
        </div>
      </header>

      <div className="grid grid-cols-2 gap-2">
        <a href={`tel:${lead.phone.replace(/[^\d+]/g, "")}`} className="flex min-h-14 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-3 text-base font-extrabold text-white hover:bg-emerald-500">
          <Phone className="size-5" aria-hidden /> Call
        </a>
        <a
          href={wa.href}
          target="_blank"
          rel="noopener noreferrer"
          title={`Opens WhatsApp with “${wa.label}” ready to send`}
          className="flex min-h-14 flex-col items-center justify-center rounded-xl bg-[#25d366] px-3 text-base leading-tight font-extrabold text-[#062b14] hover:brightness-110"
        >
          <span className="flex items-center gap-2">
            <MessageCircle className="size-5" aria-hidden /> WhatsApp
          </span>
          <span className="text-[11px] font-bold opacity-80">{wa.label}</span>
        </a>
      </div>
      <p className="-mt-1 text-center text-sm font-semibold tabular-nums text-muted-foreground">{lead.phone}</p>

      {picking ? (
        <div className="grid min-w-0 gap-2 rounded-xl border-2 border-sky-500/60 bg-sky-500/10 p-3">
          <div className="flex items-center justify-between">
            <p className="text-base font-extrabold">When should you call back?</p>
            <button type="button" onClick={() => setPicking(false)} aria-label="Cancel" className="rounded-lg p-1.5 hover:bg-muted">
              <X className="size-5" />
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {callbackChoices().map((c) => (
              <button
                key={c.label}
                type="button"
                disabled={pending}
                onClick={() => save("call_back", c.at)}
                className="min-h-12 rounded-xl border-2 border-sky-500/60 bg-card px-2 text-sm font-extrabold hover:bg-sky-500/20"
              >
                {c.label}
              </button>
            ))}
          </div>
          <label className="grid min-w-0 gap-1 text-sm font-bold">
            Or pick a date and time
            <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] gap-2">
              <input
                type="datetime-local"
                value={custom}
                onChange={(e) => setCustom(e.target.value)}
                className="h-12 w-full min-w-0 rounded-xl border-2 bg-background px-2 text-base"
              />
              <button
                type="button"
                disabled={!custom || pending}
                onClick={() => save("call_back", new Date(custom))}
                className="rounded-xl bg-sky-500 px-4 font-extrabold text-white disabled:opacity-50"
              >
                Save
              </button>
            </div>
          </label>
        </div>
      ) : (
        <div className="grid gap-2">
          <p className="text-sm font-extrabold">What happened on the call?</p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {OUTCOME_ORDER.map((o) => {
              const look = OUTCOME_LOOK[o];
              const OIcon = look.icon;
              return (
                <button
                  key={o}
                  type="button"
                  disabled={pending}
                  title={CALL_OUTCOME_HELP[o]}
                  onClick={() => (o === "call_back" ? setPicking(true) : save(o))}
                  className={cn("flex min-h-14 flex-col items-center justify-center gap-1 rounded-xl border-2 px-2 py-2 text-sm font-extrabold transition active:scale-[0.97] disabled:opacity-60", look.cls)}
                >
                  {pending ? <Loader2 className="size-5 animate-spin" /> : <OIcon className="size-5" aria-hidden />}
                  {CALL_OUTCOME_LABELS[o]}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {noteOpen ? (
        <label className="grid gap-1 text-sm font-bold">
          Note about this client (saved with your next tap)
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value.slice(0, 500))}
            rows={2}
            placeholder="e.g. Owner is Ramesh, wants 5 pages, budget ₹9,000"
            className="rounded-xl border-2 bg-background p-2 text-base font-normal"
          />
          <span className="text-xs font-normal text-muted-foreground">{note.length}/500</span>
        </label>
      ) : (
        <button type="button" onClick={() => setNoteOpen(true)} className="flex items-center gap-2 justify-self-start text-sm font-bold text-primary hover:underline">
          <NotebookPen className="size-4" aria-hidden /> Add a note
        </button>
      )}
    </article>
  );
}
