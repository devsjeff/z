import type { Metadata } from "next";
import Link from "next/link";
import { Undo2 } from "lucide-react";
import { requireCapability } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { can } from "@/lib/domain/roles";
import { formatMoney } from "@/lib/domain/money";
import { formatDateTime } from "@/lib/format";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, PageHeader } from "@/components/page-header";
import { RefundStatusBadge, ToneBadge } from "@/components/status-badges";
import { RefundDecision, SubmitRefundButton } from "../payments/payment-controls";
import type { PersonRef, RefundRow } from "@/lib/types";

export const metadata: Metadata = { title: "Refunds" };

type RefundListRow = RefundRow & {
  payment: { id: string; reference: string; currency: string; project: { client: { business_name: string } | null } | null } | null;
  requester: PersonRef | null;
  reviewer: PersonRef | null;
};

export default async function RefundsPage() {
  const user = await requireCapability("ledger.view");
  const supabase = await createClient();
  const { data } = await supabase
    .from("refund_requests")
    .select(
      "*, payment:payments(id, reference, currency, project:projects(client:clients(business_name))), requester:profiles!refund_requests_requested_by_fkey(id, full_name), reviewer:profiles!refund_requests_reviewed_by_fkey(id, full_name)",
    )
    .order("created_at", { ascending: false })
    .limit(200);
  const rows = (data ?? []) as unknown as RefundListRow[];
  const pending = rows.filter((r) => r.status === "requested" || r.status === "approved");
  const history = rows.filter((r) => !(r.status === "requested" || r.status === "approved"));
  const isFounder = can(user.role, "refund.approve");

  return (
    <div className="grid gap-6">
      <PageHeader
        title="Refunds"
        description={isFounder ? "Approve or reject refund requests. Approved refunds are submitted to the provider immediately." : "Refund requests and their status. Only the founder can approve refunds."}
      />
      <Card>
        <CardHeader>
          <CardTitle>Waiting for a decision ({pending.length})</CardTitle>
        </CardHeader>
        <CardContent>
          {pending.length === 0 ? (
            <EmptyState icon={Undo2} title="Nothing waiting" description="New refund requests will appear here." />
          ) : (
            <ul className="grid gap-3">
              {pending.map((r) => (
                <RefundItem key={r.id} r={r}>
                  {isFounder && r.status === "requested" && (
                    <RefundDecision refundId={r.id} amountLabel={formatMoney(r.amount, r.payment?.currency ?? "INR")} />
                  )}
                  {isFounder && r.status === "approved" && <SubmitRefundButton refundId={r.id} />}
                </RefundItem>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>History</CardTitle>
        </CardHeader>
        <CardContent>
          {history.length === 0 ? (
            <p className="text-sm text-muted-foreground">No past refunds.</p>
          ) : (
            <ul className="grid gap-3">
              {history.map((r) => (
                <RefundItem key={r.id} r={r} />
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function RefundItem({ r, children }: { r: RefundListRow; children?: React.ReactNode }) {
  return (
    <li className="grid gap-2 rounded-xl border p-4 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono font-medium">{r.reference}</span>
          <RefundStatusBadge status={r.status} />
          {r.external && <ToneBadge tone="warning">Outside the portal</ToneBadge>}
        </div>
        <span className="text-base font-semibold tabular-nums">{formatMoney(r.amount, r.payment?.currency ?? "INR")}</span>
      </div>
      <p>
        {r.payment ? (
          <Link href={`/payments/${r.payment.id}`} className="hover:underline">
            {r.payment.project?.client?.business_name ?? "Client"} · {r.payment.reference}
          </Link>
        ) : (
          "—"
        )}
      </p>
      <p className="text-muted-foreground">“{r.reason}”</p>
      <p className="text-xs text-muted-foreground">
        Requested by {r.requester?.full_name ?? "provider"} · {formatDateTime(r.created_at)}
        {r.reviewed_at && ` · reviewed by ${r.reviewer?.full_name ?? "founder"} ${formatDateTime(r.reviewed_at)}`}
      </p>
      {r.failure_reason && <p className="text-xs text-destructive">{r.failure_reason}</p>}
      {children}
    </li>
  );
}
