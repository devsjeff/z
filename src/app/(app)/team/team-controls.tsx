"use client";

import { useState } from "react";
import { Mail, Pencil, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/forms/native-select";
import { ActionDialog } from "@/components/forms/action-dialog";
import { ROLE_LABELS, ROLES, type Role } from "@/lib/domain/roles";
import { inviteStaffAction, sendAccessLinkAction, updateStaffAction } from "./actions";

function RoleSelect({ id, value, onChange }: { id: string; value: Role; onChange: (r: Role) => void }) {
  return (
    <NativeSelect id={id} value={value} onChange={(e) => onChange(e.target.value as Role)}>
      {ROLES.map((r) => (
        <option key={r} value={r}>
          {ROLE_LABELS[r]}
        </option>
      ))}
    </NativeSelect>
  );
}

export function InviteStaffDialog() {
  const [email, setEmail] = useState("");
  const [fullName, setFullName] = useState("");
  const [role, setRole] = useState<Role>("sales");
  const [phone, setPhone] = useState("");
  return (
    <ActionDialog
      trigger={
        <Button>
          <UserPlus />
          Invite staff
        </Button>
      }
      title="Invite a staff member"
      description="They receive an email with a secure link to set their own password. You will never see their password."
      confirmLabel="Send invitation"
      onConfirm={async () => {
        const result = await inviteStaffAction({ email, fullName, role, phone });
        if (result.ok) {
          setEmail("");
          setFullName("");
          setPhone("");
        }
        return result;
      }}
    >
      <div className="grid gap-3">
        <div className="grid gap-1.5">
          <Label htmlFor="inv-name">Full name</Label>
          <Input id="inv-name" value={fullName} onChange={(e) => setFullName(e.target.value)} maxLength={120} />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="inv-email">Work email</Label>
          <Input id="inv-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="grid gap-1.5">
            <Label htmlFor="inv-role">Role</Label>
            <RoleSelect id="inv-role" value={role} onChange={setRole} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="inv-phone">Phone (optional)</Label>
            <Input id="inv-phone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
          </div>
        </div>
        {role === "founder" && <p className="text-sm text-amber-700 dark:text-amber-300">Founders have full access, including payments, refunds and staff management.</p>}
      </div>
    </ActionDialog>
  );
}

export function EditStaffDialog({
  userId,
  isSelf,
  initial,
}: {
  userId: string;
  isSelf: boolean;
  initial: { role: Role; isActive: boolean; fullName: string; phone: string };
}) {
  const [role, setRole] = useState<Role>(initial.role);
  const [isActive, setIsActive] = useState(initial.isActive);
  const [fullName, setFullName] = useState(initial.fullName);
  const [phone, setPhone] = useState(initial.phone);
  return (
    <ActionDialog
      trigger={
        <Button variant="ghost" size="sm">
          <Pencil />
          Edit
        </Button>
      }
      title={`Edit ${initial.fullName}`}
      description="Deactivating blocks sign-in and all data access immediately. History is kept."
      confirmLabel="Save"
      destructive={initial.isActive && !isActive}
      onConfirm={() => updateStaffAction(userId, { role, isActive, fullName, phone })}
    >
      <div className="grid gap-3">
        <div className="grid gap-1.5">
          <Label htmlFor={`name-${userId}`}>Full name</Label>
          <Input id={`name-${userId}`} value={fullName} onChange={(e) => setFullName(e.target.value)} maxLength={120} />
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="grid gap-1.5">
            <Label htmlFor={`role-${userId}`}>Role</Label>
            {isSelf ? <p className="text-sm text-muted-foreground">You cannot change your own role.</p> : <RoleSelect id={`role-${userId}`} value={role} onChange={setRole} />}
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor={`phone-${userId}`}>Phone</Label>
            <Input id={`phone-${userId}`} type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
          </div>
        </div>
        {!isSelf && (
          <div className="grid gap-1.5">
            <Label htmlFor={`active-${userId}`}>Access</Label>
            <NativeSelect id={`active-${userId}`} value={isActive ? "active" : "inactive"} onChange={(e) => setIsActive(e.target.value === "active")}>
              <option value="active">Active</option>
              <option value="inactive">Deactivated</option>
            </NativeSelect>
          </div>
        )}
      </div>
    </ActionDialog>
  );
}

export function SendAccessLinkButton({ userId, email }: { userId: string; email: string }) {
  return (
    <ActionDialog
      trigger={
        <Button variant="ghost" size="sm">
          <Mail />
          Send access link
        </Button>
      }
      title="Send a password link?"
      description={`A secure link to set a new password will be emailed to ${email}. Their current password keeps working until they change it.`}
      confirmLabel="Send email"
      onConfirm={() => sendAccessLinkAction(userId)}
    />
  );
}
