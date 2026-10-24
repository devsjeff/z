import type { Metadata } from "next";
import { ListChecks, Send } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { can } from "@/lib/domain/roles";
import { TASK_AUDIENCE_LABELS, type TaskAudience } from "@/lib/domain/workspace";
import { getMyTasks, getTeamTasks, todayInIndia } from "@/lib/queries/workspace";
import { formatDate } from "@/lib/format";
import { Greeting, SectionTitle } from "@/components/workspace/blocks";
import { TaskList } from "@/components/workspace/task-list";
import { TaskComposer, type PersonOption } from "@/components/workspace/composers";
import { CancelTaskButton } from "./task-controls";

export const metadata: Metadata = { title: "Tasks" };

export default async function TasksPage() {
  const user = await requireUser();
  const canAssign = can(user.role, "tasks.assign");
  const supabase = await createClient();
  const [mine, team, people] = await Promise.all([
    getMyTasks(),
    canAssign ? getTeamTasks() : Promise.resolve([]),
    canAssign
      ? supabase.from("profiles").select("id, full_name, role").eq("is_active", true).neq("role", "client").order("full_name")
      : Promise.resolve({ data: [] }),
  ]);
  const open = mine.filter((t) => !t.done).length;

  return (
    <div className="grid gap-8">
      <Greeting name={user.fullName.split(" ")[0]} title="Tasks" line={canAssign ? "Your tasks, and the tasks you gave to the team." : "Tasks from your manager or the founder. Tap one when it is done."}>
        {canAssign && !user.viewedBy && <TaskComposer people={(people.data ?? []) as PersonOption[]} />}
      </Greeting>

      <section className="grid gap-4">
        <SectionTitle icon={ListChecks} title="My tasks" count={open} />
        <TaskList tasks={mine} today={todayInIndia()} emptyText="No tasks for you right now." />
      </section>

      {canAssign && (
        <section className="grid gap-4">
          <SectionTitle icon={Send} title="Tasks given to the team" hint="Open tasks and how many people finished them." />
          {team.length === 0 ? (
            <p className="rounded-2xl border-2 border-dashed p-5 text-base text-muted-foreground">No open team tasks.</p>
          ) : (
            <ul className="grid gap-2">
              {team.map((t) => {
                const pct = t.targets ? Math.round((t.done / t.targets) * 100) : 0;
                return (
                  <li key={t.id} className="grid gap-2 rounded-2xl border-2 bg-card p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-base font-extrabold">
                          {t.priority === "high" && <span className="mr-2 rounded bg-red-500 px-1.5 py-0.5 text-xs font-black text-white uppercase">Urgent</span>}
                          {t.title}
                        </p>
                        <p className="text-sm text-muted-foreground">
                          For: {t.audience === "person" ? t.assignee_name : TASK_AUDIENCE_LABELS[t.audience as TaskAudience]} · by {t.created_by_name} · {formatDate(t.created_at)}
                          {t.due_on ? ` · finish by ${formatDate(t.due_on)}` : ""}
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="text-2xl font-black tabular-nums">
                          {t.done}/{t.targets}
                        </span>
                        {!user.viewedBy && <CancelTaskButton taskId={t.id} />}
                      </div>
                    </div>
                    <div className="h-2.5 overflow-hidden rounded-full bg-muted" aria-label={`${t.done} of ${t.targets} done`}>
                      <div className="h-full rounded-full bg-emerald-500" style={{ width: `${pct}%` }} />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
