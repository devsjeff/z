"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Bug, Headset, HelpCircle, Loader2, PencilRuler, Send, Shapes } from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { NativeSelect } from "@/components/forms/native-select";
import { useServerAction } from "@/components/forms/action-dialog";
import { TICKET_KIND_LABELS, TICKET_KINDS, TICKET_STATUS_LABELS, TICKET_STATUSES, type TicketKind, type TicketStatus } from "@/lib/domain/support";
import { PRIORITIES, PRIORITY_LABELS, type Priority } from "@/lib/validation/intake";
import { addTicketMessageAction, createTicketAction, updateTicketAction } from "@/lib/support/actions";

const KIND_ICONS: Record<TicketKind, React.ComponentType<{ className?: string }>> = {
  bug: Bug,
  query: HelpCircle,
  remote_support: Headset,
  change_request: PencilRuler,
  other: Shapes,
};

const KIND_HINTS: Record<TicketKind, string> = {
  bug: "Something on the website is broken or not working.",
  query: "Ask anything about your project or website.",
  remote_support: "Get help over a call or screen-share at a time that suits you.",
  change_request: "You want something added or changed.",
  other: "Anything else.",
};

export function NewTicketForm({
  projects,
  defaultProjectId,
  detailBase,
  isClient,
}: {
  projects: { id: string; label: string }[];
  defaultProjectId?: string;
  detailBase: string;
  isClient: boolean;
}) {
  const [projectId, setProjectId] = useState(defaultProjectId ?? projects[0]?.id ?? "");
  const [kind, setKind] = useState<TicketKind>("bug");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState<Priority>("normal");
  const [preferredTime, setPreferredTime] = useState("");
  const [pending, start] = useTransition();
  const router = useRouter();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    start(async () => {
      const r = await createTicketAction({ projectId, kind, title, description, priority, preferredTime });
      if (!r.ok) return void toast.error(r.error);
      toast.success(r.message ?? "Sent");
      router.push(`${detailBase}/${r.data.ticketId}`);
    });
  }

  if (projects.length === 0) {
    return <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">No projects available yet. Once a project is linked to your account you can raise requests here.</p>;
  }

  return (
    <form onSubmit={submit} className="grid gap-5">
      <div className="grid gap-1.5">
        <Label htmlFor="t-project">Project</Label>
        <NativeSelect id="t-project" value={projectId} onChange={(e) => setProjectId(e.target.value)}>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label}
            </option>
          ))}
        </NativeSelect>
      </div>
      <fieldset className="grid gap-2">
        <legend className="mb-1 text-sm font-medium">What do you need?</legend>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5" role="radiogroup">
          {TICKET_KINDS.map((k) => {
            const Icon = KIND_ICONS[k];
            const active = kind === k;
            return (
              <button
                key={k}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setKind(k)}
                className={cn(
                  "flex flex-col items-start gap-1.5 rounded-xl border p-3 text-left text-sm transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
                  active ? "border-primary bg-primary/10" : "hover:bg-muted",
                )}
              >
                <Icon className={cn("size-5", active ? "text-primary" : "text-muted-foreground")} />
                <span className="font-medium">{TICKET_KIND_LABELS[k]}</span>
                <span className="text-xs text-muted-foreground">{KIND_HINTS[k]}</span>
              </button>
            );
          })}
        </div>
      </fieldset>
      <div className="grid gap-1.5">
        <Label htmlFor="t-title">Short title</Label>
        <Input id="t-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} placeholder="e.g. Contact form is not sending messages" />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="t-desc">Details</Label>
        <Textarea id="t-desc" rows={5} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={5000} placeholder="What happened, on which page, and on which device (phone / computer)?" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <Label htmlFor="t-priority">How urgent is it?</Label>
          <NativeSelect id="t-priority" value={priority} onChange={(e) => setPriority(e.target.value as Priority)}>
            {(isClient ? PRIORITIES.filter((p) => p !== "urgent") : PRIORITIES).map((p) => (
              <option key={p} value={p}>
                {PRIORITY_LABELS[p]}
              </option>
            ))}
          </NativeSelect>
        </div>
        {kind === "remote_support" && (
          <div className="grid gap-1.5">
            <Label htmlFor="t-time">Preferred time for remote help</Label>
            <Input id="t-time" value={preferredTime} onChange={(e) => setPreferredTime(e.target.value)} maxLength={200} placeholder="e.g. Tomorrow 11 AM – 1 PM" />
          </div>
        )}
      </div>
      <Button type="submit" size="lg" disabled={pending} className="w-full sm:w-fit">
        {pending ? <Loader2 className="animate-spin" /> : <Send />} Send request
      </Button>
    </form>
  );
}

