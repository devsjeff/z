"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { NativeSelect } from "@/components/forms/native-select";
import { reportPaymentConcernAction, updatePaymentConcernAction } from "@/lib/payments/concern-actions";

/** Confidential report that only the founder can read. */
export function ConcernForm({ projects = [], defaultProjectId = "" }: { projects?: { id: string; label: string }[]; defaultProjectId?: string }) {
  const [message, setMessage] = useState("");
  const [projectId, setProjectId] = useState(defaultProjectId);
  const [sent, setSent] = useState<string | null>(null);
  const [pending, start] = useTransition();

  if (sent) {
    return (
      <p role="status" className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-3 text-sm">
        Thank you. Your report <strong className="font-mono">{sent}</strong> was sent privately to the founder.
      </p>
    );
  }
  return (
    <form
      className="grid gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await reportPaymentConcernAction({ message, projectId });
          if (r.ok) setSent(r.data.reference);
          else toast.error(r.error);
        });
      }}
    >
      {projects.length > 0 && (
        <div className="grid gap-1.5">
          <Label htmlFor="concern-project">Project (optional)</Label>
          <NativeSelect id="concern-project" value={projectId} onChange={(e) => setProjectId(e.target.value)}>
            <option value="">Not about a specific project</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </NativeSelect>
        </div>
      )}
      <div className="grid gap-1.5">
        <Label htmlFor="concern-message">What happened?</Label>
        <Textarea
          id="concern-message"
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          rows={4}
          maxLength={2000}
          placeholder="Example: I was asked to pay the balance on a personal UPI ID instead of the payment link."
          required
        />
      </div>
      <Button type="submit" disabled={pending} className="w-fit">
        {pending ? <Loader2 className="animate-spin" /> : <ShieldAlert />} Send privately to the founder
      </Button>
      <p className="text-xs text-muted-foreground">Only the founder can read this. Managers, sales agents and developers cannot see it.</p>
    </form>
  );
}

export function ConcernStatusControl({ id, status, note }: { id: string; status: string; note: string | null }) {
  const [s, setS] = useState(status);
  const [n, setN] = useState(note ?? "");
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <form
      className="grid gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await updatePaymentConcernAction({ id, status: s, note: n });
          if (r.ok) {
            toast.success(r.message ?? "Saved");
            router.refresh();
          } else toast.error(r.error);
        });
      }}
    >
      <NativeSelect aria-label="Status" value={s} onChange={(e) => setS(e.target.value)}>
        <option value="open">Open</option>
        <option value="investigating">Investigating</option>
        <option value="resolved">Resolved</option>
      </NativeSelect>
      <Textarea aria-label="Private note" value={n} onChange={(e) => setN(e.target.value)} rows={2} maxLength={2000} placeholder="Private note (founder only)" />
      <Button type="submit" size="sm" variant="outline" disabled={pending} className="w-fit">
        {pending && <Loader2 className="animate-spin" />} Save
      </Button>
    </form>
  );
}
