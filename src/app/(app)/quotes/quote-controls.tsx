"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { BadgeCheck, Ban, IndianRupee, Link2, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ActionDialog, useServerAction } from "@/components/forms/action-dialog";
import { CopyTextButton } from "@/components/copy-text-button";
import { subunitsToMajorString } from "@/lib/domain/money";
import { approveQuoteAction, issueQuoteLinkAction, requestQuotePaymentAction, withdrawQuoteAction } from "./actions";

export function ApproveQuoteButton({ quoteId }: { quoteId: string }) {
  const { pending, run } = useServerAction();
  return (
    <Button disabled={pending} onClick={() => run(() => approveQuoteAction(quoteId))}>
      {pending ? <Loader2 className="animate-spin" /> : <BadgeCheck />} Approve quote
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
          <Input
            id="link-days"
            type="number"
            min={1}
            max={60}
            value={days}
            onChange={(e) => setDays(e.target.value)}
            className="w-20"
          />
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
              Send this to the customer by WhatsApp or email. It is shown only now — create a new link if you lose it (the old one
              then stops working).
            </DialogDescription>
          </DialogHeader>
          <p className="bg-muted/40 rounded-lg border p-3 font-mono text-xs break-all">{url}</p>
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

export function RequestQuotePaymentDialog({
  quoteId,
  kind,
  amount,
}: {
  quoteId: string;
  kind: "advance" | "final";
  amount: number;
}) {
  const label = kind === "advance" ? "Request booking payment" : "Request final balance";
  return (
    <ActionDialog
      trigger={
        <Button>
          <IndianRupee /> {label}
        </Button>
      }
      title={label}
      description={`${kind === "advance" ? "The agreed booking amount (about 30%, based on the project terms)" : "The exact remaining written project balance"}. The founder approves the request before a secure payment link is created. Amount: ₹${subunitsToMajorString(amount)}.`}
      confirmLabel="Send to founder for approval"
      onConfirm={() => requestQuotePaymentAction(quoteId, { kind, amount: subunitsToMajorString(amount), description: label })}
    />
  );
}
