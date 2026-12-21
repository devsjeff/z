import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireCapability } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { can } from "@/lib/domain/roles";
import { formatMoney } from "@/lib/domain/money";
import { LEDGER_KIND_LABELS, PAYOUT_STATUS_LABELS, payoutActions, payoutTone, type LedgerKind, type PayoutStatus } from "@/lib/domain/earnings";
import { formatDate, formatDateTime } from "@/lib/format";
import { isRazorpayXEnabled } from "@/lib/payouts/razorpayx";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DetailRow, PageHeader } from "@/components/page-header";
import { ToneBadge } from "@/components/status-badges";
import {
  ClosePayoutButton,
  FounderPayoutHoldButton,
  ProviderPayoutButtons,
  RecordManualPayoutButton,
  ReviewPayoutButtons,
} from "../payout-controls";

export const metadata: Metadata = { title: "Payout" };

interface PayoutDetail {
  id: string;
  reference: string;
  beneficiary_id: string;
  amount: number;
  status: PayoutStatus;
  method: "manual" | "razorpayx";
  note: string | null;
  external_reference: string | null;
  provider_payout_id: string | null;
  destination_label: string | null;
  destination_version:string|null;
  provider_utr:string|null;
  automatic: boolean;
  needs_reconciliation: boolean;
  reconciliation_note: string | null;
  paid_on: string | null;
  closed_reason: string | null;
  founder_hold: boolean;
  founder_hold_reason: string | null;
  approved_at: string | null;
  created_at: string;
  beneficiary: { full_name: string } | null;
  requester: { full_name: string } | null;
  approver: { full_name: string } | null;
}

interface ItemRow {
  id: string;
  amount: number;
  released_at: string | null;
  entry: {
    kind: LedgerKind;
    note: string | null;
    created_at: string;
    payment_mode: string | null;
    project: { id: string; reference: string; title: string } | null;
  } | null;
}

