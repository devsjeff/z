"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { updateCareerApplication } from "./actions";

const statuses = ["new", "reviewing", "shortlisted", "contacted", "declined"] as const;

export function CareerApplicationReviewForm({
  id,
  status,
  important,
  note,
}: {
  id: string;
  status: string;
  important: boolean;
  note: string;
}) {
  const [state, action, pending] = useActionState(updateCareerApplication.bind(null, id), {});
  return (
    <form action={action} className="grid gap-3">
      <label className="grid gap-1 text-sm">
        Status
        <select className="h-10 rounded-lg border bg-background px-3" name="status" defaultValue={status} disabled={pending}>
          {statuses.map((value) => <option key={value} value={value}>{value.charAt(0).toUpperCase() + value.slice(1)}</option>)}
        </select>
      </label>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="important" value="on" defaultChecked={important} disabled={pending} className="size-4 accent-amber-500" />
        Mark as important
      </label>
      <label className="grid gap-1 text-sm">
        Private team note
        <textarea name="note" defaultValue={note} maxLength={2000} rows={2} disabled={pending} className="rounded-lg border bg-background px-3 py-2" placeholder="Interview notes or follow-up reminder" />
      </label>
      {state.error && <p role="alert" className="text-sm text-destructive">{state.error}</p>}
      {state.message && <p role="status" className="text-sm text-emerald-700">{state.message}</p>}
      <Button type="submit" size="sm" disabled={pending}>{pending ? "Saving…" : "Save review details"}</Button>
    </form>
  );
}
