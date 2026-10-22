"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { ActionDialog, useServerAction } from "@/components/forms/action-dialog";
import { NativeSelect } from "@/components/forms/native-select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatMoney } from "@/lib/domain/money";
import type { DeveloperCompensation } from "@/lib/domain/earnings";
import { todayIso } from "@/lib/format";
import {
  checkProviderPayoutAction,
  closePayoutAction,
  createPayoutAction,
  recordManualPayoutAction,
  reviewPayoutAction,
  sendProviderPayoutAction,
  setPayoutAccountAction,
  updatePayoutRulesAction,
} from "./actions";

export function PreparePayoutButton({ beneficiaryId, name, amount }: { beneficiaryId: string; name: string; amount: number }) {
  const router = useRouter();
  return (
    <ActionDialog
      trigger={<Button size="sm">Prepare payout</Button>}
      title={`Prepare a payout for ${name}`}
      description={`Everything ready for ${name} (${formatMoney(amount)}) is reserved in one payout. The founder approves it before any money moves.`}
      confirmLabel="Send for approval"
      noteLabel="Note"
      refreshAfter={false}
      onConfirm={async (note) => {
        const result = await createPayoutAction(beneficiaryId, note);
        if (result.ok) router.push(`/payouts/${result.data.id}`);
        return result;
      }}
    />
  );
}

export function ReviewPayoutButtons({ payoutId }: { payoutId: string }) {
  return (
    <div className="flex flex-wrap gap-2">
      <ActionDialog
        trigger={<Button size="sm">Approve</Button>}
        title="Approve this payout"
        description="Check the entries below. After approval you send the money and record the transfer reference."
        confirmLabel="Approve"
        onConfirm={() => reviewPayoutAction(payoutId, true)}
      />
      <ActionDialog
        trigger={
          <Button size="sm" variant="outline">
            Reject
          </Button>
        }
        title="Reject this payout"
        description="The earnings go back to the person's balance and can be paid later."
        confirmLabel="Reject"
        destructive
        noteLabel="Reason"
        noteRequired
        onConfirm={(note) => reviewPayoutAction(payoutId, false, note)}
      />
    </div>
  );
}

export function RecordManualPayoutButton({ payoutId, amount }: { payoutId: string; amount: number }) {
  return (
    <ActionDialog
      trigger={<Button size="sm">Record bank/UPI transfer</Button>}
      title="Record the transfer"
      description={`Only record this after ${formatMoney(amount)} has actually left the company account. The transaction reference can be used only once.`}
      confirmLabel="Mark as paid"
      noteLabel="Note"
      onConfirm={(note, form) =>
        recordManualPayoutAction({
          payoutId,
          reference: String(form.get("reference") ?? ""),
          paidOn: String(form.get("paidOn") ?? ""),
          note,
        })
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <Label htmlFor="payout-ref">Transaction reference (UTR)</Label>
          <Input id="payout-ref" name="reference" required minLength={4} maxLength={100} autoComplete="off" />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="payout-date">Sent on</Label>
          <Input id="payout-date" name="paidOn" type="date" required defaultValue={todayIso()} max={todayIso()} />
        </div>
      </div>
    </ActionDialog>
  );
}

const CLOSE_COPY = {
  cancelled: { label: "Cancel payout", title: "Cancel this payout", body: "No money has been sent. The earnings go back to the balance.", destructive: true },
  disputed: { label: "Mark disputed", title: "Mark as disputed", body: "Use when the person says the money did not arrive. The earnings stay reserved until you decide.", destructive: false },
  paid: { label: "Confirm received", title: "Dispute resolved — money received", body: "The payout goes back to paid.", destructive: false },
  reversed: { label: "Mark reversed", title: "The transfer was returned", body: "The money came back to the company. The earnings become payable again.", destructive: true },
} as const;

export function ClosePayoutButton({ payoutId, status }: { payoutId: string; status: keyof typeof CLOSE_COPY }) {
  const copy = CLOSE_COPY[status];
  return (
    <ActionDialog
      trigger={
        <Button size="sm" variant="outline">
          {copy.label}
        </Button>
      }
      title={copy.title}
      description={copy.body}
      confirmLabel={copy.label}
      destructive={copy.destructive}
      noteLabel="Reason"
      noteRequired
      onConfirm={(note) => closePayoutAction(payoutId, status, note)}
    />
  );
}

export function ProviderPayoutButtons({ payoutId, canSend, canCheck }: { payoutId: string; canSend: boolean; canCheck: boolean }) {
  const { pending, run } = useServerAction();
  return (
    <div className="flex flex-wrap gap-2">
      {canSend && (
        <ActionDialog
          trigger={
            <Button size="sm" variant="outline">
              Send via RazorpayX
            </Button>
          }
          title="Send this payout through RazorpayX"
          description="RazorpayX sends the money to the stored fund account. The payout is marked paid only when RazorpayX reports it as processed."
          confirmLabel="Send"
          onConfirm={() => sendProviderPayoutAction(payoutId)}
        />
      )}
      {canCheck && (
        <Button size="sm" variant="outline" disabled={pending} onClick={() => run(() => checkProviderPayoutAction(payoutId))}>
          {pending && <Loader2 className="animate-spin" />}
          Check status / retry
        </Button>
      )}
    </div>
  );
}

export function PayoutAccountForm({ profileId, current }: { profileId: string; current: { id: string; label: string } | null }) {
  const [fundId, setFundId] = useState(current?.id ?? "");
  const [label, setLabel] = useState(current?.label ?? "");
  const { pending, run } = useServerAction();
  return (
    <form
      className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => setPayoutAccountAction(profileId, fundId, label));
      }}
    >
      <div className="grid gap-1.5">
        <Label htmlFor="fund-id">RazorpayX fund account id</Label>
        <Input id="fund-id" value={fundId} onChange={(e) => setFundId(e.target.value)} placeholder="fa_…" maxLength={60} autoComplete="off" />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="fund-label">Label (no full account numbers)</Label>
        <Input id="fund-label" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="UPI ending 21" maxLength={60} />
      </div>
      <Button type="submit" variant="outline" disabled={pending}>
        {pending && <Loader2 className="animate-spin" />}
        Save
      </Button>
    </form>
  );
}

