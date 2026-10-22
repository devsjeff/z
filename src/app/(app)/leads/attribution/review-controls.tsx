"use client";

import { ActionDialog } from "@/components/forms/action-dialog";
import { Button } from "@/components/ui/button";
import { resolveAttributionReviewAction } from "../actions";

export function ResolveReviewButtons({ reviewId }: { reviewId: string }) {
  return (
    <div className="flex flex-wrap gap-2">
      <ActionDialog
        trigger={<Button size="sm">Resolve</Button>}
        title="Resolve this attribution review"
        description="Record what you decided (for example which agent the customer confirmed). If the commission recipient must change, change it on the project with a reason first."
        confirmLabel="Mark resolved"
        noteLabel="Decision (required)"
        onConfirm={(note) => resolveAttributionReviewAction(reviewId, "resolved", note)}
      >
        <span />
      </ActionDialog>
      <ActionDialog
        trigger={
          <Button size="sm" variant="outline">
            Dismiss
          </Button>
        }
        title="Dismiss this review"
        description="Use when nothing needs to change (for example the customer intentionally came back through another agent)."
        confirmLabel="Dismiss"
        noteLabel="Reason (required)"
        onConfirm={(note) => resolveAttributionReviewAction(reviewId, "dismissed", note)}
      >
        <span />
      </ActionDialog>
    </div>
  );
}
