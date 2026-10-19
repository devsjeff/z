"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export type ClientActionResult = { ok: true; message?: string } | { ok: false; error: string };

/**
 * Confirmation dialog for important actions, with an optional/required note.
 * The server action receives the note and must re-check permissions itself.
 */
export function ActionDialog({
  trigger,
  title,
  description,
  confirmLabel,
  noteLabel,
  noteRequired = false,
  notePlaceholder,
  destructive = false,
  pendingLabel,
  refreshAfter = true,
  children,
  onConfirm,
}: {
  trigger: React.ReactNode;
  title: string;
  description?: React.ReactNode;
  confirmLabel: string;
  noteLabel?: string;
  noteRequired?: boolean;
  notePlaceholder?: string;
  destructive?: boolean;
  pendingLabel?: string;
  /** Set false when the server action revalidates the current route itself. */
  refreshAfter?: boolean;
  children?: React.ReactNode;
  onConfirm: (note: string, form: FormData) => Promise<ClientActionResult>;
}) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (noteRequired && note.trim() === "") {
      setError("Please add a short note.");
      return;
    }
    const form = new FormData(event.currentTarget);
    setError(null);
    startTransition(async () => {
      try {
        const result = await onConfirm(note.trim(), form);
        if (result.ok) {
          toast.success(result.message ?? "Saved");
          setOpen(false);
          setNote("");
          if (refreshAfter) router.refresh();
        } else {
          setError(result.error);
        }
      } catch {
        setError("The action could not be completed. Refresh the page and try again.");
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={(v) => { setOpen(v); if (!v) setError(null); }}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <form onSubmit={submit} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            {description && <DialogDescription>{description}</DialogDescription>}
          </DialogHeader>
          {children}
          {noteLabel && (
            <div className="grid gap-2">
              <Label htmlFor="action-note">
                {noteLabel}
                {noteRequired ? "" : " (optional)"}
              </Label>
              <Textarea
                id="action-note"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={notePlaceholder}
                maxLength={2000}
                rows={4}
              />
            </div>
          )}
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={pending}>
              Cancel
            </Button>
            <Button type="submit" variant={destructive ? "destructive" : "default"} disabled={pending}>
              {pending && <Loader2 className="animate-spin" />}
              {pending ? pendingLabel ?? confirmLabel : confirmLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Run a server action from a button with toast feedback and refresh. */
export function useServerAction() {
  const [pending, startTransition] = useTransition();
  const router = useRouter();
  function run(fn: () => Promise<ClientActionResult>, onDone?: () => void) {
    startTransition(async () => {
      try {
        const result = await fn();
        if (result.ok) {
          toast.success(result.message ?? "Saved");
          router.refresh();
          onDone?.();
        } else {
          toast.error(result.error);
        }
      } catch {
        toast.error("The action could not be completed. Refresh the page and try again.");
      }
    });
  }
  return { pending, run };
}
