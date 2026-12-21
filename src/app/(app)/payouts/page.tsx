import type { Metadata } from "next";
import Link from "next/link";
import { StaffPayLog } from "./staff-pay-log";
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
import { DESTINATION_STATUS_LABELS, destinationTone, type DestinationStatus } from "@/lib/domain/upi";
import { formatDate, formatDateTime } from "@/lib/format";
import { getServerEnv } from "@/lib/env";
import { isRazorpayXEnabled } from "@/lib/payouts/razorpayx";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DbUpdateNotice, isMissingSchema } from "@/components/db-update-notice";
import { EmptyState, PageHeader, StatCard } from "@/components/page-header";
import { ToneBadge } from "@/components/status-badges";
import { readParam } from "@/components/pagination";
import { DestinationReviewButtons, PauseToggle, PayoutRulesForm, PreparePayoutButton, RunPayoutsNowButton } from "./payout-controls";

export const metadata: Metadata = { title: "Staff payouts" };

interface PayoutRow {
  id: string;
  reference: string;
  amount: number;
  status: PayoutStatus;
  method: "manual" | "razorpayx";
  automatic: boolean;
  needs_reconciliation: boolean;
  closed_reason: string | null;
  founder_hold: boolean;
  founder_hold_reason: string | null;
  created_at: string;
  paid_on: string | null;
  beneficiary: { full_name: string } | null;
}

interface Summary {
  collected: number;
  collected_non_live: number;
  allocated: Partial<Record<"sales" | "developer" | "manager" | "founder" | "company" | "tax", number>>;
  pending_completion: Partial<Record<"developer" | "manager", number>>;
  unclaimed: Partial<Record<"sales" | "developer" | "manager" | "founder", number>>;
  staff_earned: number;
  staff_paid: number;
  staff_in_payout: number;
  payouts: { pending: number; paid: number; failed: number; disputed: number; needs_reconciliation: number };
  reversals: number;
  automatic: boolean;
  paused: boolean;
}

interface DestinationRow {
  destination_version:string;
  validation_id:string|null;
  profile_id: string;
  upi_id: string | null;
  account_name: string | null;
  status: Exclude<DestinationStatus, "missing">;
  validated_name: string | null;
  razorpayx_fund_account_id: string | null;
  updated_at: string;
  cooling_off_until: string | null;
  person: { full_name: string; role: string } | null;
}

