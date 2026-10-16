"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/forms/native-select";
import { useServerAction } from "@/components/forms/action-dialog";
import { PRIORITIES, PRIORITY_LABELS, type Priority } from "@/lib/validation/intake";
import { markAllNotificationsReadAction, sendMyPasswordLinkAction, updateBusinessSettingsAction, updateProfileAction } from "./actions";

export function ProfileForm({ fullName, phone }: { fullName: string; phone: string }) {
  const [name, setName] = useState(fullName);
  const [tel, setTel] = useState(phone);
  const { pending, run } = useServerAction();
  return (
    <form
      className="grid gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => updateProfileAction(name, tel));
      }}
    >
      <div className="grid gap-1.5">
        <Label htmlFor="profile-name">Full name</Label>
        <Input id="profile-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="profile-phone">Phone</Label>
        <Input id="profile-phone" type="tel" value={tel} onChange={(e) => setTel(e.target.value)} placeholder="Optional" />
      </div>
      <Button type="submit" className="w-fit" disabled={pending}>
        {pending && <Loader2 className="animate-spin" />}
        Save profile
      </Button>
    </form>
  );
}

export function PasswordLinkButton() {
  const { pending, run } = useServerAction();
  return (
    <Button variant="outline" className="w-fit" disabled={pending} onClick={() => run(() => sendMyPasswordLinkAction())}>
      {pending && <Loader2 className="animate-spin" />}
      Email me a password-change link
    </Button>
  );
}

export function BusinessSettingsForm({ agencyName, defaultDeadlineDays, defaultPriority }: { agencyName: string; defaultDeadlineDays: number; defaultPriority: Priority }) {
  const [name, setName] = useState(agencyName);
  const [days, setDays] = useState(String(defaultDeadlineDays));
  const [priority, setPriority] = useState<Priority>(defaultPriority);
  const { pending, run } = useServerAction();
  return (
    <form
      className="grid gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => updateBusinessSettingsAction({ agencyName: name, defaultDeadlineDays: Number(days), defaultPriority: priority }));
      }}
    >
      <div className="grid gap-1.5">
        <Label htmlFor="agency-name">Agency name</Label>
        <Input id="agency-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <Label htmlFor="deadline-days">Default deadline (days from today)</Label>
          <Input id="deadline-days" type="number" min={1} max={365} value={days} onChange={(e) => setDays(e.target.value)} />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="default-priority">Default priority</Label>
          <NativeSelect id="default-priority" value={priority} onChange={(e) => setPriority(e.target.value as Priority)}>
            {PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {PRIORITY_LABELS[p]}
              </option>
            ))}
          </NativeSelect>
        </div>
      </div>
      <Button type="submit" className="w-fit" disabled={pending}>
        {pending && <Loader2 className="animate-spin" />}
        Save business settings
      </Button>
    </form>
  );
}

export function MarkAllReadButton() {
  const { pending, run } = useServerAction();
  return (
    <Button variant="outline" disabled={pending} onClick={() => run(() => markAllNotificationsReadAction())}>
      {pending && <Loader2 className="animate-spin" />}
      Mark all as read
    </Button>
  );
}