export function PayoutRulesForm({ holdDays, developer }: { holdDays: number; developer: DeveloperCompensation }) {
  const [hold, setHold] = useState(String(holdDays));
  const [mode, setMode] = useState<DeveloperCompensation["mode"]>(developer.mode);
  const [amount, setAmount] = useState(developer.mode === "fixed" ? String(developer.amount / 100) : "");
  const [percent, setPercent] = useState(developer.mode === "percent" ? String(developer.percent) : "");
  const { pending, run } = useServerAction();
  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        run(() =>
          updatePayoutRulesAction({
            holdDays: Number(hold),
            devMode: mode,
            devAmountRupees: Number(amount) || 0,
            devPercent: Number(percent) || 0,
          }),
        );
      }}
    >
      <div className="grid gap-1.5 sm:max-w-xs">
        <Label htmlFor="hold-days">Refund hold (days)</Label>
        <Input id="hold-days" type="number" min={0} max={90} step={1} value={hold} onChange={(e) => setHold(e.target.value)} />
        <p className="text-muted-foreground text-xs">New earnings wait this long before they can be paid out.</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <Label htmlFor="dev-mode">Developer delivery pay</Label>
          <NativeSelect id="dev-mode" value={mode} onChange={(e) => setMode(e.target.value as DeveloperCompensation["mode"])}>
            <option value="off">Off (not configured)</option>
            <option value="fixed">Fixed amount per completed project</option>
            <option value="percent">Percentage of money collected</option>
          </NativeSelect>
        </div>
        {mode === "fixed" && (
          <div className="grid gap-1.5">
            <Label htmlFor="dev-amount">Amount per project (INR)</Label>
            <Input id="dev-amount" type="number" min={1} max={100000} step={1} value={amount} onChange={(e) => setAmount(e.target.value)} required />
          </div>
        )}
        {mode === "percent" && (
          <div className="grid gap-1.5">
            <Label htmlFor="dev-percent">Percentage</Label>
            <Input id="dev-percent" type="number" min={0.5} max={60} step={0.5} value={percent} onChange={(e) => setPercent(e.target.value)} required />
          </div>
        )}
      </div>
      <p className="text-muted-foreground text-xs">
        The rule is saved on each project when its developer is assigned and paid when the project is completed (shared equally with a
        second developer). Changing it later does not change projects already assigned.
      </p>
      <Button type="submit" className="w-fit" disabled={pending}>
        {pending && <Loader2 className="animate-spin" />}
        Save payout rules
      </Button>
    </form>
  );
}