export function ReplyForm({ ticketId, allowInternal }: { ticketId: string; allowInternal: boolean }) {
  const [body, setBody] = useState("");
  const [internal, setInternal] = useState(false);
  const { pending, run } = useServerAction();
  return (
    <form
      className="grid gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (!body.trim()) return void toast.error("Write a message first.");
        run(() => addTicketMessageAction(ticketId, body, internal), () => {
          setBody("");
          setInternal(false);
        });
      }}
    >
      <Label htmlFor="reply" className="sr-only">
        Reply
      </Label>
      <Textarea id="reply" rows={4} value={body} onChange={(e) => setBody(e.target.value)} maxLength={5000} placeholder="Write a reply…" />
      <div className="flex flex-wrap items-center gap-3">
        {allowInternal && (
          <label className="flex items-center gap-2 text-sm">
            <Checkbox checked={internal} onCheckedChange={(v) => setInternal(v === true)} />
            Internal note (hidden from the client)
          </label>
        )}
        <Button type="submit" className="ml-auto" disabled={pending}>
          {pending ? <Loader2 className="animate-spin" /> : <Send />} {internal ? "Add note" : "Send reply"}
        </Button>
      </div>
    </form>
  );
}

export function StaffTicketControls({
  ticketId,
  status,
  priority,
  assignedTo,
  assignees,
  canManage,
}: {
  ticketId: string;
  status: TicketStatus;
  priority: Priority;
  assignedTo: string | null;
  assignees: { id: string; full_name: string }[];
  canManage: boolean;
}) {
  const [s, setS] = useState<TicketStatus>(status);
  const [p, setP] = useState<Priority>(priority);
  const [a, setA] = useState(assignedTo ?? "");
  const { pending, run } = useServerAction();
  const statuses = canManage ? TICKET_STATUSES : TICKET_STATUSES.filter((x) => x !== "closed");
  return (
    <form
      className="grid gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        run(() =>
          updateTicketAction(ticketId, {
            status: s === status ? null : s,
            priority: canManage && p !== priority ? p : null,
            assignedTo: canManage && a && a !== assignedTo ? a : null,
          }),
        );
      }}
    >
      <div className="grid gap-1.5">
        <Label htmlFor="ts-status">Status</Label>
        <NativeSelect id="ts-status" value={s} onChange={(e) => setS(e.target.value as TicketStatus)}>
          {statuses.map((x) => (
            <option key={x} value={x}>
              {TICKET_STATUS_LABELS[x]}
            </option>
          ))}
        </NativeSelect>
      </div>
      {canManage && (
        <>
          <div className="grid gap-1.5">
            <Label htmlFor="ts-priority">Priority</Label>
            <NativeSelect id="ts-priority" value={p} onChange={(e) => setP(e.target.value as Priority)}>
              {PRIORITIES.map((x) => (
                <option key={x} value={x}>
                  {PRIORITY_LABELS[x]}
                </option>
              ))}
            </NativeSelect>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="ts-assign">Assigned to</Label>
            <NativeSelect id="ts-assign" value={a} onChange={(e) => setA(e.target.value)}>
              <option value="">Unassigned</option>
              {assignees.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.full_name}
                </option>
              ))}
            </NativeSelect>
          </div>
        </>
      )}
      <Button type="submit" disabled={pending}>
        {pending && <Loader2 className="animate-spin" />} Save
      </Button>
    </form>
  );
}

export function ClientTicketControls({ ticketId, status }: { ticketId: string; status: TicketStatus }) {
  const { pending, run } = useServerAction();
  if (status === "closed") return null;
  return (
    <div className="flex flex-wrap gap-2">
      {status === "resolved" && (
        <Button variant="outline" disabled={pending} onClick={() => run(() => updateTicketAction(ticketId, { status: "open", priority: null, assignedTo: null }))}>
          It is not fixed — reopen
        </Button>
      )}
      <Button variant="ghost" disabled={pending} onClick={() => run(() => updateTicketAction(ticketId, { status: "closed", priority: null, assignedTo: null }))}>
        Close request
      </Button>
    </div>
  );
}
