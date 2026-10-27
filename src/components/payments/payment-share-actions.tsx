"use client";

import { useState } from "react";
import { Check, Copy, MessageCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { bookingShareMessage, bookingWhatsAppUrl } from "@/lib/domain/sales-kit";

export function PaymentShareActions({
  url,
  phone,
  businessName,
  amountLabel,
}: {
  url: string;
  phone?: string | null;
  businessName: string;
  amountLabel: string;
}) {
  const [copied, setCopied] = useState(false);
  const message = bookingShareMessage({ businessName, amount: amountLabel, url });
  const waHref = bookingWhatsAppUrl(phone, message);

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      toast.success("Payment link copied");
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error(`Could not copy. Select and copy it manually: ${url}`);
    }
  }

  return (
    <div className="grid gap-3">
      <p className="text-sm text-muted-foreground">
        Amount: <span className="font-semibold text-foreground tabular-nums">{amountLabel}</span>
      </p>
      <p className="break-all rounded-xl border bg-muted/40 px-3 py-3 font-mono text-sm">{url}</p>
      <div className="grid gap-2 sm:grid-cols-2">
        <Button type="button" size="lg" className="btn-gradient-flow h-14 w-full rounded-xl text-base" onClick={() => void copyLink()}>
          {copied ? <Check className="size-5" /> : <Copy className="size-5" />}
          {copied ? "Copied" : "Copy link"}
        </Button>
        <Button size="lg" variant="outline" className="h-14 w-full rounded-xl border-emerald-600/40 text-base text-emerald-800 hover:bg-emerald-50 dark:text-emerald-300 dark:hover:bg-emerald-950/40" asChild>
          <a href={waHref} target="_blank" rel="noopener noreferrer">
            <MessageCircle className="size-5" />
            Share on WhatsApp
          </a>
        </Button>
      </div>
    </div>
  );
}
