"use client";

import { Trash2 } from "lucide-react";
import { ActionDialog } from "@/components/forms/action-dialog";
import { Button } from "@/components/ui/button";
import { deleteCareerApplication } from "./actions";

export function DeleteApplicationButton({ id }: { id: string }) {
  return (
    <ActionDialog
      trigger={<Button type="button" size="sm" variant="ghost" className="text-destructive"><Trash2 className="size-4" />Delete</Button>}
      title="Delete this application permanently?"
      description="This removes the application and its private review notes. This cannot be undone."
      confirmLabel="Delete application"
      pendingLabel="Deleting…"
      destructive
      refreshAfter={false}
      onConfirm={async () => {
        const result = await deleteCareerApplication(id);
        return result.ok ? { ok: true, message: result.message } : { ok: false, error: result.error };
      }}
    />
  );
}
