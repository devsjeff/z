"use client";

import { X } from "lucide-react";
import { ActionDialog } from "@/components/forms/action-dialog";
import { Button } from "@/components/ui/button";
import { cancelTaskAction, withdrawAnnouncementAction } from "@/app/(app)/workspace/actions";

export function CancelTaskButton({ taskId }: { taskId: string }) {
  return (
    <ActionDialog
      trigger={
        <Button size="sm" variant="outline" aria-label="Cancel task">
          <X /> Cancel
        </Button>
      }
      title="Cancel this task?"
      description="It disappears from everyone's list. People who already finished keep that in the history."
      confirmLabel="Cancel task"
      destructive
      onConfirm={() => cancelTaskAction(taskId)}
    />
  );
}

export function WithdrawAnnouncementButton({ id }: { id: string }) {
  return (
    <ActionDialog
      trigger={
        <Button size="sm" variant="outline">
          <X /> Take down
        </Button>
      }
      title="Take down this announcement?"
      description="It stops showing on dashboards straight away."
      confirmLabel="Take down"
      destructive
      onConfirm={() => withdrawAnnouncementAction(id)}
    />
  );
}
