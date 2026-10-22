import type { Metadata } from "next";
import Link from "next/link";
import { HandCoins } from "lucide-react";
import { requireCapability } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { can, ROLE_LABELS, isRole } from "@/lib/domain/roles";
import { formatMoney } from "@/lib/domain/money";
import {
  isPayoutStatus,
  parseDeveloperCompensation,
  PAYOUT_STATUS_LABELS,
  PAYOUT_STATUSES,
  payoutTone,
  toBalance,
  type PayoutStatus,
} from "@/lib/domain/earnings";
import { formatDate } from "@/lib/format";
import { getServerEnv } from "@/lib/env";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DbUpdateNotice, isMissingSchema } from "@/components/db-update-notice";
import { EmptyState, PageHeader, StatCard } from "@/components/page-header";
import { ToneBadge } from "@/components/status-badges";
import { readParam } from "@/components/pagination";
import { PayoutRulesForm, PreparePayoutButton } from "./payout-controls";

export const metadata: Metadata = { title: "Staff payouts" };

interface PayoutRow {
  id: string;
  reference: string;
  amount: number;
  status: PayoutStatus;
  method: "manual" | "razorpayx";
  created_at: string;
  paid_on: string | null;
  beneficiary: { full_name: string } | null;
}

export default async function PayoutsPage({ searchParams }: PageProps<"/payouts">) {
  const user = await requireCapability("payouts.manage");
  const isFounder = can(user.role, "payouts.approve");
  const status = readParam((await searchParams).status);
  const supabase = await createClient();

  let list = supabase
    .from("payouts")
    .select("id, reference, amount, status, method, created_at, paid_on, beneficiary:profiles!payouts_beneficiary_id_fkey(full_name)")
    .order("created_at", { ascending: false })
    .limit(100);
  if (isPayoutStatus(status)) list = list.eq("status", status);
  const [balances, payouts, settings] = await Promise.all([
    supabase.rpc("get_payout_balances"),
    list,
    supabase.from("app_settings").select("key, value").in("key", ["payout_hold_days", "developer_compensation"]),
  ]);

  if (balances.error && isMissingSchema(balances.error)) {
    return (
      <div className="grid gap-6">
        <PageHeader title="Staff payouts" />
        <DbUpdateNotice feature="Staff payouts" />
      </div>
    );
  }
  const people = ((balances.data ?? []) as Record<string, unknown>[]).map(toBalance);
  const rows = (payouts.data ?? []) as unknown as PayoutRow[];
  const map = Object.fromEntries((settings.data ?? []).map((s) => [s.key, s.value]));
  const holdDays = Number(map.payout_hold_days ?? 7);
  const developer = parseDeveloperCompensation(map.developer_compensation);
  const env = getServerEnv();
  const waiting = rows.filter((r) => r.status === "pending_review").length;

  return (
    <div className="grid gap-6">
      <PageHeader
        title="Staff payouts"
        description="Commission and delivery pay come from the earnings ledger, which is written only when Razorpay confirms a customer payment. Managers prepare payouts; only the founder approves and records them."
      />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Ready to pay" value={formatMoney(people.reduce((s, p) => s + Math.max(0, p.ready), 0))} hint={`After a ${holdDays}-day refund hold`} />
        <StatCard label="On hold" value={formatMoney(people.reduce((s, p) => s + p.on_hold, 0))} />
        <StatCard label="Waiting for approval" value={waiting} href="/payouts?status=pending_review" tone={waiting ? "warning" : "default"} />
        <StatCard label="Paid out" value={formatMoney(people.reduce((s, p) => s + p.paid, 0))} />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Balances</CardTitle>
          <CardDescription>
            Negative &quot;ready&quot; means a refund arrived after the money was paid out; it is taken from the next payout.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {people.length === 0 ? (
            <EmptyState icon={HandCoins} title="No earnings yet" description="Earnings appear when a referred customer's payment is confirmed." />
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Person</TableHead>
                    <TableHead className="text-right">Ready</TableHead>
                    <TableHead className="text-right">On hold</TableHead>
                    <TableHead className="text-right">In a payout</TableHead>
                    <TableHead className="text-right">Paid</TableHead>
                    <TableHead />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {people.map((p) => (
                    <TableRow key={p.beneficiary_id}>
                      <TableCell>
                        <p className="font-medium">{p.full_name}</p>
                        <p className="text-muted-foreground text-xs">{isRole(p.role) ? ROLE_LABELS[p.role] : p.role}</p>
                      </TableCell>
                      <TableCell className={`text-right tabular-nums ${p.ready < 0 ? "text-red-600 dark:text-red-400" : ""}`}>{formatMoney(p.ready)}</TableCell>
                      <TableCell className="text-right tabular-nums">{formatMoney(p.on_hold)}</TableCell>
                      <TableCell className="text-right tabular-nums">{formatMoney(p.in_payout)}</TableCell>
                      <TableCell className="text-right tabular-nums">{formatMoney(p.paid)}</TableCell>
                      <TableCell className="text-right">
                        {p.ready > 0 && p.in_payout === 0 && (p.beneficiary_id !== user.id || isFounder) && (
                          <PreparePayoutButton beneficiaryId={p.beneficiary_id} name={p.full_name} amount={p.ready} />
                        )}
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
          <div className="flex flex-wrap gap-2 pt-1 text-sm">
            <Link href="/payouts" className={!isPayoutStatus(status) ? "text-primary font-semibold" : "text-muted-foreground hover:underline"}>
              All
            </Link>
            {PAYOUT_STATUSES.map((s) => (
              <Link key={s} href={`/payouts?status=${s}`} className={status === s ? "text-primary font-semibold" : "text-muted-foreground hover:underline"}>
                {PAYOUT_STATUS_LABELS[s]}
              </Link>
            ))}
          </div>
        </CardHeader>
        <CardContent>
          {rows.length === 0 ? (
            <p className="text-muted-foreground text-sm">No payouts here.</p>
          ) : (
            <ul className="divide-y">
              {rows.map((r) => (
                <li key={r.id}>
                  <Link href={`/payouts/${r.id}`} className="hover:bg-muted/40 flex flex-wrap items-center justify-between gap-2 rounded-lg px-2 py-3 text-sm">
                    <div>
                      <p className="font-medium">
                        {r.reference} · {r.beneficiary?.full_name ?? "—"}
                      </p>
                      <p className="text-muted-foreground text-xs">
                        {r.paid_on ? `Sent ${formatDate(r.paid_on)}` : `Prepared ${formatDate(r.created_at)}`} · {r.method === "razorpayx" ? "RazorpayX" : "Manual transfer"}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <ToneBadge tone={payoutTone(r.status)}>{PAYOUT_STATUS_LABELS[r.status]}</ToneBadge>
                      <span className="font-semibold tabular-nums">{formatMoney(r.amount)}</span>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {isFounder && (
        <Card>
          <CardHeader>
            <CardTitle>Payout rules</CardTitle>
            <CardDescription>
              Sales commission uses the rate frozen on each project (Settings → commission). Payout method:{" "}
              {env.payoutsMode === "razorpayx" ? "RazorpayX enabled (PAYOUTS_MODE=razorpayx)" : "manual bank/UPI transfer (default)"}.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <PayoutRulesForm holdDays={holdDays} developer={developer} />
          </CardContent>
        </Card>
      )}
    </div>
  );
}
