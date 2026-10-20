"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Loader2, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { respondToQuoteAction } from "../../checkout/actions";

const field =
  "h-12 w-full rounded-xl border border-white/12 bg-[#120a22] px-4 text-base text-white placeholder:text-white/35 outline-none transition focus:border-[#8b5cf6] focus:ring-3 focus:ring-[#8b5cf6]/30";

export function QuoteResponse({ token, version, customerName }: { token: string; version: number; customerName: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [name, setName] = useState(customerName);
  const [declining, setDeclining] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);

  function respond(accept: boolean) {
    setError(null);
    start(async () => {
      const r = await respondToQuoteAction({ token, version, accept, name, reason });
      if (!r.ok) return setError(r.error);
      router.refresh();
    });
  }

  return (
    <div className="grid gap-4 rounded-2xl border border-white/10 bg-[#120a22] p-5">
      {error && (
        <p role="alert" className="rounded-xl border border-red-400/40 bg-red-950/40 px-4 py-3 text-sm text-red-200">
          {error}
        </p>
      )}
      {!declining ? (
        <>
          <label className="grid gap-1.5 text-sm font-semibold">
            Type your full name to accept this quote
            <input value={name} onChange={(e) => setName(e.target.value)} className={field} maxLength={120} autoComplete="name" />
          </label>
          <div className="flex flex-wrap gap-3">
            <Button size="lg" className="h-12 flex-1 rounded-full" disabled={pending} onClick={() => respond(true)}>
              {pending ? <Loader2 className="animate-spin" /> : <CheckCircle2 />} Accept quote
            </Button>
            <Button size="lg" variant="outline" className="h-12 rounded-full border-white/20 bg-transparent" disabled={pending} onClick={() => setDeclining(true)}>
              <XCircle /> Decline
            </Button>
          </div>
          <p className="text-xs text-white/50">Accepting confirms the scope and price; it does not charge you. Our team will contact you about the next steps.</p>
        </>
      ) : (
        <>
          <label className="grid gap-1.5 text-sm font-semibold">
            Tell us why (optional) — it helps us improve our offer
            <textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={3} maxLength={1000} className={`${field} h-auto py-3`} />
          </label>
          <div className="flex flex-wrap gap-3">
            <Button size="lg" variant="destructive" className="h-12 rounded-full" disabled={pending} onClick={() => respond(false)}>
              {pending && <Loader2 className="animate-spin" />} Decline quote
            </Button>
            <Button size="lg" variant="ghost" className="h-12 rounded-full" disabled={pending} onClick={() => setDeclining(false)}>
              Back
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
