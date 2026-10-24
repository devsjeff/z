"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ClipboardPlus, Loader2, Megaphone, NotebookPen, Send } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/forms/native-select";
import { ROLE_LABELS, type Role } from "@/lib/domain/roles";
import {
  ANNOUNCEMENT_AUDIENCE_LABELS,
  ANNOUNCEMENT_AUDIENCES,
  announcementAudienceHint,
  TASK_AUDIENCE_LABELS,
  TASK_AUDIENCES,
  type AnnouncementAudience,
  type TaskAudience,
} from "@/lib/domain/workspace";
import { createAnnouncementAction, createTaskAction } from "@/app/(app)/workspace/actions";
import { addUpdateAction } from "@/app/(app)/projects/actions";

export interface PersonOption {
  id: string;
  full_name: string;
  role: Role;
}

const field = "h-12 w-full rounded-xl border-2 bg-background px-3 text-base outline-none focus:border-primary";

function PersonSelect({ id, people, value, onChange }: { id: string; people: PersonOption[]; value: string; onChange: (v: string) => void }) {
  return (
    <NativeSelect id={id} value={value} onChange={(e) => onChange(e.target.value)} className="h-12 text-base">
      <option value="">Choose a person…</option>
      {(["manager", "sales", "developer", "founder", "client"] as const).map((role) => {
        const group = people.filter((p) => p.role === role);
        return group.length ? (
          <optgroup key={role} label={`${ROLE_LABELS[role]}s`}>
            {group.map((p) => (
              <option key={p.id} value={p.id}>
                {p.full_name}
              </option>
            ))}
          </optgroup>
        ) : null;
      })}
    </NativeSelect>
  );
}

