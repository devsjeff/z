import type { Metadata } from "next";
import { getAppOrigin } from "@/lib/app-url";
import { zepPayPage } from "@/lib/domain/payments";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireCapability } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { can } from "@/lib/domain/roles";
import { formatMoney } from "@/lib/domain/money";
import { PAYMENT_KIND_LABELS, refundableAmount, REFUNDABLE_STATUSES } from "@/lib/domain/payments";
import { formatDateTime } from "@/lib/format";
import { simulationAllowed } from "@/lib/payments/service";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { DetailRow, PageHeader } from "@/components/page-header";
import { IssueStatusBadge, ModeBadge, PaymentStatusBadge, RefundStatusBadge, ToneBadge } from "@/components/status-badges";
import type { IssueRow, PaymentRow, PersonRef, RefundRow, WebhookEventRow } from "@/lib/types";
import {
  CancelPaymentButton,
  CopyLinkButton,
  PaymentApproval,
  ReconcileButton,
  RefundDecision,
  RequestRefundDialog,
  RetryLinkButton,
  SimulateButtons,
  SubmitRefundButton,
} from "../payment-controls";
import { PaymentMoneyTrail } from "./payment-money-trail";

export const metadata: Metadata = { title: "Payment" };

type PaymentDetail = PaymentRow & {
  project: { id: string; reference: string; title: string; payment_plan_version: 0 | 1; client: { business_name: string } | null } | null;
  requester: PersonRef | null;
  approver: PersonRef | null;
};

