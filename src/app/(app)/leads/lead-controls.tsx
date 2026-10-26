"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowRightLeft, CalendarClock, Headset, Loader2, Mail, MessageCircle, Phone, Rocket, StickyNote, Users } from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { NativeSelect } from "@/components/forms/native-select";
import { ActionDialog, useServerAction } from "@/components/forms/action-dialog";
import { assignLeadAction, convertLeadAction, logLeadActivityAction, requestLeadDiscussionAction, setAttributionAction, setFollowUpAction, setLeadStatusAction } from "./actions";
import { LEAD_STATUS_LABELS, LEAD_TRANSITIONS, type LeadStatus, type LoggableActivityKind } from "@/lib/domain/leads";

function addDays(iso: string, days: number) {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function LeadStatusForm({ leadId, status }: { leadId: string; status: string }) {
  const next = LEAD_TRANSITIONS[status as LeadStatus] ?? [];
  const [to, setTo] = useState<string>(next[0] ?? "");
  const [reason, setReason] = useState("");
  const { pending, run } = useServerAction();
  if (next.length === 0) {
    return <p className="text-sm text-muted-foreground">This enquiry is won — its pipeline is complete.</p>;
  }
  return (
    <form
      className="grid gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => setLeadStatusAction(leadId, to, reason), () => setReason(""));
      }}
    >
      <div className="grid gap-1.5">
        <Label htmlFor="lead-status">Move to</Label>
        <NativeSelect id="lead-status" value={to} onChange={(e) => setTo(e.target.value)}>
          {next.map((x) => (
            <option key={x} value={x}>
              {LEAD_STATUS_LABELS[x]}
            </option>
          ))}
        </NativeSelect>
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="lead-status-note">{to === "lost" ? "Why was it lost?" : "Note (optional)"}</Label>
        <Textarea
          id="lead-status-note"
          rows={2}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          maxLength={500}
          required={to === "lost"}
          placeholder={to === "lost" ? "Chose another vendor, no budget, not reachable…" : "Quote of ₹25,000 shared on WhatsApp…"}
        />
      </div>
      <Button type="submit" variant={to === "lost" ? "outline" : "default"} disabled={pending || !to}>
        {pending && <Loader2 className="animate-spin" />} Update status
      </Button>
    </form>
  );
}

export function LeadOwnerForm({ leadId, ownerId, assignees }: { leadId: string; ownerId: string | null; assignees: { id: string; full_name: string }[] }) {
  const [owner, setOwner] = useState(ownerId ?? "");
  const [reason, setReason] = useState("");
  const { pending, run } = useServerAction();
  return (
    <form
      className="grid gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => assignLeadAction(leadId, owner || null, reason), () => setReason(""));
      }}
    >
      <Label htmlFor="lead-owner">Current owner</Label>
      <NativeSelect id="lead-owner" value={owner} onChange={(e) => setOwner(e.target.value)}>
        <option value="">Unassigned</option>
        {assignees.map((x) => (
          <option key={x.id} value={x.id}>
            {x.full_name}
          </option>
        ))}
      </NativeSelect>
      {owner !== (ownerId ?? "") && (
        <>
          <Input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} placeholder="Reason (optional), e.g. agent on leave" aria-label="Reason for reassigning" />
          <Button type="submit" size="sm" disabled={pending}>
            {pending ? <Loader2 className="animate-spin" /> : <Users />} Reassign
          </Button>
        </>
      )}
    </form>
  );
}

export function LeadFollowUpForm({ leadId, followUpOn, today, closed }: { leadId: string; followUpOn: string | null; today: string; closed: boolean }) {
  const [date, setDate] = useState(followUpOn ?? "");
  const { pending, run } = useServerAction();
  if (closed) {
    return <p className="text-sm text-muted-foreground">No follow-ups for won or lost enquiries. Reopen a lost enquiry to plan one.</p>;
  }
  const quick: [string, number][] = [
    ["Tomorrow", 1],
    ["In 3 days", 3],
    ["Next week", 7],
  ];
  return (
    <form
      className="grid gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => setFollowUpAction(leadId, date || null));
      }}
    >
      <Label htmlFor="lead-follow-up">Next follow-up</Label>
      <Input id="lead-follow-up" type="date" min={today} value={date} onChange={(e) => setDate(e.target.value)} />
      <div className="flex flex-wrap gap-1.5">
        {quick.map(([label, days]) => (
          <Button key={label} type="button" variant="outline" size="sm" onClick={() => setDate(addDays(today, days))}>
            {label}
          </Button>
        ))}
      </div>
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={pending || date === (followUpOn ?? "")}>
          {pending ? <Loader2 className="animate-spin" /> : <CalendarClock />} Save date
        </Button>
        {followUpOn && (
          <Button type="button" size="sm" variant="ghost" disabled={pending} onClick={() => run(() => setFollowUpAction(leadId, null), () => setDate(""))}>
            Clear
          </Button>
        )}
      </div>
    </form>
  );
}