/** Founder / manager: give a task to one person or a whole group. */
export function TaskComposer({ people, label = "New task" }: { people: PersonOption[]; label?: string }) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [details, setDetails] = useState("");
  const [audience, setAudience] = useState<TaskAudience>("person");
  const [assigneeId, setAssigneeId] = useState("");
  const [dueOn, setDueOn] = useState("");
  const [urgent, setUrgent] = useState(false);
  const [pending, start] = useTransition();
  const router = useRouter();
  const staff = people.filter((p) => p.role !== "client");

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="lg" className="h-12 rounded-xl text-base font-bold">
          <ClipboardPlus /> {label}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-xl font-black">Give a task</DialogTitle>
          <DialogDescription>They see it at the top of their dashboard and get a notification. You see when it is done.</DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            start(async () => {
              const res = await createTaskAction({ title, details, audience, assigneeId, dueOn, priority: urgent ? "high" : "normal" });
              if (res.ok) {
                toast.success(res.message ?? "Task sent");
                setOpen(false);
                setTitle("");
                setDetails("");
                setAssigneeId("");
                setDueOn("");
                setUrgent(false);
                router.refresh();
              } else toast.error(res.error);
            });
          }}
        >
          <div className="grid gap-1.5">
            <Label htmlFor="task-title" className="text-base font-bold">What should they do?</Label>
            <input id="task-title" className={field} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={140} required placeholder="e.g. Call 50 gym owners today" />
            <p className="text-xs text-muted-foreground">Choose “All sales” and set today as the due date for a team-wide daily task. Call totals are tracked separately.</p>
          </div>
          <div className="grid gap-1.5">
            <Label className="text-base font-bold">For whom?</Label>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {TASK_AUDIENCES.map((a) => (
                <button
                  key={a}
                  type="button"
                  onClick={() => setAudience(a)}
                  aria-pressed={audience === a}
                  className={`min-h-11 rounded-xl border-2 px-2 text-sm font-bold ${audience === a ? "border-primary bg-primary/15 text-primary" : "border-border"}`}
                >
                  {TASK_AUDIENCE_LABELS[a]}
                </button>
              ))}
            </div>
          </div>
          {audience === "person" && (
            <div className="grid gap-1.5">
              <Label htmlFor="task-person" className="text-base font-bold">Person</Label>
              <PersonSelect id="task-person" people={staff} value={assigneeId} onChange={setAssigneeId} />
            </div>
          )}
          <div className="grid gap-1.5">
            <Label htmlFor="task-details" className="font-bold">Details (optional)</Label>
            <textarea id="task-details" className="rounded-xl border-2 bg-background p-3 text-base" rows={3} value={details} onChange={(e) => setDetails(e.target.value)} maxLength={1000} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <Label htmlFor="task-due" className="font-bold">Finish by (optional)</Label>
              <input id="task-due" type="date" className={field} value={dueOn} onChange={(e) => setDueOn(e.target.value)} />
            </div>
            <label className="flex min-h-12 items-center gap-3 self-end rounded-xl border-2 px-3 text-base font-bold">
              <input type="checkbox" className="size-5 accent-red-500" checked={urgent} onChange={(e) => setUrgent(e.target.checked)} />
              Urgent
            </label>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={pending}>
              Cancel
            </Button>
            <Button type="submit" size="lg" className="font-bold" disabled={pending || title.trim().length < 3 || (audience === "person" && !assigneeId)}>
              {pending ? <Loader2 className="animate-spin" /> : <Send />} Send task
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Founder / manager: post an announcement (managers cannot reach the founder). */
export function AnnouncementComposer({ people, isFounder, label = "Announce" }: { people: PersonOption[]; isFounder: boolean; label?: string }) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [audience, setAudience] = useState<AnnouncementAudience>("everyone");
  const [personId, setPersonId] = useState("");
  const [important, setImportant] = useState(false);
  const [days, setDays] = useState(7);
  const [pending, start] = useTransition();
  const router = useRouter();
  const choosable = people.filter((p) => isFounder || p.role !== "founder");

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="lg" variant="outline" className="h-12 rounded-xl border-2 text-base font-bold">
          <Megaphone /> {label}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-xl font-black">New announcement</DialogTitle>
          <DialogDescription>
            Shown at the top of their dashboard until they tap “Got it”. {isFounder ? "" : "Managers cannot send announcements to the founder."}
          </DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            start(async () => {
              const res = await createAnnouncementAction({ title, body, audience, personId, important, showDays: days });
              if (res.ok) {
                toast.success(res.message ?? "Sent");
                setOpen(false);
                setTitle("");
                setBody("");
                setPersonId("");
                setImportant(false);
                router.refresh();
              } else toast.error(res.error);
            });
          }}
        >
          <div className="grid gap-1.5">
            <Label htmlFor="ann-title" className="text-base font-bold">Headline</Label>
            <input id="ann-title" className={field} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} required placeholder="e.g. Office closed on Friday" />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="ann-body" className="font-bold">Message (optional)</Label>
            <textarea id="ann-body" className="rounded-xl border-2 bg-background p-3 text-base" rows={4} value={body} onChange={(e) => setBody(e.target.value)} maxLength={1500} />
          </div>
          <div className="grid gap-1.5">
            <Label className="text-base font-bold">Who should see it?</Label>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {ANNOUNCEMENT_AUDIENCES.map((a) => (
                <button
                  key={a}
                  type="button"
                  onClick={() => setAudience(a)}
                  aria-pressed={audience === a}
                  className={`min-h-11 rounded-xl border-2 px-2 text-sm font-bold ${audience === a ? "border-primary bg-primary/15 text-primary" : "border-border"}`}
                >
                  {ANNOUNCEMENT_AUDIENCE_LABELS[a]}
                </button>
              ))}
            </div>
            {announcementAudienceHint(audience, isFounder) && <p className="text-xs text-muted-foreground">{announcementAudienceHint(audience, isFounder)}</p>}
          </div>
          {audience === "person" && (
            <div className="grid gap-1.5">
              <Label htmlFor="ann-person" className="text-base font-bold">Person</Label>
              <PersonSelect id="ann-person" people={choosable} value={personId} onChange={setPersonId} />
            </div>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <Label htmlFor="ann-days" className="font-bold">Show for</Label>
              <NativeSelect id="ann-days" value={String(days)} onChange={(e) => setDays(Number(e.target.value))} className="h-12 text-base">
                {[1, 3, 7, 14, 30].map((d) => (
                  <option key={d} value={d}>
                    {d === 1 ? "1 day" : `${d} days`}
                  </option>
                ))}
              </NativeSelect>
            </div>
            <label className="flex min-h-12 items-center gap-3 self-end rounded-xl border-2 px-3 text-base font-bold">
              <input type="checkbox" className="size-5 accent-red-500" checked={important} onChange={(e) => setImportant(e.target.checked)} />
              Important (shown in red)
            </label>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={pending}>
              Cancel
            </Button>
            <Button type="submit" size="lg" className="font-bold" disabled={pending || title.trim().length < 3 || (audience === "person" && !personId)}>
              {pending ? <Loader2 className="animate-spin" /> : <Send />} Send
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Developer (or anyone on the project): a quick note on one of their projects. */
export function ProjectNoteComposer({ projects }: { projects: { id: string; label: string }[] }) {
  const [projectId, setProjectId] = useState(projects[0]?.id ?? "");
  const [kind, setKind] = useState<"progress" | "comment" | "blocker">("progress");
  const [body, setBody] = useState("");
  const [pending, start] = useTransition();
  const router = useRouter();
  if (projects.length === 0) return <p className="rounded-2xl border-2 border-dashed p-4 text-sm text-muted-foreground">No active projects to write about.</p>;
  const kinds = [
    { k: "progress" as const, label: "Progress" },
    { k: "comment" as const, label: "Comment" },
    { k: "blocker" as const, label: "I'm stuck" },
  ];
  return (
    <form
      className="grid gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const res = await addUpdateAction(projectId, { kind, body, visibility: "internal" });
          if (res.ok) {
            toast.success("Note added to the project");
            setBody("");
            router.refresh();
          } else toast.error(res.error);
        });
      }}
    >
      <NativeSelect value={projectId} onChange={(e) => setProjectId(e.target.value)} className="h-12 text-base" aria-label="Project">
        {projects.map((p) => (
          <option key={p.id} value={p.id}>
            {p.label}
          </option>
        ))}
      </NativeSelect>
      <div className="grid grid-cols-3 gap-2">
        {kinds.map(({ k, label }) => (
          <button
            key={k}
            type="button"
            aria-pressed={kind === k}
            onClick={() => setKind(k)}
            className={`min-h-11 rounded-xl border-2 text-sm font-bold ${kind === k ? (k === "blocker" ? "border-red-500 bg-red-500/15 text-red-200" : "border-primary bg-primary/15 text-primary") : "border-border"}`}
          >
            {label}
          </button>
        ))}
      </div>
      <textarea
        value={body}
        onChange={(e) => setBody(e.target.value.slice(0, 1000))}
        rows={3}
        placeholder={kind === "blocker" ? "What is stopping you? Your manager is told." : "What did you do? (only the team sees this)"}
        className="rounded-xl border-2 bg-background p-3 text-base"
        aria-label="Note"
      />
      <Button type="submit" size="lg" className="h-12 justify-self-start rounded-xl text-base font-bold" disabled={pending || body.trim().length < 2}>
        {pending ? <Loader2 className="animate-spin" /> : <NotebookPen />} Save note
      </Button>
    </form>
  );
}
