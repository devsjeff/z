"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { BadgeCheck, Ban, IndianRupee, Link2, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { NativeSelect } from "@/components/forms/native-select";
import { ActionDialog, useServerAction } from "@/components/forms/action-dialog";
import { CopyTextButton } from "@/components/copy-text-button";
import { PAYMENT_KIND_LABELS, PAYMENT_KINDS } from "@/lib/domain/payments";
import { approveQuoteAction, issueQuoteLinkAction, requestQuotePaymentAction, withdrawQuoteAction } from "./actions";

export function ApproveQuoteButton({ quoteId }: { quoteId: string }) {
  const { pending, run } = useServerAction();
  return (
    <Button disabled={pending} onClick={() => run(() => approveQuoteAction(quoteId))}>
      {pending ? <Loader2 className="animate-spin" /> : <BadgeCheck />} Approve price
    </Button>
  );
}

export function IssueLinkButton({ quoteId, label = "Create customer link" }: { quoteId: string; label?: string }) {
  const [pending, start] = useTransition();
  const [days, setDays] = useState("14");
  const [url, setUrl] = useState<string | null>(null);
  const router = useRouter();
  return (
    <>
      <div className="flex items-end gap-2">
        <div className="grid gap-1">
          <Label htmlFor="link-days" className="text-xs">
            Link valid (days)
          </Label>
          <Input id="link-days" type="number" min={1} max={60} value={days} onChange={(e) => setDays(e.target.value)} className="w-20" />
        </div>
        <Button
          variant="outline"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const r = await issueQuoteLinkAction(quoteId, Number(days));
              if (!r.ok) return void toast.error(r.error);
              setUrl(r.data.url);
              router.refresh();
            })
          }
        >
          {pending ? <Loader2 className="animate-spin" /> : <Link2 />} {label}
        </Button>
      </div>
      <Dialog open={url !== null} onOpenChange={(o) => !o && setUrl(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Customer link</DialogTitle>
            <DialogDescription>
              Send this to the customer by WhatsApp or email. It is shown only now — create a new link if you lose it (the old one then stops working).
            </DialogDescription>
          </DialogHeader>
          <p className="rounded-lg border bg-muted/40 p-3 font-mono text-xs break-all">{url}</p>
          {url && <CopyTextButton text={url} label="Copy link" successMessage="Link copied" />}
        </DialogContent>
      </Dialog>
    </>
  );
}

export function WithdrawQuoteDialog({ quoteId }: { quoteId: string }) {
  return (
    <ActionDialog
      trigger={
        <Button variant="ghost">
          <Ban /> Withdraw
        </Button>
      }
      title="Withdraw this quote?"
      description="The customer link stops working. This cannot be undone; create a new quote if needed."
      confirmLabel="Withdraw quote"
      destructive
      noteLabel="Reason"
      noteRequired
      onConfirm={(note) => withdrawQuoteAction(quoteId, note)}
    />
  );
}

export function RequestQuotePaymentDialog({ quoteId, remainingLabel }: { quoteId: string; remainingLabel: string }) {
  const [kind, setKind] = useState<(typeof PAYMENT_KINDS)[number]>("advance");
  const [amount, setAmount] = useState("");
  return (
    <ActionDialog
      trigger={
        <Button>
          <IndianRupee /> Request payment
        </Button>
      }
      title="Request payment for this quote"
      description={`Goes to the founder for approval, then a secure payment link is created. Remaining on this quote: ${remainingLabel}.`}
      confirmLabel="Send for approval"
      noteLabel="Description for the customer"
      onConfirm={(note) => requestQuotePaymentAction(quoteId, { kind, amount, description: note })}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <Label htmlFor="qp-kind">Type</Label>
          <NativeSelect id="qp-kind" value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}>
            {PAYMENT_KINDS.map((k) => (
              <option key={k} value={k}>
                {PAYMENT_KIND_LABELS[k]}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="qp-amount">Amount (₹)</Label>
          <Input id="qp-amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Full remaining amount" />
        </div>
      </div>
    </ActionDialog>
  );
}
