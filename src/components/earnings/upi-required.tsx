import Link from "next/link";
import { ArrowRight, ShieldCheck, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { payoutRulesFor, type PayoutSettings } from "@/lib/domain/payout-rules";
import type { Role } from "@/lib/domain/roles";
import type { DestinationStatus } from "@/lib/domain/upi";

/**
 * Full stop for Sales: no UPI ID, no registering customers. Shows what to do
 * and the rules, so nobody has to ask.
 */
export function UpiRequiredCard({ role, status, settings }: { role: Role; status: DestinationStatus; settings: PayoutSettings }) {
  const rejected = status === "rejected";
  const rules = payoutRulesFor(role, settings).slice(0, 4);
  return (
    <section aria-labelledby="upi-required" className="surface edge-gradient grid gap-5 rounded-3xl border p-5 sm:p-7">
      <div className="flex items-start gap-4">
        <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-amber-400/15 text-amber-300">
          <Wallet className="size-6" aria-hidden />
        </span>
        <div className="grid gap-1">
          <h2 id="upi-required" className="text-xl leading-tight font-semibold tracking-tight">
            {rejected ? "Your UPI ID was rejected. Add a correct one." : "Add your UPI ID first"}
          </h2>
          <p className="text-sm font-medium text-amber-200">{rejected ? "आपकी UPI ID रिजेक्ट हुई है। सही UPI ID जोड़ें।" : "पहले अपनी UPI ID जोड़ें"}</p>
          <p className="text-sm text-muted-foreground">
            You cannot register customers until your UPI ID is added. This keeps every customer linked to the right person and makes sure your earnings can reach you.
            <span className="block">UPI ID जोड़े बिना ग्राहक रजिस्टर नहीं हो सकते। इससे आपकी कमाई सीधे आप तक पहुँचती है।</span>
          </p>
        </div>
      </div>
      <ul className="grid gap-2 rounded-2xl bg-black/20 p-4 text-sm">
        {rules.map((r) => (
          <li key={r.en} className="flex gap-2.5">
            <ShieldCheck className="mt-0.5 size-4 shrink-0 text-emerald-400" aria-hidden />
            <span>
              {r.en}
              <span className="block text-xs text-muted-foreground">{r.hi}</span>
            </span>
          </li>
        ))}
      </ul>
      <Button asChild size="lg" className="h-14 w-full rounded-2xl text-base sm:w-fit sm:px-8">
        <Link href="/settings#payout-details">
          Add UPI ID · UPI ID जोड़ें <ArrowRight />
        </Link>
      </Button>
    </section>
  );
}

/** A slim reminder for screens that are not blocked (Home, Find customer, developer Home). */
export function UpiReminderBanner({ status, audience = "register" }: { status: DestinationStatus; audience?: "register" | "paid" }) {
  return (
    <Link
      href="/settings#payout-details"
      className="flex items-center gap-3 rounded-2xl border border-amber-400/40 bg-amber-400/10 p-3.5 transition hover:border-amber-300/70 sm:p-4"
    >
      <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-amber-400/20 text-amber-300">
        <Wallet className="size-5" aria-hidden />
      </span>
      <span className="grid min-w-0 flex-1 gap-0.5">
        <span className="font-semibold">
          {status === "rejected" ? "Your UPI ID was rejected — add a correct one" : audience === "paid" ? "Add your UPI ID to get paid" : "Add your UPI ID to register customers"}
        </span>
        <span className="text-sm text-muted-foreground">
          {audience === "paid" ? "पेआउट पाने के लिए UPI ID जोड़ें" : "UPI ID जोड़े बिना ग्राहक रजिस्टर नहीं होंगे"} · takes one minute
        </span>
      </span>
      <ArrowRight className="size-5 shrink-0 text-amber-300" aria-hidden />
    </Link>
  );
}

/** How you get paid: the percent, when it is credited, holds and who sends it. */
export function PayoutRulesList({ role, settings }: { role: Role; settings: PayoutSettings }) {
  return (
    <ul className="grid gap-2 text-sm">
      {payoutRulesFor(role, settings).map((r) => (
        <li key={r.en} className="flex gap-2.5">
          <ShieldCheck className="mt-0.5 size-4 shrink-0 text-emerald-400" aria-hidden />
          <span>
            {r.en}
            <span className="block text-xs text-muted-foreground">{r.hi}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}
