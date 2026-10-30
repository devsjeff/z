"use client";

import { useState } from "react";
import { Check, Copy, ExternalLink, MessageCircle, MessageSquareText } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { bookingShareMessage, bookingWhatsAppUrl, type ClientLogin } from "@/lib/domain/sales-kit";

type SharePaymentKind = "advance" | "final" | "milestone" | "other";

export function PaymentShareActions({
  url,
  phone,
  businessName,
  amountLabel,
  kind = "advance",
  totalLabel,
  remainingLabel,
  bookingRule = 3,
  login,
}: {
  url: string;
  phone?: string | null;
  businessName: string;
  amountLabel: string;
  kind?: SharePaymentKind;
  totalLabel?: string;
  remainingLabel?: string;
  bookingRule?: 1 | 2 | 3;
  /** Adds the client's email, password (phone number) and login link to the WhatsApp message. */
  login?: ClientLogin;
}) {
  const [copied, setCopied] = useState<"link" | "message" | null>(null);
  const message = bookingShareMessage({
    businessName,
    amount: amountLabel,
    url,
    kind,
    total: totalLabel,
    remaining: remainingLabel,
    bookingRule,
    login,
  });
  const waHref = bookingWhatsAppUrl(phone, message);

  async function copy(what: "link" | "message") {
    try {
      await navigator.clipboard.writeText(what === "link" ? url : message);
      setCopied(what);
      toast.success(what === "link" ? "Payment link copied" : "Message copied");
      window.setTimeout(() => setCopied(null), 2000);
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
      {login && (
        <p className="rounded-xl border border-emerald-500/40 bg-emerald-500/5 p-3 text-sm">
          The message also gives the client their login: <strong>{login.email}</strong>, password = their phone number. They can see status and pay; work starts after about 30% booking.
        </p>
      )}
      <Button size="lg" className="min-h-14 w-full rounded-xl bg-[#25d366] text-base font-extrabold text-[#062b14] shadow-none hover:bg-[#25d366]/90" asChild>
        <a href={waHref} target="_blank" rel="noopener noreferrer">
          <MessageCircle className="size-5" />
          {login ? "Send payment + login on WhatsApp" : "Share on WhatsApp"}
        </a>
      </Button>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        <Button type="button" variant="outline" className="min-h-12 rounded-xl font-bold" onClick={() => void copy("message")}>
          {copied === "message" ? <Check className="size-5" /> : <MessageSquareText className="size-5" />}
          {copied === "message" ? "Copied" : "Copy message"}
        </Button>
        <Button type="button" variant="outline" className="min-h-12 rounded-xl font-bold" onClick={() => void copy("link")}>
          {copied === "link" ? <Check className="size-5" /> : <Copy className="size-5" />}
          {copied === "link" ? "Copied" : "Copy link"}
        </Button>
        <Button variant="outline" className="col-span-2 min-h-12 rounded-xl font-bold sm:col-span-1" asChild>
          <a href={url} target="_blank" rel="noopener noreferrer">
            <ExternalLink className="size-5" />
            Open
          </a>
        </Button>
      </div>
    </div>
  );
}
