"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { FileUp, Loader2, Send, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { NativeSelect } from "@/components/forms/native-select";
import { ActionDialog, useServerAction } from "@/components/forms/action-dialog";
import { createClient } from "@/lib/supabase/client";
import type { AvailableTransition } from "@/lib/domain/project-status";
import { ASSET_BUCKET, ASSET_KIND_LABELS, ASSET_KINDS, validateUploadMeta, type AssetKind } from "@/lib/domain/uploads";
import { PRIORITIES, PRIORITY_LABELS, type Priority } from "@/lib/validation/intake";
import type { DeveloperLoad } from "@/lib/queries/projects";
import {
  addUpdateAction,
  assignTeamAction,
  confirmUploadAction,
  createUploadUrlAction,
  removeAssetAction,
  removeCoDeveloperAction,
  submitProjectAction,
  transitionAction,
  updateLinksAction,
  updatePlanAction,
  updateProgressAction,
} from "../actions";

export function TransitionButtons({ projectId, transitions }: { projectId: string; transitions: AvailableTransition[] }) {
  const { pending, run } = useServerAction();
  if (transitions.length === 0) return null;
  return (
    <div className="grid gap-2">
      {transitions.map((t) =>
        t.requiresNote || t.destructive ? (
          <ActionDialog
            key={t.to}
            trigger={
              <Button
                variant={t.destructive ? "destructive" : t.to === "revision_requested" ? "outline" : "secondary"}
                disabled={!!t.blockedReason}
                className="w-full justify-start"
              >
                {t.label}
              </Button>
            }
            title={t.label}
            description={
              t.to === "revision_requested"
                ? "Explain clearly what needs to change. The developer is notified and the note is added to the project history."
                : t.to === "draft"
                  ? "The request goes back to the sales agent. Say what information is missing."
                  : "This change is recorded in the project history."
            }
            confirmLabel={t.label}
            noteLabel="Note"
            noteRequired={t.requiresNote}
            destructive={t.destructive}
            onConfirm={(note) => transitionAction(projectId, t.to, note)}
          />
        ) : (
          <Button
            key={t.to}
            variant={
              t.to === "ready_for_delivery" || t.to === "delivered" || t.to === "internal_review" ? "default" : "secondary"
            }
            disabled={pending || !!t.blockedReason}
            className="w-full justify-start"
            onClick={() => run(() => transitionAction(projectId, t.to, ""))}
          >
            {pending && <Loader2 className="animate-spin" />}
            {t.label}
          </Button>
        ),
      )}
      {transitions
        .filter((t) => t.blockedReason)
        .map((t) => (
          <p key={`${t.to}-reason`} className="text-muted-foreground text-xs">
            {t.label}: {t.blockedReason}
          </p>
        ))}
    </div>
  );
}

export function SubmitDraftButton({ projectId }: { projectId: string }) {
  const { pending, run } = useServerAction();
  return (
    <Button className="w-full" disabled={pending} onClick={() => run(() => submitProjectAction(projectId))}>
      {pending ? <Loader2 className="animate-spin" /> : <Send />}
      Submit to managers
    </Button>
  );
}

function loadLabel(d: DeveloperLoad) {
  if (d.active === null || d.capacity === null) return d.full_name;
  return `${d.full_name} — ${d.active}/${d.capacity} projects${d.overdue ? `, ${d.overdue} overdue` : ""}${d.available ? "" : " · full"}`;
}

