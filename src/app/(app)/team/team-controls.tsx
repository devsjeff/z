"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Ban, Eye, EyeOff, FolderKey, KeyRound, Mail, MailCheck, Pencil, RefreshCw, ScanEye, Send, Trash2, UserPlus, Link2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/forms/native-select";
import { ActionDialog } from "@/components/forms/action-dialog";
import { ROLE_DESCRIPTIONS, ROLE_LABELS, type Role } from "@/lib/domain/roles";
import {
  changeEmailAction,
  createAccountAction,
  deleteStaffAccountAction,
  grantClientAccessAction,
  resendInvitationAction,
  revokeClientAccessAction,
  revokeInvitationAction,
  createLoginLinkAction,
  sendAccessLinkAction,
  setPasswordAction,
  startViewAsAction,
  updateStaffAction,
} from "./actions";

/** Strong random password: letters, digits and a few symbols; always has a letter and a digit. */
function generatePassword(length = 14) {
  const letters = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz";
  const digits = "23456789";
  const symbols = "@#%+=";
  const all = letters + digits + symbols;
  const bytes = new Uint32Array(length);
  crypto.getRandomValues(bytes);
  const chars = Array.from(bytes, (b) => all[b % all.length]);
  chars[0] = letters[bytes[0] % letters.length];
  chars[1] = digits[bytes[1] % digits.length];
  return chars.join("");
}

function PasswordField({ id, value, onChange }: { id: string; value: string; onChange: (v: string) => void }) {
  const [show, setShow] = useState(true);
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>Password</Label>
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Input id={id} type={show ? "text" : "password"} value={value} onChange={(e) => onChange(e.target.value)} autoComplete="new-password" minLength={10} className="pr-10 font-mono" />
          <button type="button" onClick={() => setShow((s) => !s)} className="absolute top-1/2 right-2 -translate-y-1/2 text-muted-foreground" aria-label={show ? "Hide password" : "Show password"}>
            {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </button>
        </div>
        <Button type="button" variant="outline" onClick={() => onChange(generatePassword())}>
          <RefreshCw /> Generate
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">At least 10 characters with a letter and a number. Copy it now and share it privately — it is never shown again.</p>
    </div>
  );
}

const needsPlace = (role: Role) => role === "developer" || role === "sales";

/** City + district inputs. Required for developers and sales agents (filtering by area). */
function PlaceFields({ id, role, city, district, setCity, setDistrict }: { id: string; role: Role; city: string; district: string; setCity: (v: string) => void; setDistrict: (v: string) => void }) {
  const req = needsPlace(role);
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div className="grid gap-1.5">
        <Label htmlFor={`${id}-city`}>City / town{req ? "" : " (optional)"}</Label>
        <Input id={`${id}-city`} value={city} onChange={(e) => setCity(e.target.value)} maxLength={80} autoComplete="address-level2" required={req} />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor={`${id}-district`}>District{req ? "" : " (optional)"}</Label>
        <Input id={`${id}-district`} value={district} onChange={(e) => setDistrict(e.target.value)} maxLength={80} required={req} />
      </div>
    </div>
  );
}

