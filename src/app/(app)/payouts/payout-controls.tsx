"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { ActionDialog, useServerAction } from "@/components/forms/action-dialog";
import { NativeSelect } from "@/components/forms/native-select";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatMoney } from "@/lib/domain/money";
import type { DeveloperCompensation } from "@/lib/domain/earnings";
import { istDateKey } from "@/lib/reports/periods";
import {
  checkProviderPayoutAction,
  closePayoutAction,
  createPayoutAction,
  recordManualPayoutAction,
  reviewPayoutAction,
  reviewDestinationAction,
  runPayoutsNowAction,
  sendProviderPayoutAction,
  setPayoutsPausedAction,
  setFounderPayoutHoldAction,
  updatePayoutRulesAction,
  validateDestinationAction,
} from "./actions";

export function PreparePayoutButton({ beneficiaryId, name, amount }: { beneficiaryId: string; name: string; amount: number }) {
  const router = useRouter();
  return (
    <ActionDialog
      trigger={<Button size="sm">Prepare payout</Button>}
      title={`Prepare a payout for ${name}`}
      description={`Everything ready for ${name} (${formatMoney(amount)}) is reserved in one payout. A manager or founder reviews it before any money moves.`}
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
        description="Check the entries below. After approval, the founder can record a manual transfer or an approved automatic payout can be sent by the scheduled job."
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

export function FounderPayoutHoldButton({ payoutId, held }: { payoutId: string; held: boolean }) {
  return (
    <ActionDialog
      trigger={
        <Button size="sm" variant={held ? "default" : "destructive"}>
          {held ? "Release founder hold" : "Place founder hold"}
        </Button>
      }
      title={held ? "Release this payout hold" : "Hold this payout"}
      description={
        held
          ? "Only the founder can release this hold. Normal review and payment safeguards still apply."
          : "This stops approval and prevents manual or RazorpayX transfer. Only the founder can release the hold."
      }
      confirmLabel={held ? "Release hold" : "Place hold"}
      destructive={!held}
      noteLabel={held ? "Release note" : "Reason for hold"}
      noteRequired={!held}
      onConfirm={(note) => setFounderPayoutHoldAction(payoutId, !held, note)}
    />
  );
}

export function RecordManualPayoutButton({ payoutId, amount }: { payoutId: string; amount: number }) {
  return (
    <ActionDialog
      trigger={<Button size="sm">Record bank/UPI transfer</Button>}
      title="Record the transfer"
      description={`Check the destination and confirm the recipient received ${formatMoney(amount)} before recording the transfer. Leave pending or failed payments unrecorded.`}
      confirmLabel="Record confirmed transfer"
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
          <Label htmlFor="payout-date">Sent on (IST)</Label>
          <Input id="payout-date" name="paidOn" type="date" required defaultValue={istDateKey(new Date())} max={istDateKey(new Date())} />
        </div>
      </div>
    </ActionDialog>
  );
}

const CLOSE_COPY = {
  cancelled: {
    label: "Cancel payout",
    title: "Cancel this payout",
    body: "No money has been sent. The earnings go back to the balance.",
    destructive: true,
  },
  disputed: {
    label: "Mark disputed",
    title: "Mark as disputed",
    body: "Use when the person says the money did not arrive. The earnings stay reserved until you decide.",
    destructive: false,
  },
  paid: {
    label: "Confirm received",
    title: "Dispute resolved — money received",
    body: "The payout goes back to paid.",
    destructive: false,
  },
  reversed: {
    label: "Mark reversed",
    title: "The transfer was returned",
    body: "The money came back to the company. The earnings become payable again.",
    destructive: true,
  },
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

export function ProviderPayoutButtons({
  payoutId,
  canSend,
  canCheck,
  amount,
  name,
  destination,
}: {
  amount: number;
  name?: string;
  destination: string | null;
  payoutId: string;
  canSend: boolean;
  canCheck: boolean;
}) {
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
          description={`Send ${formatMoney(amount)} to ${name ?? "the beneficiary"} at ${destination ?? "the verified destination"}? Check the name and UPI ID before you continue.`}
          confirmLabel="Send"
          onConfirm={() => sendProviderPayoutAction(payoutId)}
        />
      )}
      {canCheck && (
        <Button size="sm" variant="outline" disabled={pending} onClick={() => run(() => checkProviderPayoutAction(payoutId))}>
          {pending && <Loader2 className="animate-spin" />}
          Check status
        </Button>
      )}
    </div>
  );
}

