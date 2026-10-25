import { formatMoney } from "@/lib/domain/money";
import { formatDateTime } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import Link from "next/link";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ToneBadge } from "@/components/status-badges";

type Allocation = { role: string; amount: number; reason: string; created_at: string };
type Earning = {
  id: string;
  reference: string;
  beneficiary_role: string;
  kind: string;
  amount: number;
  beneficiary: { full_name: string } | null;
};
type Payout = {
  id: string;
  reference: string;
  status: string;
  external_reference: string | null;
  provider_payout_id: string | null;
  destination_label: string | null;
  paid_on: string | null;
  beneficiary: { full_name: string } | null;
};
type PayoutItem = { payout: Payout | null };

const ROLE_NAMES: Record<string, string> = {
  sales: "Sales",
  founder: "Founder",
  manager: "Manager",
  developer: "Developer",
  company: "Company reserve",
  tax: "GST",
};

/** Founder-only reconciliation view; the underlying payment and payout ledgers remain immutable. */
export async function PaymentMoneyTrail({ paymentId, projectId }: { paymentId: string; projectId: string }) {
  const supabase = await createClient();
  const [allocationsResult, earningsResult] = await Promise.all([
    supabase
      .from("payment_allocations")
      .select("role, amount, reason, created_at")
      .eq("payment_id", paymentId)
      .order("created_at"),
    supabase
      .from("earnings_ledger")
      .select(
        "id, reference, beneficiary_role, kind, amount, beneficiary:profiles!earnings_ledger_beneficiary_id_fkey(full_name)",
      )
      .eq("project_id", projectId)
      .order("created_at", { ascending: false }),
  ]);

  if (allocationsResult.error || earningsResult.error) {
    console.error("[payments] money trail query failed", {
      allocations: allocationsResult.error?.code,
      earnings: earningsResult.error?.code,
    });
    return null;
  }
  const allocations = (allocationsResult.data ?? []) as Allocation[];
  const earnings = (earningsResult.data ?? []) as unknown as Earning[];
  const payoutItemsResult = earnings.length
    ? await supabase
        .from("payout_items")
        .select(
          "payout:payouts(id, reference, status, external_reference, provider_payout_id, destination_label, paid_on, beneficiary:profiles!payouts_beneficiary_id_fkey(full_name))",
        )
        .in(
          "ledger_entry_id",
          earnings.map((entry) => entry.id),
        )
    : { data: [], error: null };
  if (payoutItemsResult.error) console.error("[payments] payout trail query failed", { code: payoutItemsResult.error.code });
  const payoutsByReference = new Map<string, Payout>();
  for (const { payout } of (payoutItemsResult.data ?? []) as unknown as PayoutItem[]) {
    if (payout) payoutsByReference.set(payout.reference, payout);
  }
  const payouts = [...payoutsByReference.values()];

  return (
    <Card>
      <CardHeader>
        <CardTitle>Money received &amp; distributed</CardTitle>
        <CardDescription>
          Verified payment split, staff earnings, and recorded staff transfers for this project. This financial history is
          retained for reconciliation.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-5">
        <section className="grid gap-2" aria-label="Payment allocation history">
          <h3 className="text-sm font-semibold">This payment’s allocation history</h3>
          {allocations.length === 0 ? (
            <p className="text-muted-foreground text-sm">No confirmed allocation has been recorded yet.</p>
          ) : (
            <ul className="divide-y rounded-xl border">
              {allocations.map((row, index) => (
                <li
                  key={`${row.created_at}-${row.role}-${index}`}
                  className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-sm"
                >
                  <span>
                    {ROLE_NAMES[row.role] ?? row.role}{" "}
                    <span className="text-muted-foreground">· {row.reason.replaceAll("_", " ")}</span>
                  </span>
                  <span className="font-semibold tabular-nums">{formatMoney(row.amount)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="grid gap-2" aria-label="Staff earnings">
          <h3 className="text-sm font-semibold">Staff earnings recorded</h3>
          {earnings.length === 0 ? (
            <p className="text-muted-foreground text-sm">
              No staff earnings are recorded for this project yet. Developer and manager shares are credited after project
              completion.
            </p>
          ) : (
            <ul className="divide-y rounded-xl border">
              {earnings.map((entry) => (
                <li key={entry.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-sm">
                  <span>
                    {entry.beneficiary?.full_name ?? ROLE_NAMES[entry.beneficiary_role] ?? entry.beneficiary_role}{" "}
                    <span className="text-muted-foreground">
                      · {entry.reference} · {entry.kind.replaceAll("_", " ")}
                    </span>
                  </span>
                  <span className="font-semibold tabular-nums">{formatMoney(entry.amount)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="grid gap-2" aria-label="Recorded staff transfers">
          <h3 className="text-sm font-semibold">Staff transfers</h3>
          {payoutItemsResult.error ? (
            <p className="text-muted-foreground text-sm">
              Transfer details could not be loaded. Check Staff payouts for the payout reference and status.
            </p>
          ) : payouts.length === 0 ? (
            <p className="text-muted-foreground text-sm">No staff transfer is linked to these project earnings yet.</p>
          ) : (
            <ul className="grid gap-2">
              {payouts.map((payout) => (
                <li key={payout.reference} className="grid gap-1 rounded-xl border p-3 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Link href={`/payouts/${payout.id}`} className="font-medium hover:underline">
                      {payout.beneficiary?.full_name ?? "Team member"} · {payout.reference}
                    </Link>
                    <ToneBadge
                      tone={
                        payout.status === "paid"
                          ? "success"
                          : ["failed", "reversed"].includes(payout.status)
                            ? "danger"
                            : "warning"
                      }
                    >
                      {payout.status.replaceAll("_", " ")}
                    </ToneBadge>
                  </div>
                  <p className="text-muted-foreground text-xs">
                    Destination: {payout.destination_label ?? "Not recorded"}
                    {payout.paid_on ? ` · Sent ${formatDateTime(payout.paid_on)}` : ""}
                    {payout.external_reference ? ` · Transfer ref ${payout.external_reference}` : ""}
                    {payout.provider_payout_id ? ` · Provider ref ${payout.provider_payout_id}` : ""}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </CardContent>
    </Card>
  );
}
