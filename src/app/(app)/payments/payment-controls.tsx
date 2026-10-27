"use client";

import { useState } from "react";
import { Copy, ExternalLink, FlaskConical, Loader2, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { NativeSelect } from "@/components/forms/native-select";
import { ActionDialog, useServerAction } from "@/components/forms/action-dialog";
import { bookingRuleDescription, PAYMENT_KIND_LABELS, PAYMENT_KINDS, type PaymentKind } from "@/lib/domain/payments";
import { formatMoney, parseMajorToSubunits, subunitsToMajorString } from "@/lib/domain/money";
import {
  cancelPaymentAction,
  createSalesBookingLinkAction,
  reconcilePaymentAction,
  requestPaymentAction,
  requestRefundAction,
  retryPaymentLinkAction,
  reviewPaymentAction,
  reviewRefundAction,
  simulateOutcomeAction,
  submitApprovedRefundAction,
} from "./actions";

export function RequestSalesBookingButton({ projectId, amount }: { projectId: string; amount: number }) {
  const { pending, run } = useServerAction();
  return (
    <Button disabled={pending} onClick={() => run(() => createSalesBookingLinkAction(projectId))}>
      {pending && <Loader2 className="animate-spin" />}
      Create client booking link · {formatMoney(amount)}
    </Button>
  );
}

export function LegacyRequestPaymentDialog({ projectId }: { projectId: string }) {
  const [kind, setKind] = useState<PaymentKind>("advance");
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [notify, setNotify] = useState(false);
  const parsed = amount ? parseMajorToSubunits(amount) : null;
  return (
    <ActionDialog
      trigger={
        <Button variant="outline" size="sm">
          Request payment
        </Button>
      }
      title="Request a payment"
      description="The founder must approve this before a payment link is created for the client."
      confirmLabel="Send for approval"
      onConfirm={() => requestPaymentAction(projectId, { kind, amount, description, notifyCustomer: notify })}
    >
      <div className="grid gap-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="grid gap-1.5">
            <Label htmlFor="pay-kind">Type</Label>
            <NativeSelect id="pay-kind" value={kind} onChange={(e) => setKind(e.target.value as PaymentKind)}>
              {PAYMENT_KINDS.map((k) => (
                <option key={k} value={k}>
                  {PAYMENT_KIND_LABELS[k]}
                </option>
              ))}
            </NativeSelect>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="pay-amount">Amount (₹)</Label>
            <Input
              id="pay-amount"
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="12500"
            />
            <p className="text-muted-foreground text-xs">
              {amount ? (parsed ? formatMoney(parsed) : "Enter a valid amount") : " "}
            </p>
          </div>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="pay-desc">Description (shown to the client)</Label>
          <Textarea
            id="pay-desc"
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={500}
            placeholder="e.g. 50% advance for website design"
          />
        </div>
        <label className="flex items-start gap-2 text-sm">
          <Checkbox checked={notify} onCheckedChange={(v) => setNotify(v === true)} className="mt-0.5" />
          Let the payment provider send the link to the client by SMS/email after approval
        </label>
      </div>
    </ActionDialog>
  );
}

/** New contracts have fixed stages and database-computed amounts. */
export function RequestPaymentDialog({
  projectId,
  kind,
  amount,
  bookingRule = 3,
}: {
  projectId: string;
  kind: "advance" | "final";
  amount: number;
  bookingRule?: 1 | 2 | 3;
}) {
  const label = kind === "advance" ? "Request booking payment" : "Request final balance";
  const description =
    kind === "advance"
      ? `Request the booking amount (${bookingRuleDescription(bookingRule)}) of ${formatMoney(amount)}. The founder must approve it before a secure link is created.`
      : `Request the exact remaining balance of ${formatMoney(amount)} after preview approval. The founder must approve it before a secure link is created.`;
  return (
    <ActionDialog
      trigger={
        <Button variant="outline" size="sm">
          {label}
        </Button>
      }
      title={label}
      description={description}
      confirmLabel="Send to founder for approval"
      onConfirm={() =>
        requestPaymentAction(projectId, {
          kind,
          amount: subunitsToMajorString(amount),
          description:
            kind === "advance"
              ? `Booking payment — ${bookingRuleDescription(bookingRule)}`
              : "Final balance after preview approval",
          notifyCustomer: true,
        })
      }
    />
  );
}

export function PaymentApproval({ paymentId, amountLabel }: { paymentId: string; amountLabel: string }) {
  return (
    <div className="flex flex-wrap gap-2">
      <ActionDialog
        trigger={<Button>Approve & create link</Button>}
        title="Approve payment request?"
        description={`A payment link for ${amountLabel} will be created and can be sent to the client.`}
        confirmLabel="Approve"
        noteLabel="Note"
        onConfirm={(note) => reviewPaymentAction(paymentId, true, note)}
      />
      <ActionDialog
        trigger={<Button variant="outline">Reject</Button>}
        title="Reject payment request?"
        confirmLabel="Reject"
        noteLabel="Reason"
        noteRequired
        destructive
        onConfirm={(note) => reviewPaymentAction(paymentId, false, note)}
      />
    </div>
  );
}

export function RetryLinkButton({ paymentId }: { paymentId: string }) {
  const { pending, run } = useServerAction();
  return (
    <Button disabled={pending} onClick={() => run(() => retryPaymentLinkAction(paymentId))}>
      {pending && <Loader2 className="animate-spin" />}
      Create payment link
    </Button>
  );
}

export function CancelPaymentButton({ paymentId }: { paymentId: string }) {
  return (
    <ActionDialog
      trigger={<Button variant="ghost">Cancel request</Button>}
      title="Cancel this payment request?"
      confirmLabel="Cancel request"
      noteLabel="Reason"
      noteRequired
      destructive
      onConfirm={(note) => cancelPaymentAction(paymentId, note)}
    />
  );
}

export function CopyLinkButton({ url }: { url: string }) {
  return (
    <div className="flex flex-wrap gap-2">
      <Button
        variant="outline"
        size="sm"
        onClick={() => {
          void navigator.clipboard.writeText(url).then(
            () => toast.success("Payment link copied"),
            () => toast.error("Could not copy — select the link and copy it manually."),
          );
        }}
      >
        <Copy />
        Copy link
      </Button>
      <Button variant="ghost" size="sm" asChild>
        <a href={url} target="_blank" rel="noopener noreferrer">
          <ExternalLink />
          Open
        </a>
      </Button>
    </div>
  );
}

export function ReconcileButton({ paymentId }: { paymentId: string }) {
  const { pending, run } = useServerAction();
  return (
    <Button variant="outline" size="sm" disabled={pending} onClick={() => run(() => reconcilePaymentAction(paymentId))}>
      {pending ? <Loader2 className="animate-spin" /> : <RefreshCw />}
      Check status with Razorpay
    </Button>
  );
}

export function SimulateButtons({ paymentId }: { paymentId: string }) {
  const { pending, run } = useServerAction();
  return (
    <div className="grid gap-2 rounded-xl border-2 border-dashed border-amber-300 bg-amber-50 p-3 dark:border-amber-800 dark:bg-amber-950/40">
      <p className="flex items-center gap-1.5 text-xs font-semibold text-amber-800 uppercase dark:text-amber-300">
        <FlaskConical className="size-3.5" /> Simulation (development only — no real money)
      </p>
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          variant="outline"
          disabled={pending}
          onClick={() => run(() => simulateOutcomeAction(paymentId, "paid"))}
        >
          Simulate: customer pays
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={pending}
          onClick={() => run(() => simulateOutcomeAction(paymentId, "failed"))}
        >
          Simulate: payment fails
        </Button>
      </div>
    </div>
  );
}

export function RequestRefundDialog({
  paymentId,
  refundable,
  currency,
}: {
  paymentId: string;
  refundable: number;
  currency: string;
}) {
  const [amount, setAmount] = useState(subunitsToMajorString(refundable));
  const [reason, setReason] = useState("");
  return (
    <ActionDialog
      trigger={
        <Button variant="outline" size="sm">
          Request refund
        </Button>
      }
      title="Request a refund"
      description={`Refundable balance: ${formatMoney(refundable, currency)}. The founder must approve before anything is sent to the provider.`}
      confirmLabel="Send for approval"
      onConfirm={() => requestRefundAction(paymentId, amount, reason)}
    >
      <div className="grid gap-3">
        <div className="grid gap-1.5">
          <Label htmlFor="refund-amount">Refund amount (₹)</Label>
          <Input id="refund-amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="refund-reason">Reason</Label>
          <Textarea
            id="refund-reason"
            rows={3}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            maxLength={1000}
            placeholder="Why is this refund needed?"
          />
        </div>
      </div>
    </ActionDialog>
  );
}

export function RefundDecision({ refundId, amountLabel }: { refundId: string; amountLabel: string }) {
  return (
    <div className="flex flex-wrap gap-2">
      <ActionDialog
        trigger={<Button size="sm">Approve</Button>}
        title="Approve this refund?"
        description={`${amountLabel} will be submitted to the payment provider immediately. It shows as refunded only after the provider confirms.`}
        confirmLabel="Approve & submit"
        noteLabel="Note"
        onConfirm={(note) => reviewRefundAction(refundId, true, note)}
      />
      <ActionDialog
        trigger={
          <Button size="sm" variant="outline">
            Reject
          </Button>
        }
        title="Reject this refund?"
        confirmLabel="Reject"
        noteLabel="Reason"
        noteRequired
        destructive
        onConfirm={(note) => reviewRefundAction(refundId, false, note)}
      />
    </div>
  );
}

export function SubmitRefundButton({ refundId }: { refundId: string }) {
  const { pending, run } = useServerAction();
  return (
    <Button size="sm" disabled={pending} onClick={() => run(() => submitApprovedRefundAction(refundId))}>
      {pending && <Loader2 className="animate-spin" />}
      Submit to provider
    </Button>
  );
}
