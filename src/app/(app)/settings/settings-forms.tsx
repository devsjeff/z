"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/forms/native-select";
import { useServerAction } from "@/components/forms/action-dialog";
import { PRIORITIES, PRIORITY_LABELS, type Priority } from "@/lib/validation/intake";
import { changeOwnPasswordAction, markAllNotificationsReadAction, sendMyPasswordLinkAction, updateBusinessSettingsAction, updateProfileAction } from "./actions";

export function ProfileForm({
  fullName,
  phone,
  city = "",
  district = "",
  needsArea = false,
  phoneRequired = true,
}: {
  fullName: string;
  phone: string;
  city?: string;
  district?: string;
  /** Developers and sales agents must give a city and district. */
  needsArea?: boolean;
  phoneRequired?: boolean;
}) {
  const [name, setName] = useState(fullName);
  const [tel, setTel] = useState(phone);
  const [town, setTown] = useState(city);
  const [dist, setDist] = useState(district);
  const { pending, run } = useServerAction();
  return (
    <form
      className="grid gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => updateProfileAction(name, tel, town, dist));
      }}
    >
      <div className="grid gap-1.5">
        <Label htmlFor="profile-name">Full name</Label>
        <Input id="profile-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="profile-phone">Phone / WhatsApp{phoneRequired ? "" : " (optional)"}</Label>
        <Input id="profile-phone" type="tel" inputMode="tel" value={tel} onChange={(e) => setTel(e.target.value)} placeholder="98765 43210" required={phoneRequired} />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <Label htmlFor="profile-city">City / town{needsArea ? "" : " (optional)"}</Label>
          <Input id="profile-city" value={town} onChange={(e) => setTown(e.target.value)} maxLength={80} required={needsArea} autoComplete="address-level2" />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="profile-district">District{needsArea ? "" : " (optional)"}</Label>
          <Input id="profile-district" value={dist} onChange={(e) => setDist(e.target.value)} maxLength={80} required={needsArea} />
        </div>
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

export function BusinessSettingsForm({
  agencyName,
  defaultDeadlineDays,
  defaultPriority,
  commissionPercent,
  discountPercent,
  developerCapacity,
}: {
  agencyName: string;
  defaultDeadlineDays: number;
  defaultPriority: Priority;
  commissionPercent: number;
  discountPercent: number;
  developerCapacity: number;
}) {
  const [capacity, setCapacity] = useState(String(developerCapacity));
  const [name, setName] = useState(agencyName);
  const [commission, setCommission] = useState(String(commissionPercent));
  const [discount, setDiscount] = useState(String(discountPercent));
  const [days, setDays] = useState(String(defaultDeadlineDays));
  const [priority, setPriority] = useState<Priority>(defaultPriority);
  const { pending, run } = useServerAction();
  return (
    <form
      className="grid gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        run(() =>
          updateBusinessSettingsAction({
            agencyName: name,
            defaultDeadlineDays: Number(days),
            defaultPriority: priority,
            commissionPercent: Number(commission),
            discountPercent: Number(discount),
            developerCapacity: Number(capacity),
          }),
        );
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
      <div className="grid gap-1.5 sm:max-w-xs">
        <Label htmlFor="capacity">Developer capacity (unfinished projects each)</Label>
        <Input id="capacity" type="number" min={1} max={20} step={1} value={capacity} onChange={(e) => setCapacity(e.target.value)} />
        <p className="text-xs text-muted-foreground">A developer counts as busy on a project until it is completed or cancelled.</p>
      </div>
      <fieldset className="grid gap-3 rounded-xl border border-dashed p-3">
        <legend className="px-1 text-xs font-semibold text-muted-foreground">Internal only — never shown on the public website</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="grid gap-1.5">
            <Label htmlFor="commission">Legacy Sales commission default (%)</Label>
            <Input id="commission" type="number" min={0} max={50} step={0.5} value={commission} onChange={(e) => setCommission(e.target.value)} />
            <p className="text-xs text-muted-foreground">For older projects that still use the legacy commission rule. New projects use the fixed 30% Sales / 30% founder / 15% manager / 25% assigned developer split.</p>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="discount">Direct-customer discount (%)</Label>
            <Input id="discount" type="number" min={0} max={50} step={0.5} value={discount} onChange={(e) => setDiscount(e.target.value)} />
            <p className="text-xs text-muted-foreground">For customers who come to us directly (website or walk-in).</p>
          </div>
        </div>
        <p className="text-xs text-muted-foreground">The direct-customer discount applies to new direct requests. Existing commission terms stay frozen on each project.</p>
      </fieldset>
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

export function ChangePasswordForm() {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const { pending, run } = useServerAction();
  return (
    <form
      className="grid gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => changeOwnPasswordAction(password, confirm), () => {
          setPassword("");
          setConfirm("");
        });
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <Label htmlFor="own-new">New password</Label>
          <Input id="own-new" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} minLength={10} />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="own-confirm">Confirm new password</Label>
          <Input id="own-confirm" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
        </div>
      </div>
      <p className="text-xs text-muted-foreground">At least 10 characters with a letter and a number. Client accounts may use numbers only.</p>
      <Button type="submit" className="w-fit" disabled={pending || !password}>
        {pending && <Loader2 className="animate-spin" />}
        Change password
      </Button>
    </form>
  );
}