const KIND_BUTTONS: { kind: LoggableActivityKind; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { kind: "call", label: "Call", icon: Phone },
  { kind: "whatsapp", label: "WhatsApp", icon: MessageCircle },
  { kind: "email", label: "Email", icon: Mail },
  { kind: "meeting", label: "Meeting", icon: Users },
  { kind: "note", label: "Note", icon: StickyNote },
];

export function LeadActivityForm({ leadId, today, closed }: { leadId: string; today: string; closed: boolean }) {
  const [kind, setKind] = useState<LoggableActivityKind>("call");
  const [body, setBody] = useState("");
  const [next, setNext] = useState("");
  const { pending, run } = useServerAction();
  return (
    <form
      className="grid gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        run(
          () => logLeadActivityAction(leadId, { kind, body, followUpOn: next || null }),
          () => {
            setBody("");
            setNext("");
          },
        );
      }}
    >
      <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="What happened">
        {KIND_BUTTONS.map(({ kind: k, label, icon: Icon }) => (
          <Button
            key={k}
            type="button"
            size="sm"
            role="radio"
            aria-checked={kind === k}
            variant={kind === k ? "default" : "outline"}
            onClick={() => setKind(k)}
          >
            <Icon /> {label}
          </Button>
        ))}
      </div>
      <Textarea
        rows={3}
        value={body}
        onChange={(e) => setBody(e.target.value)}
        maxLength={2000}
        required={kind === "note"}
        aria-label="Details"
        placeholder={kind === "note" ? "Write a note for the team…" : "What did you discuss? (optional)"}
      />
      <div className={cn("flex flex-wrap items-end gap-3", closed && "hidden")}>
        <div className="grid gap-1.5">
          <Label htmlFor="activity-next">Next follow-up (optional)</Label>
          <Input id="activity-next" type="date" min={today} value={next} onChange={(e) => setNext(e.target.value)} className="w-44" />
        </div>
        <p className="pb-2 text-xs text-muted-foreground">Logging a contact clears a follow-up that was due.</p>
      </div>
      <div>
        <Button type="submit" disabled={pending}>
          {pending && <Loader2 className="animate-spin" />} Add to history
        </Button>
      </div>
    </form>
  );
}

export function ConvertLeadButton({ leadId, templateId, label = "Convert to project" }: { leadId: string; templateId: string | null; label?: string }) {
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <Button
      size="lg"
      disabled={pending}
      onClick={() =>
        start(async () => {
          const r = await convertLeadAction(leadId);
          if (!r.ok) return void toast.error(r.error);
          toast.success(r.message ?? "Created");
          router.push(`/projects/${r.data.projectId}/edit${templateId ? `?template=${templateId}` : ""}`);
        })
      }
    >
      {pending ? <Loader2 className="animate-spin" /> : <Rocket />} {label}
    </Button>
  );
}

export function RequestManagementCallButton({ leadId }: { leadId: string }) {
  return (
    <ActionDialog
      trigger={<Button size="lg" variant="outline"><Headset /> Ask management to call</Button>}
      title="Ask management to call this client?"
      description="Use this only when the client asks to speak with a manager or founder. Routine call results stay in your Sales client book and do not notify management."
      confirmLabel="Send callback request"
      noteLabel="What should management know?"
      notePlaceholder="Optional: what the client wants to discuss"
      onConfirm={(reason) => requestLeadDiscussionAction(leadId, reason)}
    />
  );
}

export function AttributionDialog({
  projectId,
  acquisition,
  agentId,
  agents,
}: {
  projectId: string;
  acquisition: string;
  agentId: string | null;
  agents: { id: string; full_name: string }[];
}) {
  const [acq, setAcq] = useState(acquisition || "direct");
  const [agent, setAgent] = useState(agentId ?? "");
  return (
    <ActionDialog
      trigger={
        <Button variant="ghost" size="sm">
          <ArrowRightLeft /> Change
        </Button>
      }
      title="How did this customer come to us?"
      description="Internal only. Decides whether an agent earns commission or the customer gets the direct-customer discount. The old and new values and your reason are recorded in the audit log, and the agents are notified."
      confirmLabel="Save"
      noteLabel="Reason (required, at least 10 characters)"
      onConfirm={(note) => setAttributionAction(projectId, acq, acq === "direct" ? null : agent || null, note)}
    >
      <div className="grid gap-3">
        <div className="grid gap-1.5">
          <Label htmlFor="acq">Source</Label>
          <NativeSelect id="acq" value={acq} onChange={(e) => setAcq(e.target.value)}>
            <option value="direct">Direct customer (discount)</option>
            <option value="agent">Filed by an agent (commission)</option>
            <option value="agent_referral">Agent referral link (commission)</option>
          </NativeSelect>
        </div>
        {acq !== "direct" && (
          <div className="grid gap-1.5">
            <Label htmlFor="acq-agent">Agent</Label>
            <NativeSelect id="acq-agent" value={agent} onChange={(e) => setAgent(e.target.value)}>
              <option value="">Choose…</option>
              {agents.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.full_name}
                </option>
              ))}
            </NativeSelect>
          </div>
        )}
      </div>
    </ActionDialog>
  );
}
