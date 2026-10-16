"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { NativeSelect } from "@/components/forms/native-select";
import { ActionDialog, useServerAction } from "@/components/forms/action-dialog";
import { ISSUE_STATUS_LABELS, ISSUE_STATUSES, type IssueStatus } from "@/lib/domain/payments";
import { PRIORITIES, PRIORITY_LABELS, type Priority } from "@/lib/validation/intake";
import type { PersonRef } from "@/lib/types";
import { addIssueNoteAction, createIssueAction, updateIssueAction } from "../payments/actions";

export function NewIssueDialog({
  projectId,
  payments,
  assignees,
  label = "Report payment issue",
}: {
  projectId: string;
  payments: { id: string; reference: string }[];
  assignees: PersonRef[];
  label?: string;
}) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [paymentId, setPaymentId] = useState(payments[0]?.id ?? "");
  const [priority, setPriority] = useState<Priority>("normal");
  const [assignedTo, setAssignedTo] = useState("");
  const router = useRouter();
  return (
    <ActionDialog
      trigger={<Button variant="outline" size="sm">{label}</Button>}
      title="Report a payment issue"
      description="Use this for payment problems only — not development tasks."
      confirmLabel="Create issue"
      onConfirm={async () => {
        const result = await createIssueAction({
          projectId,
          paymentId: paymentId || null,
          title,
          description,
          priority,
          assignedTo: assignedTo || null,
        });
        if (result.ok) router.push(`/issues/${result.data.issueId}`);
        return result;
      }}
    >
      <div className="grid gap-3">
        <div className="grid gap-1.5">
          <Label htmlFor="issue-title">Short title</Label>
          <Input id="issue-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} placeholder="e.g. Client says they paid but status is pending" />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="issue-desc">Description</Label>
          <Textarea id="issue-desc" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={5000} />
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="grid gap-1.5">
            <Label htmlFor="issue-payment">Payment</Label>
            <NativeSelect id="issue-payment" value={paymentId} onChange={(e) => setPaymentId(e.target.value)}>
              <option value="">Not specific</option>
              {payments.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.reference}
                </option>
              ))}
            </NativeSelect>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="issue-priority">Priority</Label>
            <NativeSelect id="issue-priority" value={priority} onChange={(e) => setPriority(e.target.value as Priority)}>
              {PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {PRIORITY_LABELS[p]}
                </option>
              ))}
            </NativeSelect>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="issue-assignee">Assign to</Label>
            <NativeSelect id="issue-assignee" value={assignedTo} onChange={(e) => setAssignedTo(e.target.value)}>
              <option value="">Unassigned</option>
              {assignees.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.full_name}
                </option>
              ))}
            </NativeSelect>
          </div>
        </div>
      </div>
    </ActionDialog>
  );
}

export function IssueManagePanel({
  issueId,
  status,
  priority,
  assignedTo,
  resolutionSummary,
  assignees,
}: {
  issueId: string;
  status: IssueStatus;
  priority: Priority;
  assignedTo: string | null;
  resolutionSummary: string | null;
  assignees: PersonRef[];
}) {
  const [s, setS] = useState<IssueStatus>(status);
  const [p, setP] = useState<Priority>(priority);
  const [a, setA] = useState(assignedTo ?? "");
  const [summary, setSummary] = useState(resolutionSummary ?? "");
  const { pending, run } = useServerAction();
  return (
    <form
      className="grid gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        run(() =>
          updateIssueAction(issueId, {
            status: s,
            priority: p,
            assignedTo: a || null,
            clearAssignee: !a && Boolean(assignedTo),
            resolutionSummary: summary || null,
          }),
        );
      }}
    >
      <div className="grid gap-1.5">
        <Label htmlFor="issue-status">Status</Label>
        <NativeSelect id="issue-status" value={s} onChange={(e) => setS(e.target.value as IssueStatus)}>
          {ISSUE_STATUSES.map((x) => (
            <option key={x} value={x}>
              {ISSUE_STATUS_LABELS[x]}
            </option>
          ))}
        </NativeSelect>
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="issue-priority-m">Priority</Label>
        <NativeSelect id="issue-priority-m" value={p} onChange={(e) => setP(e.target.value as Priority)}>
          {PRIORITIES.map((x) => (
            <option key={x} value={x}>
              {PRIORITY_LABELS[x]}
            </option>
          ))}
        </NativeSelect>
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="issue-assign-m">Assigned to</Label>
        <NativeSelect id="issue-assign-m" value={a} onChange={(e) => setA(e.target.value)}>
          <option value="">Unassigned</option>
          {assignees.map((x) => (
            <option key={x.id} value={x.id}>
              {x.full_name}
            </option>
          ))}
        </NativeSelect>
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="issue-summary">Resolution summary</Label>
        <Textarea id="issue-summary" rows={3} value={summary} onChange={(e) => setSummary(e.target.value)} maxLength={2000} placeholder="Required to resolve or close" />
      </div>
      <Button type="submit" disabled={pending}>
        {pending && <Loader2 className="animate-spin" />}
        Save changes
      </Button>
    </form>
  );
}

export function StartInvestigatingButton({ issueId }: { issueId: string }) {
  const { pending, run } = useServerAction();
  return (
    <Button
      variant="secondary"
      disabled={pending}
      onClick={() =>
        run(() => updateIssueAction(issueId, { status: "investigating", priority: null, assignedTo: null, clearAssignee: false, resolutionSummary: null }))
      }
    >
      Mark as investigating
    </Button>
  );
}

export function IssueNoteForm({ issueId, canMarkTechnical }: { issueId: string; canMarkTechnical: boolean }) {
  const [body, setBody] = useState("");
  const [technical, setTechnical] = useState(false);
  const { pending, run } = useServerAction();
  return (
    <form
      className="grid gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (!body.trim()) return void toast.error("Write a note first.");
        run(() => addIssueNoteAction(issueId, body, technical), () => {
          setBody("");
          setTechnical(false);
        });
      }}
    >
      <Label htmlFor="issue-note" className="sr-only">
        Investigation note
      </Label>
      <Textarea id="issue-note" rows={3} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Add an investigation note…" maxLength={5000} />
      <div className="flex flex-wrap items-center gap-3">
        {canMarkTechnical && (
          <label className="flex items-center gap-2 text-sm">
            <Checkbox checked={technical} onCheckedChange={(v) => setTechnical(v === true)} />
            This resolves the technical part
          </label>
        )}
        <Button type="submit" className="ml-auto" disabled={pending}>
          {pending && <Loader2 className="animate-spin" />}
          Add note
        </Button>
      </div>
    </form>
  );
}