/** Assign a lead developer and an optional second developer, showing each person's workload. */
export function AssignTeam({
  projectId,
  developers,
  leadId,
  coId,
}: {
  projectId: string;
  developers: DeveloperLoad[];
  leadId: string | null;
  coId: string | null;
}) {
  const [lead, setLead] = useState(leadId ?? "");
  const [co, setCo] = useState(coId ?? "");
  const onProject = (id: string) => id === leadId || id === coId;
  // Developers already on this project keep their slot; others must have capacity.
  const selectable = (d: DeveloperLoad) => d.available || onProject(d.id);
  const free = developers.filter((d) => d.available).length;
  return (
    <ActionDialog
      trigger={
        <Button variant={leadId ? "outline" : "default"} className="w-full">
          {leadId ? "Change developers" : "Assign developers"}
        </Button>
      }
      title={leadId ? "Change developers" : "Assign developers"}
      description="Choose a lead developer and, for bigger projects, a second developer. Both are notified and get access immediately. A developer stays busy until the project is completed."
      confirmLabel="Assign"
      noteLabel="Note for the developers"
      onConfirm={(note) =>
        lead
          ? assignTeamAction(projectId, lead, co || null, note)
          : Promise.resolve({ ok: false as const, error: "Choose a lead developer." })
      }
    >
      <div className="grid gap-3">
        <div className="grid gap-1.5">
          <Label htmlFor="lead-dev">Lead developer</Label>
          <NativeSelect id="lead-dev" value={lead} onChange={(e) => setLead(e.target.value)}>
            <option value="">Choose…</option>
            {developers.map((d) => (
              <option key={d.id} value={d.id} disabled={!selectable(d) || d.id === co}>
                {loadLabel(d)}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="co-dev">Second developer (optional)</Label>
          <NativeSelect id="co-dev" value={co} onChange={(e) => setCo(e.target.value)}>
            <option value="">No second developer</option>
            {developers.map((d) => (
              <option key={d.id} value={d.id} disabled={!selectable(d) || d.id === lead}>
                {loadLabel(d)}
              </option>
            ))}
          </NativeSelect>
        </div>
        {developers.length === 0 ? (
          <p className="text-muted-foreground text-xs">No active developers. Add one from Team &amp; accounts.</p>
        ) : (
          <p className="text-muted-foreground text-xs">
            {free} of {developers.length} developers can take a new project. Full developers are greyed out; the founder can
            change the limit in Settings.
          </p>
        )}
      </div>
    </ActionDialog>
  );
}

export function RemoveCoDeveloper({ projectId, name }: { projectId: string; name: string }) {
  return (
    <ActionDialog
      trigger={
        <Button variant="ghost" size="sm">
          Remove {name}
        </Button>
      }
      title={`Remove ${name} from this project?`}
      description="The lead developer keeps the project. The removed developer loses access and is notified."
      confirmLabel="Remove"
      noteLabel="Reason (optional)"
      onConfirm={(note) => removeCoDeveloperAction(projectId, note)}
    >
      <span />
    </ActionDialog>
  );
}

export function PlanForm({ projectId, priority, deadline }: { projectId: string; priority: Priority; deadline: string | null }) {
  const [p, setP] = useState<Priority>(priority);
  const [d, setD] = useState(deadline ?? "");
  return (
    <ActionDialog
      trigger={
        <Button variant="outline" size="sm">
          Change priority / deadline
        </Button>
      }
      title="Priority and deadline"
      description="Changes are recorded and the developer is notified."
      confirmLabel="Save"
      noteLabel="Reason"
      onConfirm={(reason) => updatePlanAction(projectId, { priority: p, deadline: d, reason })}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor="plan-priority">Priority</Label>
          <NativeSelect id="plan-priority" value={p} onChange={(e) => setP(e.target.value as Priority)}>
            {PRIORITIES.map((x) => (
              <option key={x} value={x}>
                {PRIORITY_LABELS[x]}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div className="grid gap-2">
          <Label htmlFor="plan-deadline">Deadline</Label>
          <Input id="plan-deadline" type="date" value={d} onChange={(e) => setD(e.target.value)} />
        </div>
      </div>
    </ActionDialog>
  );
}

export function LinksForm({
  projectId,
  repoUrl,
  previewUrl,
  liveUrl,
  canPublish,
}: {
  projectId: string;
  repoUrl: string | null;
  previewUrl: string | null;
  liveUrl: string | null;
  canPublish: boolean;
}) {
  const [repo, setRepo] = useState(repoUrl ?? "");
  const [preview, setPreview] = useState(previewUrl ?? "");
  const [live, setLive] = useState(liveUrl ?? "");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, start] = useTransition();
  const router = useRouter();
  function save(e: React.FormEvent) {
    e.preventDefault();
    start(async () => {
      const result = await updateLinksAction(projectId, preview, live, repo);
      if (result.ok) {
        setErrors({});
        toast.success(result.message ?? "Saved");
        router.refresh();
      } else {
        setErrors(result.fieldErrors ?? {});
        toast.error(result.error);
      }
    });
  }
  return (
    <form onSubmit={save} className="grid gap-3">
      <div className="grid gap-1.5">
        <Label htmlFor="repo-url">Company GitHub repository</Label>
        <Input
          id="repo-url"
          type="url"
          value={repo}
          onChange={(e) => setRepo(e.target.value)}
          placeholder="https://github.com/company/client-project"
          aria-invalid={!!errors.repoUrl}
        />
        {errors.repoUrl && <p className="text-destructive text-xs">{errors.repoUrl}</p>}
        <p className="text-muted-foreground text-xs">Keep the repository private and under the company GitHub organization.</p>
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="preview-url">Preview URL</Label>
        <Input
          id="preview-url"
          type="url"
          value={preview}
          onChange={(e) => setPreview(e.target.value)}
          placeholder="https://preview.example.com"
          aria-invalid={!!errors.previewUrl}
        />
        {errors.previewUrl && <p className="text-destructive text-xs">{errors.previewUrl}</p>}
      </div>
      {canPublish ? (
        <div className="grid gap-1.5">
          <Label htmlFor="live-url">Live website URL</Label>
          <Input
            id="live-url"
            type="url"
            value={live}
            onChange={(e) => setLive(e.target.value)}
            placeholder="https://www.client-site.com"
            aria-invalid={!!errors.liveUrl}
          />
          {errors.liveUrl && <p className="text-destructive text-xs">{errors.liveUrl}</p>}
          <p className="text-muted-foreground text-xs">Available only after the final payment is verified.</p>
        </div>
      ) : (
        <p className="bg-muted/30 text-muted-foreground rounded-lg border p-3 text-xs">
          Only a manager or founder can record the live website after full payment. Add the preview link here for review.
        </p>
      )}
      <p className="bg-muted/30 text-muted-foreground rounded-lg border p-3 text-xs">
        Never ask clients or developers for passwords. Use GitHub/Vercel invitations or an ownership transfer after full payment.
      </p>
      <Button type="submit" variant="secondary" disabled={pending}>
        {pending && <Loader2 className="animate-spin" />}
        Save links
      </Button>
    </form>
  );
}

export function ProgressForm({ projectId, percent }: { projectId: string; percent: number }) {
  const [value, setValue] = useState(percent);
  const [note, setNote] = useState("");
  const { pending, run } = useServerAction();
  return (
    <form
      className="grid gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        run(
          () => updateProgressAction(projectId, value, note),
          () => setNote(""),
        );
      }}
    >
      <div className="grid gap-1.5">
        <div className="flex items-center justify-between">
          <Label htmlFor="progress">Progress</Label>
          <span className="text-sm font-medium tabular-nums">{value}%</span>
        </div>
        <input
          id="progress"
          type="range"
          min={0}
          max={100}
          step={5}
          value={value}
          onChange={(e) => setValue(Number(e.target.value))}
          className="w-full accent-[var(--primary)]"
        />
      </div>
      <Textarea
        aria-label="Progress note"
        placeholder="What did you finish? (optional, shown in the timeline)"
        value={note}
        onChange={(e) => setNote(e.target.value)}
        rows={2}
        maxLength={5000}
      />
      <Button type="submit" variant="secondary" disabled={pending}>
        {pending && <Loader2 className="animate-spin" />}
        Update progress
      </Button>
    </form>
  );
}

const KIND_LABELS: Record<string, string> = {
  comment: "Comment",
  progress: "Progress note",
  blocker: "Blocker",
  review_note: "Review note",
  requirement_change: "Requirement change",
};

export function UpdateComposer({
  projectId,
  kinds,
  canChooseVisibility,
}: {
  projectId: string;
  kinds: string[];
  canChooseVisibility: boolean;
}) {
  const [kind, setKind] = useState(kinds[0]);
  const [body, setBody] = useState("");
  const [visibility, setVisibility] = useState<"everyone" | "internal">("everyone");
  const { pending, run } = useServerAction();
  return (
    <form
      className="grid gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (!body.trim()) return void toast.error("Write a message first.");
        run(
          () => addUpdateAction(projectId, { kind, body, visibility }),
          () => setBody(""),
        );
      }}
    >
      <Label htmlFor="update-body" className="sr-only">
        Message
      </Label>
      <Textarea
        id="update-body"
        rows={3}
        value={body}
        onChange={(e) => setBody(e.target.value)}
        placeholder="Write an update or comment…"
        maxLength={5000}
      />
      <div className="flex flex-wrap items-center gap-2">
        <NativeSelect aria-label="Update type" value={kind} onChange={(e) => setKind(e.target.value)} className="w-48">
          {kinds.map((k) => (
            <option key={k} value={k}>
              {KIND_LABELS[k]}
            </option>
          ))}
        </NativeSelect>
        {canChooseVisibility && (
          <NativeSelect
            aria-label="Who can see this"
            value={visibility}
            onChange={(e) => setVisibility(e.target.value as "everyone" | "internal")}
            className="w-56"
          >
            <option value="everyone">Visible to everyone on the project</option>
            <option value="internal">Internal (hidden from sales)</option>
          </NativeSelect>
        )}
        <Button type="submit" className="ml-auto" disabled={pending}>
          {pending ? <Loader2 className="animate-spin" /> : <Send />}
          Post
        </Button>
      </div>
    </form>
  );
}

