import type { Metadata } from "next";
import { getPayoutSettings } from "@/lib/queries/payouts";
import { PayoutRulesList } from "@/components/earnings/upi-required";
import Link from "next/link";
import { Wallet } from "lucide-react";
import { requireCapability } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { formatMoney } from "@/lib/domain/money";
import { LEDGER_KIND_LABELS, PAYOUT_STATUS_LABELS, payoutTone, type LedgerKind, type PayoutStatus } from "@/lib/domain/earnings";
import { formatDate } from "@/lib/format";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DbUpdateNotice, isMissingSchema } from "@/components/db-update-notice";
import { EmptyState, PageHeader } from "@/components/page-header";
import { ToneBadge } from "@/components/status-badges";
import { EarningsTiles, HeldNotice, loadMyBalance } from "@/components/earnings/earnings-summary";

export const metadata: Metadata = { title: "My earnings" };

interface EntryRow {
  id: string;
  reference: string;
  kind: LedgerKind;
  amount: number;
  base_amount: number;
  rate_percent: number | null;
  stage: string | null;
  payment_mode: "simulated" | "test" | "live" | null;
  note: string | null;
  created_at: string;
  project: { id: string; reference: string; title: string } | null;
}

interface PayoutRow {
  id: string;
  reference: string;
  amount: number;
  status: PayoutStatus;
  paid_on: string | null;
  created_at: string;
}

export default async function EarningsPage() {
  const user = await requireCapability("earnings.view");
  const supabase = await createClient();
  // Filter by the person explicitly: the founder's "view as" reads with founder rights.
  const [entries, payouts, balance, pending, payoutSettings] = await Promise.all([
    supabase
      .from("earnings_ledger")
      .select("id, reference, kind, amount, base_amount, rate_percent, stage, payment_mode, note, created_at, project:projects(id, reference, title)")
      .eq("beneficiary_id", user.id)
      .order("created_at", { ascending: false })
      .limit(200),
    supabase.from("payouts").select("id, reference, amount, status, paid_on, created_at").eq("beneficiary_id", user.id).order("created_at", { ascending: false }).limit(50),
    loadMyBalance(supabase, user.id),
    supabase.rpc("get_my_pending_shares"),
    getPayoutSettings(),
  ]);
  // Developer / manager shares that are credited when the project is completed.
  const pendingShares = (pending.data ?? []) as { project_id: string; reference: string; title: string; role: string; amount: number }[];

  if (entries.error && isMissingSchema(entries.error)) {
    return (
      <div className="grid gap-6">
        <PageHeader title="My earnings" />
        <DbUpdateNotice feature="Earnings" />
      </div>
    );
  }
  const rows = (entries.data ?? []) as unknown as EntryRow[];
  const payoutRows = (payouts.data ?? []) as unknown as PayoutRow[];

  return (
    <div className="grid gap-6">
      <PageHeader
        title="My earnings"
        description={
          user.role === "sales"
            ? "Your 30% commission on customer payments confirmed by Razorpay, at the rate frozen on each project. Refunds and disputes reverse it automatically."
            : user.role === "founder"
              ? "Your 30% founder share on confirmed payments for new projects, plus any Sales referral commission. Refunds and disputes adjust the record automatically."
            : user.role === "developer"
              ? "Your 25% share of confirmed customer payments on projects you build, credited as soon as the manager approves the finished website, and topped up when the final payment arrives. Refunds and disputes adjust it."
              : "Your 15% share of confirmed customer payments on projects you manage (plus any referral commission), credited as soon as the manager approves the finished website."
        }
      />
      {balance && <HeldNotice balance={balance} />}
      <details className="surface group rounded-2xl border p-4">
        <summary className="cursor-pointer list-none font-semibold marker:hidden">How you get paid · आपको पैसा कैसे मिलता है</summary>
        <div className="mt-3">
          <PayoutRulesList role={user.role} settings={payoutSettings} />
        </div>
      </details>
      {balance && <EarningsTiles balance={balance} />}
      {pendingShares.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Waiting for the manager&apos;s approval</CardTitle>
            <CardDescription>
              Your share of payments already confirmed on these projects. It is credited when the manager approves the finished website; refunds before then reduce it.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="divide-y text-sm">
              {pendingShares.map((p) => (
                <li key={`${p.project_id}-${p.role}`} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <Link href={`/projects/${p.project_id}`} className="text-primary hover:underline">
                    {p.reference} · {p.title}
                  </Link>
                  <span className="tabular-nums">
                    {p.role === "developer" ? "Developer share" : "Manager share"}: <strong>{formatMoney(Number(p.amount))}</strong>
                  </span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Entries</CardTitle>
          <CardDescription>A permanent record. Corrections appear as new lines, never as edits.</CardDescription>
        </CardHeader>
        <CardContent>
          {rows.length === 0 ? (
            <EmptyState icon={Wallet} title="Nothing yet" description="Entries appear here when a customer payment on your project is confirmed." />
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>What</TableHead>
                    <TableHead>Project</TableHead>
                    <TableHead className="text-right">Amount</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell className="whitespace-nowrap">{formatDate(r.created_at)}</TableCell>
                      <TableCell>
                        <div className="flex flex-wrap items-center gap-2">
                          {LEDGER_KIND_LABELS[r.kind] ?? r.kind}
                          {r.payment_mode === "simulated" && <ToneBadge tone="warning">Simulated</ToneBadge>}
                        </div>
                        <p className="text-muted-foreground text-xs">
                          {r.rate_percent != null && r.base_amount > 0 ? `${Number(r.rate_percent)}% of ${formatMoney(r.base_amount)}` : null}
                          {r.rate_percent != null && r.base_amount > 0 && r.note ? " · " : null}
                          {r.note}
                        </p>
                      </TableCell>
                      <TableCell>
                        {r.project ? (
                          <Link href={`/projects/${r.project.id}`} className="text-primary hover:underline">
                            {r.project.reference}
                          </Link>
                        ) : (
                          "—"
                        )}
                      </TableCell>
                      <TableCell className={`text-right font-medium tabular-nums ${r.amount < 0 ? "text-red-600 dark:text-red-400" : ""}`}>
                        {formatMoney(r.amount)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Payouts</CardTitle>
          <CardDescription>Prepared by a manager or the founder, reviewed by a manager or the founder, then transferred by the founder.</CardDescription>
        </CardHeader>
        <CardContent>
          {payoutRows.length === 0 ? (
            <p className="text-muted-foreground text-sm">No payouts yet.</p>
          ) : (
            <ul className="divide-y">
              {payoutRows.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                  <div>
                    <p className="font-medium">{p.reference}</p>
                    <p className="text-muted-foreground text-xs">
                      {p.paid_on ? `Sent ${formatDate(p.paid_on)}` : `Prepared ${formatDate(p.created_at)}`}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <ToneBadge tone={payoutTone(p.status)}>{PAYOUT_STATUS_LABELS[p.status] ?? p.status}</ToneBadge>
                    <span className="font-semibold tabular-nums">{formatMoney(p.amount)}</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
