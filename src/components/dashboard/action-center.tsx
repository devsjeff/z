"use client";

import { useCallback, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { ArrowRight, BellRing, CheckCircle2, ClipboardList, CreditCard, HelpCircle, MapPinned, PhoneCall, Wallet, X } from "lucide-react";
import { CopyTextButton } from "@/components/copy-text-button";

export type DashboardAction = {
  id: string;
  kind: "payment" | "call" | "task" | "upi" | "preview" | "progress" | "help" | "find";
  title: string;
  detail: string;
  href: string;
  buttonLabel: string;
  external?: boolean;
  copyText?: string;
};

type GuideRole = "sales" | "client";
const guideDismissedInMemory = new Set<string>();

const iconFor = {
  payment: CreditCard,
  call: PhoneCall,
  task: ClipboardList,
  upi: Wallet,
  preview: CheckCircle2,
  progress: MapPinned,
  help: HelpCircle,
  find: MapPinned,
} satisfies Record<DashboardAction["kind"], typeof CreditCard>;

const guideCopy: Record<GuideRole, { title: string; steps: string[] }> = {
  sales: {
    title: "New here? Start with these 3 steps",
    steps: [
      "Find a customer on Google Maps, register them and call.",
      "When the customer is ready, choose a design and make the order.",
      "Send the secure ZEP payment link. Work starts after payment is confirmed.",
    ],
  },
  client: {
    title: "Welcome. Here is how your website moves forward",
    steps: [
      "Pay only through the secure link shown here when a payment is due.",
      "Open your project to see progress and your preview.",
      "Use Support to ask a question or request a change.",
    ],
  },
};

/**
 * Action reminders come from the current server data. Only the first-visit
 * guide dismissal is stored in this browser; no notification-read record is
 * written to the database.
 */
export function DashboardActionCenter({
  role,
  userId,
  actions,
}: {
  role: GuideRole;
  userId: string;
  actions: DashboardAction[];
}) {
  const guideKey = `zep-dashboard-guide-v1:${role}:${userId}`;
  const [hiddenReminderId, setHiddenReminderId] = useState<string | null>(null);
  const subscribe = useCallback((onStoreChange: () => void) => {
    window.addEventListener("storage", onStoreChange);
    window.addEventListener("zep-dashboard-guide-change", onStoreChange);
    return () => {
      window.removeEventListener("storage", onStoreChange);
      window.removeEventListener("zep-dashboard-guide-change", onStoreChange);
    };
  }, []);
  const getSnapshot = useCallback(() => {
    try {
      return window.localStorage.getItem(guideKey) !== "closed";
    } catch {
      return !guideDismissedInMemory.has(guideKey);
    }
  }, [guideKey]);
  const showGuide = useSyncExternalStore(subscribe, getSnapshot, () => false);

  function closeGuide() {
    try {
      window.localStorage.setItem(guideKey, "closed");
    } catch {
      // Keep the guide usable when browser storage is unavailable.
      guideDismissedInMemory.add(guideKey);
    }
    window.dispatchEvent(new Event("zep-dashboard-guide-change"));
  }

  const guide = guideCopy[role];

  return (
    <section aria-labelledby="dashboard-actions-title" className="grid gap-3 rounded-3xl border-2 border-primary/45 bg-card p-4 shadow-lg shadow-primary/5 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="flex items-center gap-2 text-xs font-black tracking-[0.14em] text-primary uppercase">
            <BellRing className="size-4" aria-hidden /> Your next steps
          </p>
          <h2 id="dashboard-actions-title" className="mt-1 text-xl font-black sm:text-2xl">
            {actions.length ? "Do these first" : "You are all caught up"}
          </h2>
        </div>
        <span className="rounded-full border px-3 py-1 text-sm font-bold tabular-nums">
          {actions.length} {actions.length === 1 ? "action" : "actions"}
        </span>
      </div>

      {showGuide && (
        <aside className="relative rounded-2xl border border-sky-300/40 bg-sky-500/10 p-4 pr-12" aria-label="Getting started guide">
          <button
            type="button"
            onClick={closeGuide}
            aria-label="Close getting started guide"
            className="absolute top-3 right-3 inline-flex size-9 items-center justify-center rounded-full border border-border bg-background/70 text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
          >
            <X className="size-4" />
          </button>
          <h3 className="font-extrabold">{guide.title}</h3>
          <ol className="mt-2 grid gap-1.5 text-sm text-muted-foreground sm:grid-cols-3">
            {guide.steps.map((step, index) => (
              <li key={step} className="flex items-start gap-2">
                <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-black text-primary-foreground">{index + 1}</span>
                <span>{step}</span>
              </li>
            ))}
          </ol>
          <p className="mt-2 text-xs text-muted-foreground">Close this guide on this device. Action reminders above stay until they are handled.</p>
        </aside>
      )}

      {!showGuide && actions[0] && hiddenReminderId !== actions[0].id && (
        <aside className="relative rounded-2xl border-2 border-amber-400/60 bg-amber-500/10 p-4 pr-14" role="status" aria-live="polite">
          <button
            type="button"
            onClick={() => setHiddenReminderId(actions[0].id)}
            aria-label="Close this reminder pop-up"
            className="absolute top-3 right-3 inline-flex size-9 items-center justify-center rounded-full border border-border bg-background/70 text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
          >
            <X className="size-4" />
          </button>
          <p className="text-xs font-black tracking-wide text-amber-800 uppercase dark:text-amber-200">Needs attention</p>
          <p className="mt-1 font-extrabold">{actions[0].title}</p>
          <p className="mt-1 text-sm text-muted-foreground">Close this pop-up if you want. The action and count stay below until it is handled.</p>
          <div className="mt-3">
            {actions[0].external ? (
              <a href={actions[0].href} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-4 font-extrabold text-primary-foreground">
                {actions[0].buttonLabel} <ArrowRight className="size-4" aria-hidden />
              </a>
            ) : (
              <Link href={actions[0].href} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-4 font-extrabold text-primary-foreground">
                {actions[0].buttonLabel} <ArrowRight className="size-4" aria-hidden />
              </Link>
            )}
          </div>
        </aside>
      )}

      {actions.length ? (
        <ol className="grid gap-2 sm:grid-cols-2">
          {actions.map((action, index) => {
            const Icon = iconFor[action.kind];
            const primary = index === 0;
            const actionClass = primary
              ? "inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2 text-center font-black text-primary-foreground shadow-[0_3px_0_0_var(--primary-shadow)] hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              : "inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border-2 bg-background px-4 py-2 text-center font-bold hover:border-primary/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";
            return (
              <li key={action.id} className={`min-w-0 rounded-2xl border p-3 ${primary ? "border-primary/50 bg-primary/5 sm:col-span-2" : "bg-background/50"}`}>
                <div className="flex items-start gap-3">
                  <span className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${primary ? "bg-primary text-primary-foreground" : "bg-muted text-primary"}`}>
                    <Icon className="size-5" aria-hidden />
                  </span>
                  <div className="min-w-0 flex-1">
                    <h3 className="font-extrabold leading-snug">{action.title}</h3>
                    <p className="mt-0.5 text-sm text-muted-foreground">{action.detail}</p>
                    <div className="mt-3 grid gap-2 sm:flex sm:flex-wrap">
                      {action.external ? (
                        <a href={action.href} target="_blank" rel="noopener noreferrer" className={actionClass}>
                          {action.buttonLabel} <ArrowRight className="size-4" aria-hidden />
                        </a>
                      ) : (
                        <Link href={action.href} className={actionClass}>
                          {action.buttonLabel} <ArrowRight className="size-4" aria-hidden />
                        </Link>
                      )}
                      {action.copyText && <CopyTextButton text={action.copyText} label="Copy payment link" successMessage="Payment link copied" />}
                    </div>
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="rounded-2xl border border-emerald-400/30 bg-emerald-500/5 p-4 text-sm text-muted-foreground">
          Nothing needs attention right now. Your next updates will appear here automatically.
        </p>
      )}
    </section>
  );
}