export function AddAccountDialog({ allowedRoles }: { allowedRoles: Role[] }) {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Role>(allowedRoles.includes("sales") ? "sales" : allowedRoles[0]);
  const [phone, setPhone] = useState("");
  const [city, setCity] = useState("");
  const [district, setDistrict] = useState("");
  const [mode, setMode] = useState<"password" | "invite">("invite");
  const [password, setPassword] = useState(() => generatePassword());
  return (
    <ActionDialog
      trigger={
        <Button>
          <UserPlus /> Add account
        </Button>
      }
      title="Add an account"
      description="Create a login for a team member or a client. By default they get an email invitation and choose their own password."
      confirmLabel={mode === "password" ? "Create account" : "Send invitation"}
      onConfirm={async () => {
        const result = await createAccountAction({ fullName, email, role, phone, city, district, mode, password });
        if (result.ok) {
          if (mode === "password") {
            void navigator.clipboard?.writeText(`Email: ${email}\nPassword: ${password}`).catch(() => undefined);
            toast.info("Login details copied to your clipboard.");
          }
          setFullName("");
          setEmail("");
          setPhone("");
          setCity("");
          setDistrict("");
          setPassword(generatePassword());
        }
        return result;
      }}
    >
      <div className="grid gap-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="grid gap-1.5">
            <Label htmlFor="acc-name">Full name</Label>
            <Input id="acc-name" value={fullName} onChange={(e) => setFullName(e.target.value)} maxLength={120} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="acc-phone">Phone / WhatsApp{role === "founder" ? " (optional)" : ""}</Label>
            <Input id="acc-phone" type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="98765 43210" required={role !== "founder"} />
          </div>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="acc-email">Login email</Label>
          <Input id="acc-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="off" />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="acc-role">Role</Label>
          <NativeSelect id="acc-role" value={role} onChange={(e) => setRole(e.target.value as Role)}>
            {allowedRoles.map((r) => (
              <option key={r} value={r}>
                {ROLE_LABELS[r]}
              </option>
            ))}
          </NativeSelect>
          <p className="text-xs text-muted-foreground">{ROLE_DESCRIPTIONS[role]}</p>
        </div>
        <PlaceFields id="acc" role={role} city={city} district={district} setCity={setCity} setDistrict={setDistrict} />
        <fieldset className="grid gap-2">
          <legend className="mb-1 text-sm font-medium">How should they get their password?</legend>
          <label className="flex items-center gap-2 text-sm">
            <input type="radio" name="acc-mode" checked={mode === "invite"} onChange={() => setMode("invite")} className="accent-[var(--primary)]" />
            Email them an invitation — they choose their own password (recommended)
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="radio" name="acc-mode" checked={mode === "password"} onChange={() => setMode("password")} className="accent-[var(--primary)]" />
            I set the password now and share it privately
          </label>
        </fieldset>
        {mode === "password" && <PasswordField id="acc-password" value={password} onChange={setPassword} />}
      </div>
    </ActionDialog>
  );
}

export function EditAccountDialog({
  userId,
  isSelf,
  canChangeAccess,
  allowedRoles,
  initial,
}: {
  userId: string;
  isSelf: boolean;
  canChangeAccess: boolean;
  allowedRoles: Role[];
  initial: { role: Role; isActive: boolean; fullName: string; phone: string; city: string; district: string };
}) {
  const [role, setRole] = useState<Role>(initial.role);
  const [isActive, setIsActive] = useState(initial.isActive);
  const [fullName, setFullName] = useState(initial.fullName);
  const [phone, setPhone] = useState(initial.phone);
  const [city, setCity] = useState(initial.city);
  const [district, setDistrict] = useState(initial.district);
  const roleOptions = initial.role === "client" ? (["client"] as Role[]) : allowedRoles.filter((r) => r !== "client");
  return (
    <ActionDialog
      trigger={
        <Button variant="ghost" size="sm">
          <Pencil /> Edit
        </Button>
      }
      title={`Edit ${initial.fullName}`}
      description="Revoking access blocks sign-in and portal access. Restoring access re-enables the existing account. The account and its project history are never deleted here."
      confirmLabel="Save"
      destructive={initial.isActive && !isActive}
      onConfirm={() => updateStaffAction(userId, { role, isActive, fullName, phone, city, district })}
    >
      <div className="grid gap-3">
        <div className="grid gap-1.5">
          <Label htmlFor={`name-${userId}`}>Full name</Label>
          <Input id={`name-${userId}`} value={fullName} onChange={(e) => setFullName(e.target.value)} maxLength={120} />
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="grid gap-1.5">
            <Label htmlFor={`role-${userId}`}>Role</Label>
            {isSelf ? (
              <p className="text-sm text-muted-foreground">You cannot change your own role.</p>
            ) : (
              <NativeSelect id={`role-${userId}`} value={role} onChange={(e) => setRole(e.target.value as Role)}>
                {roleOptions.map((r) => (
                  <option key={r} value={r}>
                    {ROLE_LABELS[r]}
                  </option>
                ))}
              </NativeSelect>
            )}
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor={`phone-${userId}`}>Phone / WhatsApp</Label>
            <Input id={`phone-${userId}`} type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} required={role !== "founder"} />
          </div>
        </div>
        <PlaceFields id={`edit-${userId}`} role={role} city={city} district={district} setCity={setCity} setDistrict={setDistrict} />
        {!isSelf && canChangeAccess ? (
          <div className="grid gap-1.5">
            <Label htmlFor={`active-${userId}`}>Account access</Label>
            <NativeSelect id={`active-${userId}`} value={isActive ? "active" : "inactive"} onChange={(e) => setIsActive(e.target.value === "active")}>
              <option value="active">{initial.isActive ? "Active — sign-in allowed" : "Restore access — allow sign-in"}</option>
              <option value="inactive">{initial.isActive ? "Revoke access — block sign-in" : "Keep access revoked — sign-in blocked"}</option>
            </NativeSelect>
          </div>
        ) : !isSelf ? (
          <div className="grid gap-1.5">
            <Label>Access</Label>
            <p className="text-sm text-muted-foreground">{isActive ? "Active" : "Deactivated"} · Only the founder can change this account’s access.</p>
          </div>
        ) : null}
      </div>
    </ActionDialog>
  );
}

