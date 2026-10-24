"use client";

import { Ban } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ActionDialog } from "@/components/forms/action-dialog";
import type { Role } from "@/lib/domain/roles";
import { updateStaffAction } from "@/app/(app)/team/actions";

export function QuietStaffAccessButton({
  userId,
  name,
  role,
  phone,
  city,
  district,
}: {
  userId: string;
  name: string;
  role: Role;
  phone: string;
  city: string;
  district: string;
}) {
  return (
    <ActionDialog
      trigger={
        <Button variant="outline" size="sm" className="text-destructive">
          <Ban /> Deactivate
        </Button>
      }
      title={`Deactivate ${name}'s account?`}
      description={`Sign-in is blocked for ${name} (${role}). Their project and payment history stays in the system. Reassign active work before deactivation.`}
      confirmLabel="Deactivate account"
      destructive
      onConfirm={() => updateStaffAction(userId, { role, isActive: false, fullName: name, phone, city, district })}
    />
  );
}
