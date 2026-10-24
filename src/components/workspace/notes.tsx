"use client";

import { useOptimistic, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Loader2, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { NOTE_LIMITS } from "@/lib/domain/workspace";
import { addNoteAction, deleteNoteAction, setNoteDoneAction } from "@/app/(app)/workspace/actions";

export interface NoteItem {
  id: string;
  body: string;
  done_at: string | null;
}

type Change = { type: "done"; id: string; done: boolean } | { type: "delete"; id: string } | { type: "add"; body: string };

/**
 * My own to-do list and notes. Private to me. Quick chips add common items in
 * one tap ("Gym calls today"). Limits keep it tidy: 300 characters, 50 open.
 */
export function MyNotes({ notes, quick = [] }: { notes: NoteItem[]; quick?: readonly string[] }) {
  const [text, setText] = useState("");
  const [pending, start] = useTransition();
  const router = useRouter();
  const [items, apply] = useOptimistic(notes, (state, c: Change) => {
    if (c.type === "add") return [{ id: `tmp-${state.length}`, body: c.body, done_at: null }, ...state];
    if (c.type === "delete") return state.filter((n) => n.id !== c.id);
    return state.map((n) => (n.id === c.id ? { ...n, done_at: c.done ? new Date().toISOString() : null } : n));
  });
  const open = items.filter((n) => !n.done_at);
  const done = items.filter((n) => n.done_at);
  const existing = new Set(open.map((n) => n.body.toLowerCase()));

  function add(body: string) {
    const value = body.trim();
    if (value.length < 2) return;
    start(async () => {
      apply({ type: "add", body: value });
      const res = await addNoteAction(value, "todo");
      if (res.ok) setText("");
      else toast.error(res.error);
      router.refresh();
    });
  }

  return (
    <div className="grid gap-3">
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          add(text);
        }}
      >
        <label className="sr-only" htmlFor="my-note">
          New to-do or note
        </label>
        <input
          id="my-note"
          value={text}
          onChange={(e) => setText(e.target.value.slice(0, NOTE_LIMITS.maxLength))}
          placeholder="Write a to-do or note…"
          className="h-12 min-w-0 flex-1 rounded-xl border-2 bg-background px-3 text-base outline-none focus:border-primary"
          maxLength={NOTE_LIMITS.maxLength}
        />
        <Button type="submit" size="lg" className="h-12 rounded-xl px-4 text-base font-bold" disabled={pending || text.trim().length < 2}>
          {pending ? <Loader2 className="animate-spin" /> : <Plus />} Add
        </Button>
      </form>
      <p className="-mt-1 text-xs text-muted-foreground">
        {text.length}/{NOTE_LIMITS.maxLength} letters · {open.length}/{NOTE_LIMITS.maxOpen} open · Only you can see these.
      </p>

      {quick.length > 0 && (
        <div className="flex flex-wrap gap-2" aria-label="Quick add">
          {quick
            .filter((q) => !existing.has(q.toLowerCase()))
            .map((q) => (
              <button
                key={q}
                type="button"
                disabled={pending}
                onClick={() => add(q)}
                className="flex min-h-10 items-center gap-1.5 rounded-full border-2 border-dashed px-3 text-sm font-bold hover:border-primary hover:text-primary"
              >
                <Plus className="size-4" aria-hidden /> {q}
              </button>
            ))}
        </div>
      )}

      {items.length === 0 ? (
        <p className="rounded-2xl border-2 border-dashed p-4 text-sm text-muted-foreground">Nothing here yet. Add what you plan to do today.</p>
      ) : (
        <ul className="grid gap-2">
          {[...open, ...done].map((n) => {
            const isDone = Boolean(n.done_at);
            const temp = n.id.startsWith("tmp-");
            return (
              <li key={n.id} className={cn("flex items-center gap-2 rounded-xl border-2 p-2", isDone ? "border-emerald-500/30 bg-emerald-500/5" : "border-border bg-card")}>
                <button
                  type="button"
                  disabled={temp || pending}
                  aria-label={isDone ? `Mark not done: ${n.body}` : `Done: ${n.body}`}
                  onClick={() =>
                    start(async () => {
                      apply({ type: "done", id: n.id, done: !isDone });
                      const res = await setNoteDoneAction(n.id, !isDone);
                      if (!res.ok) toast.error(res.error);
                      router.refresh();
                    })
                  }
                  className={cn(
                    "flex size-10 shrink-0 items-center justify-center rounded-lg border-2",
                    isDone ? "border-emerald-500 bg-emerald-500 text-white" : "border-muted-foreground/50 hover:border-primary",
                  )}
                >
                  {isDone && <Check className="size-5" strokeWidth={3} />}
                </button>
                <span className={cn("min-w-0 flex-1 text-base font-semibold break-words", isDone && "text-muted-foreground line-through")}>{n.body}</span>
                <button
                  type="button"
                  disabled={temp || pending}
                  aria-label={`Delete: ${n.body}`}
                  onClick={() =>
                    start(async () => {
                      apply({ type: "delete", id: n.id });
                      const res = await deleteNoteAction(n.id);
                      if (!res.ok) toast.error(res.error);
                      router.refresh();
                    })
                  }
                  className="flex size-10 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-red-500/10 hover:text-red-300"
                >
                  <Trash2 className="size-5" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
