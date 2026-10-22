import Link from "next/link";
import { Wallet } from "lucide-react";
import { formatMoney } from "@/lib/domain/money";
import { toBalance, type PayoutBalance } from "@/lib/domain/earnings";
import type { createClient } from "@/lib/supabase/server";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

type Supabase = Awaited<ReturnType<typeof createClient>>;

/** The person's own balance. null when the earnings migration is not applied yet. */
export async function loadMyBalance(supabase: Supabase, userId: string): Promise<PayoutBalance | null> {
  const { data, error } = await supabase.rpc("get_payout_balances");
  if (error) return null;
  const row = ((data ?? []) as Record<string, unknown>[]).map(toBalance).find((b) => b.beneficiary_id === userId);
  return row ?? { beneficiary_id: userId, full_name: "", role: "", ready: 0, on_hold: 0, in_payout: 0, paid: 0, hold_reason: null };
}

export function EarningsTiles({ balance }: { balance: PayoutBalance }) {
  const tiles = [
    { label: "Ready for payout", value: balance.ready, hint: "Confirmed, past the refund hold" },
    { label: "On hold", value: balance.on_hold, hint: "Recent — waits for the refund window" },
    { label: "In a payout", value: balance.in_payout, hint: "Waiting for approval or transfer" },
    { label: "Paid to you", value: balance.paid, hint: "Transferred" },
  ];
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {tiles.map((t) => (
        <div key={t.label} className="rounded-xl border bg-card p-4">
          <p className="text-muted-foreground text-xs font-medium">{t.label}</p>
          <p className="mt-1 text-xl font-semibold tabular-nums">{formatMoney(t.value)}</p>
          <p className="text-muted-foreground mt-1 text-xs">{t.hint}</p>
        </div>
      ))}
    </div>
  );
}

/** Shown when money is owed but cannot be paid yet (missing or unverified UPI ID). */
export function HeldNotice({ balance }: { balance: PayoutBalance }) {
  const owed = Math.max(0, balance.ready) + balance.on_hold;
  if (!balance.hold_reason || owed <= 0) return null;
  return (
    <div role="status" className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-100">
      <p>
        <strong>{formatMoney(owed)} is held for you</strong> — {balance.hold_reason}. It stays recorded as owed to you in the company account and is
        paid once your UPI ID is verified.
      </p>
      <Link href="/settings#payout-details" className="mt-1 inline-block font-medium underline">
        Add or check your UPI ID
      </Link>
    </div>
  );
}

export function EarningsSummaryCard({ balance }: { balance: PayoutBalance }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Wallet className="size-4" /> Your earnings
        </CardTitle>
        <CardDescription>Earned only after the customer&apos;s payment is confirmed by Razorpay. Refunds reverse it automatically.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-3">
        <HeldNotice balance={balance} />
        <EarningsTiles balance={balance} />
        <Link href="/earnings" className="text-primary w-fit text-sm hover:underline">
          See every entry and payout
        </Link>
      </CardContent>
    </Card>
  );
}