export function AssetUploader({ projectId }: { projectId: string }) {
  const [kind, setKind] = useState<AssetKind>("reference_image");
  const [busy, setBusy] = useState(false);
  const router = useRouter();

  async function upload(list: FileList | null) {
    if (!list || list.length === 0) return;
    setBusy(true);
    const supabase = createClient();
    let uploaded = 0;
    for (const file of Array.from(list)) {
      const metaError = validateUploadMeta({ name: file.name, size: file.size, type: file.type });
      if (metaError) {
        toast.error(metaError);
        continue;
      }
      const signed = await createUploadUrlAction(projectId, { name: file.name, size: file.size, type: file.type });
      if (!signed.ok) {
        toast.error(signed.error);
        continue;
      }
      const res = await supabase.storage
        .from(ASSET_BUCKET)
        .uploadToSignedUrl(signed.data.path, signed.data.token, file, { contentType: file.type });
      if (res.error) {
        toast.error(`"${file.name}" failed to upload.`);
        continue;
      }
      const confirmed = await confirmUploadAction({ projectId, path: signed.data.path, kind, originalName: file.name });
      if (!confirmed.ok) toast.error(confirmed.error);
      else uploaded += 1;
    }
    setBusy(false);
    if (uploaded) {
      toast.success(`${uploaded} file${uploaded > 1 ? "s" : ""} uploaded`);
      router.refresh();
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <NativeSelect aria-label="File type" value={kind} onChange={(e) => setKind(e.target.value as AssetKind)} className="w-44">
        {ASSET_KINDS.map((k) => (
          <option key={k} value={k}>
            {ASSET_KIND_LABELS[k]}
          </option>
        ))}
      </NativeSelect>
      <Button variant="outline" size="sm" asChild disabled={busy}>
        <label className="cursor-pointer">
          {busy ? <Loader2 className="animate-spin" /> : <FileUp />}
          {busy ? "Uploading…" : "Upload files"}
          <input
            type="file"
            multiple
            className="sr-only"
            accept="image/png,image/jpeg,image/webp,image/gif,application/pdf"
            disabled={busy}
            onChange={(e) => {
              void upload(e.target.files);
              e.target.value = "";
            }}
          />
        </label>
      </Button>
    </div>
  );
}

export function RemoveAssetButton({ assetId, name }: { assetId: string; name: string }) {
  return (
    <ActionDialog
      trigger={
        <Button variant="ghost" size="icon-sm" aria-label={`Remove ${name}`}>
          <Trash2 />
        </Button>
      }
      title="Remove file?"
      description={`"${name}" will be permanently removed from this project.`}
      confirmLabel="Remove"
      destructive
      onConfirm={() => removeAssetAction(assetId)}
    />
  );
}