export default async function PaymentPage({ params }: PageProps<"/payments/[id]">) {
  const { id } = await params;
  const user = await requireCapability("ledger.view");
  const appOrigin = await getAppOrigin().catch(() => "");
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const supabase = await createClient();
  const { data } = await supabase
    .from("payments")
    .select(
      "*, project:projects(id, reference, title, payment_plan_version, client:clients(business_name)), requester:profiles!payments_requested_by_fkey(id, full_name), approver:profiles!payments_approved_by_fkey(id, full_name)",
    )
    .eq("id", id)
    .maybeSingle();
  const payment = data as unknown as PaymentDetail | null;
  if (!payment) notFound();

  const [events, refunds, issues] = await Promise.all([
    supabase.from("payment_webhook_events").select("*").eq("payment_id", id).order("received_at", { ascending: false }).limit(100),
    supabase.from("refund_requests").select("*").eq("payment_id", id).order("created_at", { ascending: false }),
    supabase.from("payment_issues").select("id, reference, title, status, priority, created_at").eq("payment_id", id).order("created_at", { ascending: false }),
  ]);
  const eventRows = (events.data ?? []) as WebhookEventRow[];
  const refundRows = (refunds.data ?? []) as RefundRow[];
  const issueRows = (issues.data ?? []) as Pick<IssueRow, "id" | "reference" | "title" | "status" | "priority" | "created_at">[];
  const isFounder = can(user.role, "payment.approve");
  const autoApprovedFinal =
    payment.kind === "final" && payment.project?.payment_plan_version === 1 && payment.approved_by === null && payment.approved_at !== null;
  const canCreateLink = isFounder || (user.role === "manager" && autoApprovedFinal);
  const hasOpenRefund = refundRows.some((r) => ["requested", "approved", "processing"].includes(r.status) && !r.external);
  const refundable = refundableAmount(payment);

  return (
    <div className="grid gap-6">
      <PageHeader
        back={{ href: "/payments", label: "Payment ledger" }}
        title={
          <span className="flex flex-wrap items-center gap-2">
            <span className="font-mono">{payment.reference}</span>
            <PaymentStatusBadge status={payment.status} />
            <ModeBadge mode={payment.mode} />
          </span>
        }
        description={
          payment.project ? (
            <Link href={`/projects/${payment.project.id}`} className="hover:underline">
              {payment.project.client?.business_name} · {payment.project.reference}
            </Link>
          ) : undefined
        }
      />

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="grid min-w-0 content-start gap-6">
          {user.role === "founder" && payment.project && <PaymentMoneyTrail paymentId={payment.id} projectId={payment.project.id} />}
          <Card>
            <CardHeader>
              <CardTitle>Details</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="grid gap-3">
                <DetailRow label="Type">{PAYMENT_KIND_LABELS[payment.kind]}</DetailRow>
                <DetailRow label="Amount">{formatMoney(payment.amount, payment.currency)}</DetailRow>
                <DetailRow label="Paid (verified)">{formatMoney(payment.amount_paid, payment.currency)}</DetailRow>
                <DetailRow label="Refunded (confirmed)">{formatMoney(payment.amount_refunded, payment.currency)}</DetailRow>
                <DetailRow label="Description">{payment.description || "—"}</DetailRow>
                <DetailRow label="Requested by">
                  {payment.requester?.full_name ?? "—"} · {formatDateTime(payment.created_at)}
                </DetailRow>
                <DetailRow label="Approval">
                  {payment.approved_at
                    ? `${autoApprovedFinal ? "Auto-approved final balance" : `Approved by ${payment.approver?.full_name ?? "founder"}`} · ${formatDateTime(payment.approved_at)}`
                    : payment.rejected_at
                      ? `Rejected · ${formatDateTime(payment.rejected_at)} — ${payment.rejection_reason ?? ""}`
                      : "Pending"}
                </DetailRow>
                <DetailRow label="Paid at">{formatDateTime(payment.paid_at)}</DetailRow>
                <DetailRow label="Payment link">
                  {payment.payment_link_url ? <span className="font-mono text-xs break-all">{payment.payment_link_url}</span> : "—"}
                </DetailRow>
                <DetailRow label="Provider references">
                  <span className="grid gap-0.5 font-mono text-xs">
                    <span>Link: {payment.razorpay_payment_link_id ?? "—"}</span>
                    <span>Order: {payment.razorpay_order_id ?? "—"}</span>
                    <span>Payment: {payment.razorpay_payment_id ?? "—"}</span>
                  </span>
                </DetailRow>
                {payment.last_error && (
                  <DetailRow label="Last error">
                    <span className="text-destructive">{payment.last_error}</span>
                  </DetailRow>
                )}
              </dl>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Refunds</CardTitle>
              <CardDescription>Refunds need founder approval and count only after the provider confirms them.</CardDescription>
            </CardHeader>
            <CardContent>
              {refundRows.length === 0 ? (
                <p className="text-sm text-muted-foreground">No refunds.</p>
              ) : (
                <ul className="grid gap-3">
                  {refundRows.map((r) => (
                    <li key={r.id} className="grid gap-2 rounded-lg border p-3 text-sm">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono">{r.reference}</span>
                        <span className="tabular-nums">{formatMoney(r.amount, payment.currency)}</span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        <RefundStatusBadge status={r.status} />
                        {r.external && <ToneBadge tone="warning">Created outside the portal</ToneBadge>}
                      </div>
                      <p className="text-muted-foreground">{r.reason}</p>
                      {r.review_note && <p className="text-xs">Founder note: {r.review_note}</p>}
                      {r.failure_reason && <p className="text-xs text-destructive">{r.failure_reason}</p>}
                      {r.razorpay_refund_id && <p className="font-mono text-xs text-muted-foreground">{r.razorpay_refund_id}</p>}
                      {isFounder && r.status === "requested" && <RefundDecision refundId={r.id} amountLabel={formatMoney(r.amount, payment.currency)} />}
                      {isFounder && r.status === "approved" && <SubmitRefundButton refundId={r.id} />}
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Provider event log</CardTitle>
              <CardDescription>Verified events received for this payment. Duplicates are recorded once and never applied twice.</CardDescription>
            </CardHeader>
            <CardContent>
              {eventRows.length === 0 ? (
                <p className="text-sm text-muted-foreground">No events yet.</p>
              ) : (
                <ul className="grid gap-2">
                  {eventRows.map((e) => (
                    <li key={e.id} className="grid gap-0.5 rounded-lg border p-2.5 text-sm">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs">{e.event_type}</span>
                        <ToneBadge tone={e.status === "processed" ? "success" : e.status === "failed" ? "danger" : "muted"}>{e.status}</ToneBadge>
                        <span className="ml-auto text-xs text-muted-foreground">{formatDateTime(e.received_at)}</span>
                      </div>
                      {e.outcome && <p className="text-xs text-muted-foreground">{e.outcome}</p>}
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="grid content-start gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Actions</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-3">
              {payment.status === "awaiting_approval" &&
                (isFounder ? (
                  <PaymentApproval paymentId={payment.id} amountLabel={formatMoney(payment.amount, payment.currency)} />
                ) : (
                  <p className="text-sm text-muted-foreground">Waiting for the founder to approve.</p>
                ))}
              {payment.status === "approved" && !payment.razorpay_payment_link_id && canCreateLink && <RetryLinkButton paymentId={payment.id} />}
              {(payment.status === "awaiting_approval" || payment.status === "approved") && <CancelPaymentButton paymentId={payment.id} />}
              {payment.payment_link_url && ["created", "failed", "authorized", "partially_paid"].includes(payment.status) && (
                <div className="grid gap-1">
                  <p className="text-sm">Send this ZEP payment page to the client (it opens the secure Razorpay link):</p>
                  <CopyLinkButton url={zepPayPage(appOrigin, payment.id)} />
                </div>
              )}
              {payment.mode && payment.mode !== "simulated" && payment.razorpay_payment_link_id && <ReconcileButton paymentId={payment.id} />}
              {payment.mode === "simulated" && simulationAllowed() && ["created", "failed"].includes(payment.status) && (
                <SimulateButtons paymentId={payment.id} />
              )}
              {can(user.role, "refund.request") && REFUNDABLE_STATUSES.includes(payment.status) && !hasOpenRefund && refundable > 0 && (
                <RequestRefundDialog paymentId={payment.id} refundable={refundable} currency={payment.currency} />
              )}
              <p className="text-xs text-muted-foreground">
                Payment status can only change through verified provider events. It can never be edited by hand.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Payment issues</CardTitle>
            </CardHeader>
            <CardContent>
              {issueRows.length === 0 ? (
                <p className="text-sm text-muted-foreground">No issues.</p>
              ) : (
                <ul className="grid gap-2">
                  {issueRows.map((i) => (
                    <li key={i.id} className="flex items-center justify-between gap-2 text-sm">
                      <Link href={`/issues/${i.id}`} className="min-w-0 truncate hover:underline">
                        {i.title}
                      </Link>
                      <IssueStatusBadge status={i.status} />
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
