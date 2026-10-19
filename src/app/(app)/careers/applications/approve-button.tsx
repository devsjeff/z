"use client";

import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ActionDialog } from "@/components/forms/action-dialog";
import { approveCareerApplication } from "./actions";

export function ApproveApplicationButton({ id, name, role }: { id: string; name: string; role: string }) {
  return <ActionDialog
    trigger={<Button size="sm"><Check className="size-4"/>Approve &amp; invite</Button>}
    title="Approve this applicant?"
    description={`${name} will be added as a ${role} and receive a secure email invitation to set a password.`}
    confirmLabel="Approve & send invitation"
    refreshAfter={false}
    onConfirm={async () => {
      const result = await approveCareerApplication(id);
      return result.ok ? { ok: true, message: result.message } : { ok: false, error: result.error };
    }}
  />;
}
