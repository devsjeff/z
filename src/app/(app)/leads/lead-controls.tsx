"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowRightLeft, Loader2, Rocket } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { NativeSelect } from "@/components/forms/native-select";
import { ActionDialog, useServerAction } from "@/components/forms/action-dialog";
import { convertLeadAction, setAttributionAction, updateLeadAction } from "./actions";
import { LEAD_STATUS_LABELS } from "@/lib/domain/leads";


export function LeadUpdateForm({
  leadId,
  status,
  assignedTo,
  note,
  assignees,
  canAssign,
}: {
  leadId: string;
  status: string;
  assignedTo: string | null;
  note: string;
  assignees: { id: string; full_name: string }[];
  canAssign: boolean;
}) {
  const [s, setS] = useState(status);
  const [a, setA] = useState(assignedTo ?? "");
  const [n, setN] = useState(note);
  const { pending, run } = useServerAction();
  return (
    <form
      className="grid gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => updateLeadAction(leadId, { status: s === status ? null : s, assignedTo: canAssign && a !== (assignedTo ?? "") ? a : null, note: n }));
      }}
    >
      <div className="grid gap-1.5">
        <Label htmlFor="lead-status">Follow-up status</Label>
        <NativeSelect id="lead-status" value={s} onChange={(e) => setS(e.target.value)} disabled={status === "converted"}>
          {(status === "converted" ? ["converted"] : ["new", "contacted", "qualified", "lost"]).map((x) => (
            <option key={x} value={x}>
              {LEAD_STATUS_LABELS[x]}
            </option>
          ))}
        </NativeSelect>
      </div>
      {canAssign && (
        <div className="grid gap-1.5">
          <Label htmlFor="lead-assign">Assigned to</Label>
          <NativeSelect id="lead-assign" value={a} onChange={(e) => setA(e.target.value)}>
            <option value="">Unassigned</option>
            {assignees.map((x) => (
              <option key={x.id} value={x.id}>
                {x.full_name}
              </option>
            ))}
          </NativeSelect>
        </div>
      )}
      <div className="grid gap-1.5">
        <Label htmlFor="lead-note">Internal note</Label>
        <Textarea id="lead-note" rows={3} value={n} onChange={(e) => setN(e.target.value)} maxLength={2000} placeholder="Called on Monday, wants a quote for 6 pages…" />
      </div>
      <Button type="submit" disabled={pending}>
        {pending && <Loader2 className="animate-spin" />} Save
      </Button>
    </form>
  );
}

export function ConvertLeadButton({ leadId, templateId }: { leadId: string; templateId: string | null }) {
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
      {pending ? <Loader2 className="animate-spin" /> : <Rocket />} Convert to project
    </Button>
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
      description="Internal only. Decides whether an agent earns commission or the customer gets the direct-customer discount. Recorded in the audit log."
      confirmLabel="Save"
      onConfirm={() => setAttributionAction(projectId, acq, acq === "direct" ? null : agent || null)}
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
