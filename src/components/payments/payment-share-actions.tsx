"use client";

import { useState } from "react";
import { Check, Copy, ExternalLink, MessageCircle } from "lucide-react";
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
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="default" className="rounded-xl px-4" onClick={() => void copyLink()}>
          {copied ? <Check className="size-5" /> : <Copy className="size-5" />}
          {copied ? "Copied" : "Copy link"}
        </Button>
        <Button size="default" variant="outline" className="rounded-xl px-4" asChild>
          <a href={url} target="_blank" rel="noopener noreferrer">
            <ExternalLink className="size-5" />
            Open
          </a>
        </Button>
        <Button size="default" className="rounded-xl bg-[#25d366] px-4 text-[#062b14] shadow-none hover:bg-[#25d366]/90 hover:shadow-sm" asChild>
          <a href={waHref} target="_blank" rel="noopener noreferrer">
            <MessageCircle className="size-5" />
            Share on WhatsApp
          </a>
        </Button>
      </div>
    </div>
  );
}