export default async function PayoutsPage({ searchParams }: PageProps<"/payouts">) {
  const user = await requireCapability("payouts.manage");
  const isFounder = can(user.role, "payouts.approve");
  const params=await searchParams;
  const status = readParam(params.status);
  const earnings=readParam(params.log)==="earnings";
  const logPage=Math.max(1, Math.min(1000000,Number.parseInt(readParam(params.logPage)??"1",10)||1));
  const supabase = await createClient();

  let list = supabase
    .from("payouts")
    .select("id, reference, amount, status, method, automatic, needs_reconciliation, closed_reason, founder_hold, founder_hold_reason, created_at, paid_on, beneficiary:profiles!payouts_beneficiary_id_fkey(full_name)")
    .order("created_at", { ascending: false })
    .limit(100);
  if (isPayoutStatus(status)) list = list.eq("status", status);
  const [balances, payouts, settings, summary, destinations, activity] = await Promise.all([
    supabase.rpc("get_payout_balances"),
    list,
    supabase.from("app_settings").select("key, value").in("key", ["payout_hold_days", "developer_compensation", "payouts_automatic", "payout_upi_cooling_hours", "payout_min_amount"]),
    isFounder ? supabase.rpc("get_commission_summary") : Promise.resolve({ data: null, error: null }),
    isFounder
      ? supabase
          .from("payout_accounts")
          .select("profile_id, destination_version, validation_id, upi_id, account_name, status, validated_name, razorpayx_fund_account_id, updated_at, cooling_off_until, person:profiles!payout_accounts_profile_id_fkey(full_name, role)")
          .not("upi_id", "is", null)
          .order("updated_at", { ascending: false })
      : Promise.resolve({ data: null, error: null }),
    supabase.rpc("get_staff_pay_log", { p_earnings: earnings, p_offset: (logPage - 1) * 25 }),
  ]);

  if ((balances.error && isMissingSchema(balances.error)) || (destinations.error && isMissingSchema(destinations.error)) || (activity.error && isMissingSchema(activity.error))) {
    return (
      <div className="grid gap-6">
        <PageHeader title="Staff payouts" />
        <DbUpdateNotice feature="Staff payouts" />
      </div>
    );
  }
  if (balances.error || payouts.error || settings.error || summary.error || destinations.error) throw new Error("Could not load payout data.");
  const people = ((balances.data ?? []) as Record<string, unknown>[]).map((row) => ({
    ...toBalance(row),
    hold_reason: (row.hold_reason as string | null) ?? null,
    destination_status: ((row.destination_status as DestinationStatus | null) ?? "missing") as DestinationStatus,
  }));
  const rows = (payouts.data ?? []) as unknown as PayoutRow[];
  const map = Object.fromEntries((settings.data ?? []).map((s) => [s.key, s.value]));
  const holdDays = Number(map.payout_hold_days ?? 7);
  const developer = parseDeveloperCompensation(map.developer_compensation);
  const env = getServerEnv();
  const providerOn = isRazorpayXEnabled();
  const sum = summary.data as Summary | null;
  const held = people.filter((p) => p.hold_reason && p.ready + p.on_hold > 0);
  const heldTotal = held.reduce((s, p) => s + Math.max(0,p.ready+p.on_hold), 0);
  const dests = (destinations.data ?? []) as unknown as DestinationRow[];
  const toReview = dests.filter((d) => d.status === "unverified" || d.status === "pending_approval");
  const waiting = rows.filter((r) => r.status === "pending_review").length;
  const problems = rows.filter((r) => r.needs_reconciliation || r.status === "failed" || r.status === "reversed" || r.status === "disputed");

  return (
    <div className="grid gap-6">
      <PageHeader
        title="Staff payouts"
        description="Confirmed, tax-exclusive payments follow the project’s saved terms. Referred projects use Sales 30%, founder 30%, manager 15%, developer 25%; new organic projects assign the unused Sales share to the founder. Refunds and disputes adjust the ledger."
        actions={
          isFounder && (
            <div className="flex flex-wrap gap-2">
              {providerOn && sum?.automatic && !sum.paused && <RunPayoutsNowButton />}
              {sum && <PauseToggle paused={sum.paused} />}
            </div>
          )
        }
      />

      {sum?.paused && (
        <p role="status" className="rounded-xl border border-red-300 bg-red-50 p-3 text-sm text-red-900 dark:border-red-800 dark:bg-red-950 dark:text-red-100">
          Payouts are paused. No RazorpayX transfer starts until you resume. Customer payments continue normally.
        </p>
      )}

      <StaffPayLog earnings={earnings} page={logPage} rows={activity.error ? null : activity.data} held={heldTotal} />

      {sum && (
        <section className="grid gap-3">
          <h2 className="text-muted-foreground text-sm font-semibold">Where the money went (confirmed customer payments)</h2>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
            <StatCard label="Confirmed client payments" value={formatMoney(sum.collected)} hint={sum.collected_non_live ? `${formatMoney(sum.collected_non_live)} in test or demo payments excluded` : "Net of refunds"} />
            <StatCard label="Sales commissions (30%)" value={formatMoney(sum.allocated.sales ?? 0)} hint="Only projects attributed to a referring Sales member" />
            <StatCard
              label="Developer shares (25%)"
              value={formatMoney(sum.allocated.developer ?? 0)}
              hint={sum.pending_completion.developer ? `${formatMoney(sum.pending_completion.developer)} waiting for website approval` : undefined}
            />
            <StatCard
              label="Manager shares (15%)"
              value={formatMoney(sum.allocated.manager ?? 0)}
              hint={sum.pending_completion.manager ? `${formatMoney(sum.pending_completion.manager)} waiting for website approval` : undefined}
            />
            <StatCard
              label="Founder share (30% referred / 60% organic)"
              value={formatMoney(sum.allocated.founder ?? 0)}
              hint="Recorded to the founder assigned when the project was created"
            />
            <StatCard
              label="Company reserve"
              value={formatMoney((sum.allocated.company ?? 0) + (sum.unclaimed.sales ?? 0) + (sum.unclaimed.developer ?? 0) + (sum.unclaimed.manager ?? 0) + (sum.unclaimed.founder ?? 0))}
              hint="Unattributed Sales share and any role share without an assigned beneficiary"
            />
            <StatCard label="GST collected (not income)" value={formatMoney(sum.allocated.tax ?? 0)} />
            <StatCard label="Held for account checks" value={formatMoney(heldTotal)} tone={heldTotal ? "warning" : "default"} hint="Owed to staff, kept in the company account" />
            <StatCard label="Refund / dispute reversals" value={formatMoney(sum.reversals)} />
            <StatCard label="Paid out to staff" value={formatMoney(sum.staff_paid)} hint={`${sum.payouts.paid} payout(s)`} />
            <StatCard label="In progress" value={formatMoney(sum.staff_in_payout)} hint={`${sum.payouts.pending} pending`} />
            <StatCard label="Failed / reversed" value={sum.payouts.failed} tone={sum.payouts.failed ? "danger" : "default"} href="/payouts?status=failed" />
            <StatCard label="Need a status check" value={sum.payouts.needs_reconciliation} tone={sum.payouts.needs_reconciliation ? "danger" : "default"} />
          </div>
          <p className="text-muted-foreground text-xs">
            Available RazorpayX balance is not read by the portal — check it in the RazorpayX dashboard before large payouts. Mode:{" "}
            {providerOn ? (sum.automatic ? "RazorpayX, reviewed requests processed once a day" : "RazorpayX, reviewed before transfer") : `manual transfers (PAYOUTS_MODE=${env.payoutsMode})`}.
          </p>
        </section>
      )}

      {isFounder && (
        <Card id="destinations">
          <CardHeader>
            <CardTitle>UPI IDs to verify ({toReview.length})</CardTitle>
            <CardDescription>
              Money stays in the founder-controlled account until the destination is verified. A correct format does not prove the UPI ID exists or belongs to the person.{" "}
              {providerOn ? "Validate it with RazorpayX and compare the registered name," : "Ask for an INR 1 test transfer or check the name in your UPI app,"} then
              approve. Changed UPI IDs also wait for the cooling-off period.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {toReview.length === 0 ? (
              <p className="text-muted-foreground text-sm">Nothing to verify.</p>
            ) : (
              <ul className="divide-y">
                {toReview.map((d) => (
                  <li key={d.profile_id} className="grid gap-2 py-3 text-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-medium">
                          {d.person?.full_name ?? "—"} <span className="text-muted-foreground">· {d.person && isRole(d.person.role) ? ROLE_LABELS[d.person.role] : ""}</span>
                        </p>
                        <p className="font-mono">{d.upi_id}</p>
                        <p className="text-muted-foreground text-xs">
                          Name given: {d.account_name ?? "—"}
                          {d.validated_name ? ` · RazorpayX name: ${d.validated_name}` : ""} · updated {formatDateTime(d.updated_at)}
                          {d.cooling_off_until && new Date(d.cooling_off_until) > new Date() ? ` · cooling-off until ${formatDateTime(d.cooling_off_until)}` : ""}
                        </p>
                      </div>
                      <ToneBadge tone={destinationTone(d.status)}>{DESTINATION_STATUS_LABELS[d.status]}</ToneBadge>
                    </div>
                    {d.profile_id === user.id ? (
                      <p className="text-muted-foreground text-xs">Your own UPI ID must be verified by another founder.</p>
                    ) : (
                      <DestinationReviewButtons profileId={d.profile_id} version={d.destination_version} canApprove={d.status==="pending_approval" || (!providerOn && !d.validation_id)} name={d.person?.full_name ?? "this person"} upi={d.upi_id ?? ""} canValidate={providerOn && d.status === "unverified"} />
                    )}
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Balances</CardTitle>
          <CardDescription>
            Negative &quot;ready&quot; means a refund arrived after the money was paid out; it is taken from the next payout. Held money is never moved
            to anyone else or marked paid.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {people.length === 0 ? (
            <EmptyState icon={HandCoins} title="No earnings yet" description="Earnings appear when a customer's payment is confirmed." />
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
                    <TableHead>Status</TableHead>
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
                      <TableCell className="text-xs">
                        {p.hold_reason ? <ToneBadge tone="warning">Held: {p.hold_reason}</ToneBadge> : <ToneBadge tone="success">Payable</ToneBadge>}
                      </TableCell>
                      <TableCell className="text-right">
                        {p.ready > 0 && p.in_payout === 0 && !p.hold_reason && (p.beneficiary_id !== user.id || isFounder) && (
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

      {problems.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Payout problems</CardTitle>
            <CardDescription>Failed, reversed or disputed payouts, and transfers whose outcome must be checked before anything else is done.</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="divide-y">
              {problems.map((r) => (
                <li key={r.id}>
                  <Link href={`/payouts/${r.id}`} className="hover:bg-muted/40 flex flex-wrap items-center justify-between gap-2 rounded-lg px-2 py-3 text-sm">
                    <span>
                      {r.reference} · {r.beneficiary?.full_name ?? "—"} {r.closed_reason ? `· ${r.closed_reason}` : ""}
                    </span>
                    <ToneBadge tone={r.needs_reconciliation ? "danger" : payoutTone(r.status)}>
                      {r.needs_reconciliation ? "Needs a status check" : PAYOUT_STATUS_LABELS[r.status]}
                    </ToneBadge>
                  </Link>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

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
                        {r.automatic ? " · automatic" : ""}{r.founder_hold ? " · founder hold" : ""}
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

      {waiting > 0 && !isFounder && <p className="text-muted-foreground text-sm">{waiting} payout(s) are waiting for manager or founder review.</p>}

      {isFounder && (
        <Card>
          <CardHeader>
            <CardTitle>Payout rules</CardTitle>
            <CardDescription>
              Refund hold, UPI cooling-off, automatic payouts and the older developer rule. Commission percentages are fixed on each project when it
              is created.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <PayoutRulesForm
              holdDays={holdDays}
              developer={developer}
              automatic={map.payouts_automatic === true}
              coolingHours={Number(map.payout_upi_cooling_hours ?? 24)}
              minAmount={Number(map.payout_min_amount ?? 10000)}
            />
          </CardContent>
        </Card>
      )}
    </div>
  );
}
