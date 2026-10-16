import type { Metadata } from "next";
import { FlaskConical } from "lucide-react";
import { createAdminClient } from "@/lib/supabase/admin";
import { formatMoney } from "@/lib/domain/money";
import { isSupabaseConfigured } from "@/lib/env";

export const metadata: Metadata = { title: "Simulated payment link", robots: { index: false } };

/**
 * Stand-in for a customer payment page when PAYMENTS_MODE=simulated.
 * It never accepts payment details and never changes any record.
 */
export default async function SimulatedPaymentPage({ params }: PageProps<"/pay/simulated/[id]">) {
  const { id } = await params;
  let summary: { reference: string; amount: number; currency: string } | null = null;
  if (isSupabaseConfigured() && /^[0-9a-f-]{36}$/.test(id)) {
    const { data } = await createAdminClient()
      .from("payments")
      .select("reference, amount, currency, mode")
      .eq("id", id)
      .eq("mode", "simulated")
      .maybeSingle();
    summary = data ? { reference: data.reference, amount: data.amount, currency: data.currency } : null;
  }
  return (
    <main className="flex min-h-svh items-center justify-center bg-amber-50 p-6 dark:bg-amber-950/30">
      <div className="w-full max-w-md rounded-2xl border-2 border-dashed border-amber-400 bg-card p-8 text-center">
        <FlaskConical className="mx-auto mb-4 size-10 text-amber-600" />
        <p className="text-xs font-bold tracking-widest text-amber-700 uppercase">Simulated — no real money</p>
        <h1 className="mt-2 text-xl font-semibold">This is a test payment link</h1>
        {summary ? (
          <p className="mt-2 text-sm text-muted-foreground">
            {summary.reference} · {formatMoney(summary.amount, summary.currency)}
          </p>
        ) : (
          <p className="mt-2 text-sm text-muted-foreground">Payment link not found.</p>
        )}
        <p className="mt-4 text-sm text-muted-foreground">
          The portal is running without a payment provider. No card or UPI details are collected here. Staff can simulate the
          outcome from the payment page inside the portal.
        </p>
      </div>
    </main>
  );
}
