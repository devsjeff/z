import Link from "next/link";
import { ArrowUpRight, Landmark } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ToneBadge } from "@/components/status-badges";
import { LEDGER_KIND_LABELS, PAYOUT_STATUS_LABELS, payoutTone, type LedgerKind, type PayoutStatus } from "@/lib/domain/earnings";
import { formatMoney } from "@/lib/domain/money";
import { formatDate } from "@/lib/format";
import { ROLE_LABELS, type Role } from "@/lib/domain/roles";

interface PayRow {
  id: string;
  full_name: string;
  staff_role: Role;
  reference: string;
  amount: number;
  kind?: LedgerKind;
  kinds?: LedgerKind[];
  status: PayoutStatus | null;
  method: "manual" | "razorpayx" | null;
  occurred_at: string;
  paid_on: string | null;
  payout_id: string | null;
  transfer_ref: string | null;
  destination_label: string | null;
  needs_reconciliation: boolean;
  founder_hold: boolean;
  hold_reason?: string | null;
  non_live?: boolean;
}

const time = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
});

function outcome(row: PayRow) {
  if (row.non_live) return "Contains test entries";
  if (row.needs_reconciliation) return "Check with RazorpayX";
  if (row.founder_hold && (row.status === "pending_review" || row.status === "approved")) return "Founder hold";
  if (!row.status) return row.hold_reason ? "Held · " + row.hold_reason : "Ledger only";
  if (row.status === "paid") return row.method === "manual" ? "Recorded manually" : "Credit confirmed";
  if (row.status === "failed" || row.status === "reversed") return PAYOUT_STATUS_LABELS[row.status] + " · owed again";
  return PAYOUT_STATUS_LABELS[row.status];
}

export function StaffPayLog({
  rows,
  earnings,
  page,
  held,
}: {
  rows: PayRow[] | null;
  earnings: boolean;
  page: number;
  held: number;
}) {
  const href = (ledger: boolean, n = 1) => `/payouts?log=${ledger ? "earnings" : "transfers"}&logPage=${n}#pay-log`;
  return (
    <Card id="pay-log" className="scroll-mt-20 overflow-hidden">
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="grid gap-2">
            <CardTitle>Staff pay &amp; commissions · Last 30 days</CardTitle>
            <CardDescription>Today and the previous 29 days in India. Each transfer can cover several earnings.</CardDescription>
          </div>
          <div className="bg-muted flex items-center gap-3 rounded-xl px-4 py-2">
            <Landmark aria-hidden className="size-5" />
            <div>
              <p className="text-xs">Currently held for UPI or access checks</p>
              <strong className="tabular-nums">{formatMoney(held)}</strong>
            </div>
          </div>
        </div>
        <p className="text-muted-foreground text-sm">
          Held earnings stay in the founder-controlled business account and remain owed to staff. The portal does not read the
          bank balance.
        </p>
        <nav aria-label="Pay history" className="mt-3 flex gap-2">
          {[false, true].map((ledger) => (
            <Link
              key={String(ledger)}
              href={href(ledger)}
              aria-current={ledger === earnings ? "page" : undefined}
              className="aria-[current=page]:bg-primary aria-[current=page]:text-primary-foreground rounded-full border px-4 py-2 text-sm font-medium"
            >
              {ledger ? "Earnings ledger" : "Transfers"}
            </Link>
          ))}
        </nav>
      </CardHeader>
      <CardContent>
        <p className="text-muted-foreground mb-2 text-xs">
          {earnings
            ? "By date earned, with the current payout status. A ledger credit alone does not confirm a bank transfer."
            : "By payment date or latest status update. Manual transfers rely on the founder’s record. Destinations are masked."}
        </p>
        {!rows ? (
          <p role="alert" className="text-destructive py-4 text-sm">
            Pay history unavailable. Check the database update and try again.
          </p>
        ) : rows.length === 0 ? (
          <p className="py-5 text-sm">No {earnings ? "earnings" : "transfers"} to show here.</p>
        ) : (
          <ul className="divide-y">
            {rows.slice(0, 25).map((r) => {
              const detail = (
                <>
                  <div className="min-w-0">
                    <p className="font-semibold">
                      {r.full_name}{" "}
                      <span className="text-muted-foreground text-xs font-normal">· {ROLE_LABELS[r.staff_role]}</span>
                    </p>
                    <p className="text-muted-foreground text-xs">
                      {r.kind ? LEDGER_KIND_LABELS[r.kind] : r.kinds?.map((k) => LEDGER_KIND_LABELS[k]).join(" · ")}
                    </p>
                    <p className="text-muted-foreground mt-1 text-xs">
                      {!earnings && r.status === "paid" ? formatDate(r.paid_on) : time.format(new Date(r.occurred_at)) + " IST"} ·{" "}
                      {r.reference}
                    </p>
                  </div>
                  <div className="min-w-0 break-all">
                    <p className="font-mono text-xs">
                      {r.destination_label ?? (r.payout_id ? "Destination unavailable" : "No transfer")}
                    </p>
                    {r.method && (
                      <p className="text-muted-foreground text-xs">
                        {r.method === "manual" ? "Manual" : "RazorpayX"}
                        {r.transfer_ref && " · " + r.transfer_ref}
                      </p>
                    )}
                    {earnings && r.paid_on && <p className="text-muted-foreground text-xs">Sent {formatDate(r.paid_on)}</p>}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                    <strong className="tabular-nums">{formatMoney(r.amount)}</strong>
                    <ToneBadge
                      tone={
                        r.needs_reconciliation || r.hold_reason || r.non_live
                          ? "warning"
                          : r.status
                            ? payoutTone(r.status)
                            : "neutral"
                      }
                    >
                      {outcome(r)}
                    </ToneBadge>
                    {r.payout_id && <ArrowUpRight aria-hidden className="size-4" />}
                  </div>
                </>
              );
              const layout = "grid gap-2 rounded-lg px-1 py-4 text-sm sm:grid-cols-[1.1fr_1fr_1.1fr] sm:items-center";
              return (
                <li key={r.id}>
                  {r.payout_id ? (
                    <Link href={`/payouts/${r.payout_id}`} className={layout + " hover:bg-muted/60"}>
                      {detail}
                    </Link>
                  ) : (
                    <div className={layout}>{detail}</div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        <div className="flex justify-between text-sm font-medium underline">
          {page > 1 && <Link href={href(earnings, page - 1)}>Newer entries</Link>}
          {rows && rows.length > 25 && (
            <Link href={href(earnings, page + 1)} className="ml-auto">
              Older entries
            </Link>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