export function SetPasswordDialog({ userId, name }: { userId: string; name: string }) {
  const [password, setPassword] = useState(() => generatePassword());
  return (
    <ActionDialog
      trigger={
        <Button variant="ghost" size="sm">
          <KeyRound /> Password
        </Button>
      }
      title={`Set a new password for ${name}`}
      description="Their old password stops working immediately. The person is notified that it was changed."
      confirmLabel="Set password"
      onConfirm={async () => {
        const result = await setPasswordAction(userId, password);
        if (result.ok) {
          void navigator.clipboard?.writeText(password).catch(() => undefined);
          toast.info("New password copied to your clipboard.");
          setPassword(generatePassword());
        }
        return result;
      }}
    >
      <PasswordField id={`pw-${userId}`} value={password} onChange={setPassword} />
    </ActionDialog>
  );
}

export function ChangeEmailDialog({ userId, currentEmail }: { userId: string; currentEmail: string }) {
  const [email, setEmail] = useState(currentEmail);
  return (
    <ActionDialog
      trigger={
        <Button variant="ghost" size="sm">
          <Mail /> Email
        </Button>
      }
      title="Change sign-in email"
      description="They sign in with the new email from now on. Their password does not change."
      confirmLabel="Change email"
      onConfirm={() => changeEmailAction(userId, email)}
    >
      <div className="grid gap-1.5">
        <Label htmlFor={`em-${userId}`}>New email</Label>
        <Input id={`em-${userId}`} type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
      </div>
    </ActionDialog>
  );
}

export function SendAccessLinkButton({ userId, email }: { userId: string; email: string }) {
  return (
    <ActionDialog
      trigger={
        <Button variant="ghost" size="sm">
          <MailCheck /> Link
        </Button>
      }
      title="Email a password link?"
      description={`A secure link to choose a new password will be emailed to ${email}.`}
      confirmLabel="Send email"
      onConfirm={() => sendAccessLinkAction(userId)}
    />
  );
}

/** Copy a one-time "choose your password" link to send on WhatsApp (no email needed). */
export function CopyLoginLinkButton({ userId, name }: { userId: string; name: string }) {
  return (
    <ActionDialog
      trigger={
        <Button variant="ghost" size="sm">
          <Link2 /> Login link
        </Button>
      }
      title={`Login link for ${name}`}
      description="Use this when the email does not arrive. The link is copied for you: send it to the person privately on WhatsApp. It works once and lets them choose a new password."
      confirmLabel="Create and copy link"
      onConfirm={async () => {
        const result = await createLoginLinkAction(userId);
        if (result.ok) {
          try {
            await navigator.clipboard.writeText(result.data.link);
          } catch {
            toast.info(result.data.link, { duration: 60_000 });
          }
        }
        return result;
      }}
    />
  );
}

export function ResendInvitationButton({ userId, email, expired }: { userId: string; email: string; expired: boolean }) {
  return (
    <ActionDialog
      trigger={
        <Button variant="ghost" size="sm">
          <Send /> Resend
        </Button>
      }
      title="Resend the invitation?"
      description={`${expired ? "The last link has expired. " : ""}A new email with a secure link to set their own password will be sent to ${email}. Earlier links stop working.`}
      confirmLabel="Resend invitation"
      onConfirm={() => resendInvitationAction(userId)}
    />
  );
}

export function RevokeInvitationButton({ userId, name, email }: { userId: string; name: string; email: string }) {
  return (
    <ActionDialog
      trigger={
        <Button variant="ghost" size="sm" className="text-destructive">
          <Ban /> Revoke
        </Button>
      }
      title={`Revoke ${name}'s invitation?`}
      description={`The account for ${email} is deactivated and the emailed link stops working. You can reactivate it later from Edit and resend the invitation.`}
      confirmLabel="Revoke invitation"
      destructive
      onConfirm={() => revokeInvitationAction(userId)}
    />
  );
}