export default async function PayoutPage({ params }: PageProps<"/payouts/[id]">) {
  const { id } = await params;
  const user = await requireCapability("payouts.manage");
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const supabase = await createClient();
  const { data } = await supabase
    .from("payouts")
    .select(
      "*, beneficiary:profiles!payouts_beneficiary_id_fkey(full_name), requester:profiles!payouts_requested_by_fkey(full_name), approver:profiles!payouts_approved_by_fkey(full_name)",
    )
    .eq("id", id)
    .maybeSingle();
  const payout = data as unknown as PayoutDetail | null;
  if (!payout) notFound();

  const isFounder = can(user.role, "payouts.approve");
  const canReview = can(user.role, "payouts.review");
  const [items, account] = await Promise.all([
    supabase
      .from("payout_items")
      .select("id, amount, released_at, entry:earnings_ledger(kind, note, created_at, payment_mode, project:projects(id, reference, title))")
      .eq("payout_id", id)
      .order("created_at"),
    isFounder
      ? supabase.from("payout_accounts").select("razorpayx_fund_account_id, status, upi_id, destination_version").eq("profile_id", payout.beneficiary_id).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);
  const itemRows = (items.data ?? []) as unknown as ItemRow[];
  const acts = payoutActions(payout.status, payout.method);
  const providerOn = isRazorpayXEnabled();
  const fundAccount = account.data as { destination_version:string; razorpayx_fund_account_id: string | null; status: string; upi_id: string | null } | null;
  const simulated = itemRows.some((i) => i.entry?.payment_mode === "simulated" || i.entry?.payment_mode === "test");
  const beforeTransfer = acts.review || acts.recordManual;
  const matched = Boolean(payout.destination_version && payout.destination_version===fundAccount?.destination_version && fundAccount.status==="verified");
  const canSend = matched && !payout.founder_hold && !simulated && !items.error && itemRows.length>0;

  return (
    <div className="grid max-w-4xl gap-6">
      <PageHeader
        back={{ href: "/payouts", label: "Staff payouts" }}
        title={`${payout.reference} · ${payout.beneficiary?.full_name ?? ""}`}
        description={<ToneBadge tone={payoutTone(payout.status)}>{PAYOUT_STATUS_LABELS[payout.status]}</ToneBadge>}
      />
      {simulated && (
        <p className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200">
          Some entries come from test or simulated payments (no real money was collected). Do not transfer real money for them.
        </p>
      )}
      <Card>
        <CardHeader>
          <CardTitle className="text-2xl tabular-nums">{formatMoney(payout.amount)}</CardTitle>
          <CardDescription>{payout.method === "razorpayx" ? "Sent through RazorpayX" : "Manual bank/UPI transfer"}</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          <dl className="grid gap-3">
            <DetailRow label="Prepared">{`${formatDateTime(payout.created_at)} by ${payout.requester?.full_name ?? "the automatic payout job"}`}</DetailRow>
            {payout.approved_at && <DetailRow label="Approved">{`${formatDateTime(payout.approved_at)} by ${payout.approver?.full_name ?? "—"}`}</DetailRow>}
            {payout.founder_hold && <DetailRow label="Founder hold">{payout.founder_hold_reason ?? "Held by the founder. Only the founder can release it."}</DetailRow>}
            {payout.paid_on && <DetailRow label="Sent on">{formatDate(payout.paid_on)}</DetailRow>}
            {payout.external_reference && <DetailRow label="Transfer reference">{payout.external_reference}</DetailRow>}
            {payout.provider_payout_id && <DetailRow label="RazorpayX payout">{payout.provider_payout_id}</DetailRow>}
            {payout.provider_utr && <DetailRow label="Bank reference">{payout.provider_utr}</DetailRow>}
            <DetailRow label="Payout destination">
              {isFounder && matched && beforeTransfer && fundAccount?.upi_id ? fundAccount.upi_id : payout.destination_label ?? "—"}
              {isFounder && beforeTransfer && !matched && " (unverified or changed since preparation, cancel and prepare again)"}
            </DetailRow>
            {payout.automatic && <DetailRow label="Created">Automatically (verified UPI, past the refund hold)</DetailRow>}
            {payout.needs_reconciliation && (
              <DetailRow label="Needs a status check">{payout.reconciliation_note ?? "Outcome unknown — check before doing anything else."}</DetailRow>
            )}
            {payout.note && <DetailRow label="Note">{payout.note}</DetailRow>}
            {payout.closed_reason && <DetailRow label="Reason">{payout.closed_reason}</DetailRow>}
          </dl>
          {isFounder || canReview ? (
            <div className="flex flex-wrap gap-2">
              {canReview && (payout.beneficiary_id !== user.id || isFounder) && acts.review && !payout.founder_hold && <ReviewPayoutButtons payoutId={payout.id} />}
              {isFounder && ["pending_review", "approved"].includes(payout.status) && <FounderPayoutHoldButton payoutId={payout.id} held={payout.founder_hold} />}
              {isFounder && acts.recordManual && canSend && <RecordManualPayoutButton payoutId={payout.id} amount={payout.amount} />}
              {isFounder && providerOn && (acts.sendProvider || acts.checkProvider) && !payout.founder_hold && (
                <ProviderPayoutButtons amount={payout.amount} destination={payout.destination_label} name={payout.beneficiary?.full_name} payoutId={payout.id} canSend={acts.sendProvider && canSend && Boolean(fundAccount?.razorpayx_fund_account_id) && fundAccount?.status === "verified"} canCheck={acts.checkProvider} />
              )}
              {isFounder && acts.cancel && <ClosePayoutButton payoutId={payout.id} status="cancelled" />}
              {isFounder && acts.dispute && <ClosePayoutButton payoutId={payout.id} status="disputed" />}
              {isFounder && acts.resolveDispute && <ClosePayoutButton payoutId={payout.id} status="paid" />}
              {isFounder && acts.reverse && <ClosePayoutButton payoutId={payout.id} status="reversed" />}
            </div>
          ) : (
            payout.status === "pending_review" && <p className="text-muted-foreground text-sm">Waiting for a manager or founder to review.</p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Entries in this payout</CardTitle>
          <CardDescription>Released entries went back to the balance when the payout was cancelled, failed or reversed.</CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Entry</TableHead>
                <TableHead>Project</TableHead>
                <TableHead className="text-right">Amount</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {itemRows.map((i) => (
                <TableRow key={i.id} className={i.released_at ? "opacity-60" : ""}>
                  <TableCell>
                    <p>
                      {i.entry ? LEDGER_KIND_LABELS[i.entry.kind] : "—"}
                      {i.released_at && " (released)"}
                    </p>
                    <p className="text-muted-foreground text-xs">
                      {i.entry ? formatDate(i.entry.created_at) : ""} {i.entry?.note ? `· ${i.entry.note}` : ""}
                    </p>
                  </TableCell>
                  <TableCell>
                    {i.entry?.project ? (
                      <Link href={`/projects/${i.entry.project.id}`} className="text-primary hover:underline">
                        {i.entry.project.reference}
                      </Link>
                    ) : (
                      "—"
                    )}
                  </TableCell>
                  <TableCell className={`text-right tabular-nums ${i.amount < 0 ? "text-red-600 dark:text-red-400" : ""}`}>{formatMoney(i.amount)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

    </div>
  );
}
