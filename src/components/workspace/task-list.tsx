"use client";

import { useOptimistic, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarClock, Check, ClipboardList, Users } from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import { setTaskDoneAction } from "@/app/(app)/workspace/actions";

export interface TaskItem {
  id: string;
  title: string;
  details: string;
  due_on: string | null;
  priority: "normal" | "high";
  project_id: string | null;
  created_by_name: string;
  done: boolean;
  group_task: boolean;
}

function dueLabel(due: string | null, today: string): { text: string; late: boolean } | null {
  if (!due) return null;
  if (due < today) return { text: "Late", late: true };
  if (due === today) return { text: "Today", late: true };
  return { text: new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short" }).format(new Date(`${due}T00:00:00`)), late: false };
}

/** Big tick-box rows: one tap marks a task done (and tells the person who gave it). */
export function TaskList({ tasks, today, emptyText = "No tasks for you right now." }: { tasks: TaskItem[]; today: string; emptyText?: string }) {
  const [optimistic, setDone] = useOptimistic(tasks, (state, change: { id: string; done: boolean }) =>
    state.map((t) => (t.id === change.id ? { ...t, done: change.done } : t)),
  );
  const [, start] = useTransition();
  const router = useRouter();

  if (optimistic.length === 0) {
    return (
      <p className="flex items-center gap-3 rounded-2xl border-2 border-dashed p-5 text-base text-muted-foreground">
        <ClipboardList className="size-6" aria-hidden /> {emptyText}
      </p>
    );
  }
  return (
    <ul className="grid gap-2">
      {optimistic.map((t) => {
        const due = dueLabel(t.due_on, today);
        return (
          <li key={t.id}>
            <button
              type="button"
              aria-pressed={t.done}
              onClick={() =>
                start(async () => {
                  setDone({ id: t.id, done: !t.done });
                  const res = await setTaskDoneAction(t.id, !t.done);
                  if (!res.ok) toast.error(res.error);
                  else toast.success(res.message ?? "Saved");
                  router.refresh();
                })
              }
              className={cn(
                "flex w-full items-start gap-3 rounded-2xl border-2 p-3 text-left transition active:scale-[0.99]",
                t.done ? "border-emerald-500/40 bg-emerald-500/5" : t.priority === "high" ? "border-red-500/60 bg-red-500/5" : "border-border bg-card hover:border-primary/60",
              )}
            >
              <span
                className={cn(
                  "mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl border-2",
                  t.done ? "border-emerald-500 bg-emerald-500 text-white" : "border-muted-foreground/50",
                )}
                aria-hidden
              >
                {t.done && <Check className="size-5" strokeWidth={3} />}
              </span>
              <span className="min-w-0 flex-1">
                <span className={cn("block text-base font-bold", t.done && "text-muted-foreground line-through")}>
                  {t.priority === "high" && !t.done && <span className="mr-2 rounded bg-red-500 px-1.5 py-0.5 text-xs font-black text-white uppercase">Urgent</span>}
                  {t.title}
                </span>
                {t.details && !t.done && <span className="mt-0.5 block text-sm text-muted-foreground">{t.details}</span>}
                <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                  <span>From {t.created_by_name}</span>
                  {t.group_task && (
                    <span className="flex items-center gap-1">
                      <Users className="size-3.5" aria-hidden /> Team task
                    </span>
                  )}
                  {due && (
                    <span className={cn("flex items-center gap-1 font-bold", due.late && !t.done && "text-red-300")}>
                      <CalendarClock className="size-3.5" aria-hidden /> {due.text}
                    </span>
                  )}
                </span>
              </span>
            </button>
            {t.project_id && !t.done && (
              <Link href={`/projects/${t.project_id}`} className="mt-1 ml-14 inline-block text-xs font-bold text-primary hover:underline">
                Open project →
              </Link>
            )}
          </li>
        );
      })}
    </ul>
  );
}