export function DestinationReviewButtons({
  profileId,
  version,
  name,
  upi,
  canValidate,
  canApprove,
}: {
  profileId: string;
  version: string;
  canApprove: boolean;
  name: string;
  upi: string;
  canValidate: boolean;
}) {
  const { pending, run } = useServerAction();
  return (
    <div className="flex flex-wrap gap-2">
      {canValidate && (
        <Button
          size="sm"
          variant="outline"
          disabled={pending}
          onClick={() => run(() => validateDestinationAction(profileId, version))}
        >
          {pending && <Loader2 className="animate-spin" />}
          Validate with RazorpayX
        </Button>
      )}
      {canApprove && (
        <ActionDialog
          trigger={<Button size="sm">Approve</Button>}
          title={`Verify the UPI ID of ${name}`}
          description={`Approve ${upi} only after the RazorpayX name matches or ${name} confirmed an INR 1 test transfer. You cannot verify your own UPI ID.`}
          confirmLabel="Mark verified"
          noteLabel="How did you check it?"
          noteRequired
          onConfirm={(note) => reviewDestinationAction(profileId, version, true, note)}
        />
      )}
      <ActionDialog
        trigger={
          <Button size="sm" variant="outline">
            Reject
          </Button>
        }
        title={`Reject the UPI ID of ${name}`}
        description="The person is asked to add a correct UPI ID. Their earnings stay held, not lost."
        confirmLabel="Reject"
        destructive
        noteLabel="Reason"
        noteRequired
        onConfirm={(note) => reviewDestinationAction(profileId, version, false, note)}
      />
    </div>
  );
}

export function PauseToggle({ paused }: { paused: boolean }) {
  return (
    <ActionDialog
      trigger={
        <Button size="sm" variant={paused ? "default" : "destructive"}>
          {paused ? "Resume payouts" : "Pause all payouts"}
        </Button>
      }
      title={paused ? "Resume RazorpayX payouts" : "Pause all RazorpayX payouts"}
      description={
        paused
          ? "Automatic and founder-sent RazorpayX payouts can run again. Held money is unchanged."
          : "No new RazorpayX transfer starts until you resume. Customer payments, the ledger and existing records are not affected."
      }
      confirmLabel={paused ? "Resume" : "Pause now"}
      destructive={!paused}
      onConfirm={() => setPayoutsPausedAction(!paused)}
    />
  );
}

export function RunPayoutsNowButton() {
  const { pending, run } = useServerAction();
  return (
    <Button size="sm" variant="outline" disabled={pending} onClick={() => run(() => runPayoutsNowAction())}>
      {pending && <Loader2 className="animate-spin" />}
      Run automatic payouts now
    </Button>
  );
}

export function PayoutRulesForm({
  holdDays,
  developer,
  automatic,
  coolingHours,
  minAmount,
}: {
  holdDays: number;
  developer: DeveloperCompensation;
  automatic: boolean;
  coolingHours: number;
  minAmount: number;
}) {
  const [hold, setHold] = useState(String(holdDays));
  const [auto, setAuto] = useState(automatic);
  const [cool, setCool] = useState(String(coolingHours));
  const [min, setMin] = useState(String(minAmount / 100));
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
            automatic: auto,
            coolingHours: Number(cool),
            minAmountRupees: Number(min),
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
          <Label htmlFor="cool-hours">UPI change cooling-off (hours)</Label>
          <Input
            id="cool-hours"
            type="number"
            min={0}
            max={720}
            step={1}
            value={cool}
            onChange={(e) => setCool(e.target.value)}
          />
          <p className="text-muted-foreground text-xs">After someone changes their UPI ID, no payout goes to it for this long.</p>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="min-amount">Smallest automatic payout (INR)</Label>
          <Input
            id="min-amount"
            type="number"
            min={1}
            max={100000}
            step={1}
            value={min}
            onChange={(e) => setMin(e.target.value)}
          />
        </div>
      </div>
      <label className="flex items-start gap-3 text-sm">
        <Checkbox checked={auto} onCheckedChange={(v) => setAuto(v === true)} aria-label="Automatic payouts" />
        <span>
          <strong>Automatic payouts after approval.</strong> The daily job prepares requests and sends only payouts already
          approved by a manager or founder. A founder hold always blocks transfer. Needs PAYOUTS_MODE=razorpayx on the server.
        </span>
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <Label htmlFor="dev-mode">Developer delivery pay (older projects only)</Label>
          <NativeSelect id="dev-mode" value={mode} onChange={(e) => setMode(e.target.value as DeveloperCompensation["mode"])}>
            <option value="off">Off (not configured)</option>
            <option value="fixed">Fixed amount per completed project</option>
            <option value="percent">Percentage of money collected</option>
          </NativeSelect>
        </div>
        {mode === "fixed" && (
          <div className="grid gap-1.5">
            <Label htmlFor="dev-amount">Amount per project (INR)</Label>
            <Input
              id="dev-amount"
              type="number"
              min={1}
              max={100000}
              step={1}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              required
            />
          </div>
        )}
        {mode === "percent" && (
          <div className="grid gap-1.5">
            <Label htmlFor="dev-percent">Percentage</Label>
            <Input
              id="dev-percent"
              type="number"
              min={0.5}
              max={60}
              step={0.5}
              value={percent}
              onChange={(e) => setPercent(e.target.value)}
              required
            />
          </div>
        )}
      </div>
      <p className="text-muted-foreground text-xs">
        Projects created since the 30/25/15/30 split pay developers their 25% share instead. This older rule applies only to
        projects from before the split: it is saved on each project when its developer is assigned and paid at completion.
      </p>
      <Button type="submit" className="w-fit" disabled={pending}>
        {pending && <Loader2 className="animate-spin" />}
        Save payout rules
      </Button>
    </form>
  );
}
