"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { isValidUpiFormat, normalizeUpi, UPI_FORMAT_NOTE, WRONG_UPI_WARNING } from "@/lib/domain/upi";
import { setMyUpiAction } from "@/app/(app)/settings/actions";

/** The confirmation shown before a UPI ID is saved. Exported for tests. */
export function UpiConfirmBody({
  upi,
  name,
  confirmed,
  onConfirmedChange,
}: {
  upi: string;
  name: string;
  confirmed: boolean;
  onConfirmedChange: (v: boolean) => void;
}) {
  return (
    <div className="grid gap-4">
      <div role="alert" className="flex gap-3 rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-900 dark:border-red-800 dark:bg-red-950 dark:text-red-100">
        <AlertTriangle className="mt-0.5 size-5 shrink-0" aria-hidden />
        <p className="font-medium">{WRONG_UPI_WARNING}</p>
      </div>
      <div className="grid gap-1 rounded-lg border p-3">
        <p className="text-muted-foreground text-xs">UPI ID you entered</p>
        <p className="font-mono text-lg font-semibold break-all" data-testid="confirm-upi">
          {upi}
        </p>
        <p className="text-muted-foreground text-xs">Account holder: {name}</p>
      </div>
      <label className="flex items-start gap-3 text-sm">
        <Checkbox checked={confirmed} onCheckedChange={(v) => onConfirmedChange(v === true)} aria-label="I confirm this UPI ID is correct and belongs to me" />
        <span>I have checked it character by character. This UPI ID is correct and belongs to me.</span>
      </label>
    </div>
  );
}

export function UpiForm({ current }: { current: { upi: string; name: string } | null }) {
  const [upi, setUpi] = useState(current?.upi ?? "");
  const [name, setName] = useState(current?.name ?? "");
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [pending, startTransition] = useTransition();
  const router = useRouter();
  const normalized = normalizeUpi(upi);

  function review(event: React.FormEvent) {
    event.preventDefault();
    if (!isValidUpiFormat(upi)) {
      setError("Enter a UPI ID like name@bank (letters, numbers, dot, dash or underscore before the @).");
      return;
    }
    if (name.trim().length < 2) {
      setError("Enter the account holder name exactly as your bank shows it.");
      return;
    }
    setError(null);
    setConfirmed(false);
    setOpen(true);
  }

  function save() {
    startTransition(async () => {
      const result = await setMyUpiAction(normalized, name, confirmed);
      if (result.ok) {
        toast.success(result.message ?? "Saved");
        setOpen(false);
        router.refresh();
      } else {
        toast.error(result.error);
      }
    });
  }

  return (
    <form className="grid gap-3" onSubmit={review}>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <Label htmlFor="upi-id">UPI ID</Label>
          <Input
            id="upi-id"
            value={upi}
            onChange={(e) => setUpi(e.target.value)}
            placeholder="yourname@okbank"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            maxLength={170}
            aria-invalid={Boolean(error) && !isValidUpiFormat(upi)}
            required
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="upi-name">Account holder name</Label>
          <Input id="upi-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} required />
        </div>
      </div>
      <p className="text-muted-foreground text-xs">{UPI_FORMAT_NOTE}</p>
      {error && (
        <p role="alert" className="text-destructive text-sm">
          {error}
        </p>
      )}
      <Button type="submit" className="w-fit" disabled={pending}>
        {current ? "Change UPI ID" : "Save UPI ID"}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Check your UPI ID before saving</DialogTitle>
            <DialogDescription>Payouts go only to this UPI ID after it is verified.</DialogDescription>
          </DialogHeader>
          <UpiConfirmBody upi={normalized} name={name.trim()} confirmed={confirmed} onConfirmedChange={setConfirmed} />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={pending}>
              Go back and edit
            </Button>
            <Button type="button" onClick={save} disabled={!confirmed || pending}>
              {pending && <Loader2 className="animate-spin" />}
              Yes, save this UPI ID
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </form>
  );
}