export function RevokeStaffAccessButton({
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
        <Button variant="ghost" size="sm" className="text-destructive">
          <Ban /> Revoke access
        </Button>
      }
      title={`Revoke ${name}'s access?`}
      description="They will lose access to the portal and be signed out. Project records and history are kept. Reassign any active projects before they can continue working."
      confirmLabel="Revoke access"
      destructive
      onConfirm={() => updateStaffAction(userId, { role, isActive: false, fullName: name, phone, city, district })}
    />
  );
}

export function RestoreStaffAccessButton({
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
        <Button variant="outline" size="sm">
          <RefreshCw /> Restore access
        </Button>
      }
      title={`Restore ${name}'s access?`}
      description="This reactivates the existing account and allows sign-in again. Account and project history are retained."
      confirmLabel="Restore access"
      onConfirm={() => updateStaffAction(userId, { role, isActive: true, fullName: name, phone, city, district })}
    />
  );
}

export function DeleteStaffAccountButton({ userId, name, role }: { userId: string; name: string; role: Role }) {
  return (
    <ActionDialog
      trigger={
        <Button variant="ghost" size="sm" className="text-destructive">
          <Trash2 /> Delete permanently
        </Button>
      }
      title={`Permanently delete ${name}'s account?`}
      description={`This removes the ${role} login and team profile permanently. It cannot be restored. Accounts linked to project, payment, support, or audit history cannot be deleted; keep those deactivated to preserve the records.`}
      confirmLabel="Delete account permanently"
      destructive
      onConfirm={() => deleteStaffAccountAction(userId)}
    />
  );
}

export function ClientProjectsDialog({
  userId,
  name,
  granted,
  available,
}: {
  userId: string;
  name: string;
  granted: { id: string; label: string }[];
  available: { id: string; label: string }[];
}) {
  const [projectId, setProjectId] = useState("");
  const [pending, start] = useTransition();
  const router = useRouter();
  const remove = (id: string) =>
    start(async () => {
      const r = await revokeClientAccessAction(userId, id);
      if (r.ok) {
        toast.success(r.message ?? "Removed");
        router.refresh();
      } else toast.error(r.error);
    });
  return (
    <ActionDialog
      trigger={
        <Button variant="ghost" size="sm">
          <FolderKey /> Projects ({granted.length})
        </Button>
      }
      title={`Projects ${name} can follow`}
      description="Clients only see customer-safe details: progress, links, design and their own support requests."
      confirmLabel="Give access"
      onConfirm={() =>
        projectId ? grantClientAccessAction(userId, projectId) : Promise.resolve({ ok: false as const, error: "Choose a project to add." })
      }
    >
      <div className="grid gap-3">
        {granted.length === 0 ? (
          <p className="text-sm text-muted-foreground">No projects yet.</p>
        ) : (
          <ul className="grid gap-2">
            {granted.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-sm">
                <span className="truncate">{p.label}</span>
                <Button type="button" variant="ghost" size="icon-sm" disabled={pending} onClick={() => remove(p.id)} aria-label={`Remove ${p.label}`}>
                  <Trash2 />
                </Button>
              </li>
            ))}
          </ul>
        )}
        <div className="grid gap-1.5">
          <Label htmlFor={`cp-${userId}`}>Add a project</Label>
          <NativeSelect id={`cp-${userId}`} value={projectId} onChange={(e) => setProjectId(e.target.value)}>
            <option value="">Choose a submitted project…</option>
            {available
              .filter((p) => !granted.some((g) => g.id === p.id))
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
          </NativeSelect>
        </div>
      </div>
    </ActionDialog>
  );
}

export function ViewAsButton({ userId, name }: { userId: string; name: string }) {
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <Button
      variant="ghost"
      size="sm"
      disabled={pending}
      onClick={() =>
        start(async () => {
          try {
            const r = await startViewAsAction(userId);
            if (r.ok) {
              router.push("/dashboard");
              return;
            }
            toast.error(r.error);
          } catch {
            toast.error("Could not switch views. Try Control panel.");
          }
        })
      }
      aria-label={`View the portal as ${name}`}
    >
      <ScanEye /> View as
    </Button>
  );
}
