import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Pencil } from "lucide-react";
import { requireCapability } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { can } from "@/lib/domain/roles";
import { formatMoney } from "@/lib/domain/money";
import {
  bookingAmount, bookingRuleOf,
  PAYMENT_STATUS_LABELS,
  PAYMENT_STATUS_TONE,
  type PaymentKind,
  type PaymentStatus,
} from "@/lib/domain/payments";
import { QUOTE_STATUS_LABELS, QUOTE_STATUS_TONES, type QuoteStatus, type QuoteVersionRow } from "@/lib/domain/quotes";
import { formatDate, formatDateTime, isoDateFromToday } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DetailRow, PageHeader } from "@/components/page-header";
import { ToneBadge } from "@/components/status-badges";
import { PriceTable } from "../quote-form";
import { ApproveQuoteButton, IssueLinkButton, RequestQuotePaymentDialog, WithdrawQuoteDialog } from "../quote-controls";

export const metadata: Metadata = { title: "Quote" };

interface QuoteRow {
  id: string;
  reference: string;
  status: QuoteStatus;
  source: "staff" | "instant";
  current_version: number;
  accepted_version: number | null;
  customer_name: string;
  customer_business: string;
  customer_phone: string;
  customer_email: string;
  internal_note: string;
  token_expires_at: string | null;
  sent_at: string | null;
  accepted_at: string | null;
  accepted_by_name: string | null;
  declined_at: string | null;
  decline_reason: string | null;
  withdrawn_reason: string | null;
  created_at: string;
  lead_id: string | null;
  project_id: string | null;
  lead: { reference: string; name: string } | null;
  project: { reference: string; title: string; status: string; booking_rule?: number | null } | null;
}

export default async function QuotePage({ params }: PageProps<"/quotes/[id]">) {
  const { id } = await params;
  const user = await requireCapability("quotes.view");
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const supabase = await createClient();
  const [{ data: q }, { data: v }, { data: pays }] = await Promise.all([
    supabase
      .from("quotes")
      .select("*, lead:leads(reference, name), project:projects(*)")
      .eq("id", id)
      .maybeSingle(),
    supabase
      .from("quote_versions")
      .select(
        "*, creator:profiles!quote_versions_created_by_fkey(full_name), approver:profiles!quote_versions_approved_by_fkey(full_name)",
      )
      .eq("quote_id", id)
      .order("version", { ascending: false }),
    supabase
      .from("payments")
      .select("id, reference, status, amount, amount_paid, amount_refunded, kind, created_at")
      .eq("quote_id", id)
      .order("created_at"),
  ]);
  const quote = q as unknown as QuoteRow | null;
  if (!quote) notFound();
  const versions = (v ?? []) as unknown as QuoteVersionRow[];
  const payments = (pays ?? []) as {
    id: string;
    reference: string;
    status: PaymentStatus;
    amount: number;
    amount_paid: number;
    amount_refunded: number;
    kind: PaymentKind;
    created_at: string;
  }[];
  const shownVersion = versions.find((x) => x.version === (quote.accepted_version ?? quote.current_version)) ?? versions[0];
  const today = isoDateFromToday(0);
  const status: QuoteStatus | "expired" =
    quote.status === "sent" && shownVersion && shownVersion.valid_until < today ? "expired" : quote.status;
  const manage = can(user.role, "quotes.manage");
  const total = shownVersion ? Number(shownVersion.total) : 0;
  const received = payments.reduce((sum, p) => sum + Math.max(0, Number(p.amount_paid) - Number(p.amount_refunded)), 0);
  const hasOpen = (kind: PaymentKind) =>
    payments.some((p) => p.kind === kind && !["rejected", "cancelled", "expired"].includes(p.status));
  const projectStatus = quote.project?.status;
  const canRequestBooking =
    quote.status === "accepted" &&
    !hasOpen("advance") &&
    total > received &&
    (!projectStatus || ["draft", "submitted", "manager_review", "awaiting_assignment"].includes(projectStatus));
  const canRequestFinal =
    quote.status === "accepted" && projectStatus === "ready_for_delivery" && total > received && !hasOpen("final");
  const editable = manage && ["draft", "approved", "sent", "declined"].includes(quote.status);

  return (
    <div className="grid gap-6">
      <PageHeader
        back={{ href: "/quotes", label: "Quotes" }}
        title={
          <span className="flex flex-wrap items-center gap-2">
            {quote.reference}
            <ToneBadge tone={QUOTE_STATUS_TONES[status]}>{QUOTE_STATUS_LABELS[status]}</ToneBadge>
            {quote.source === "instant" && <ToneBadge tone="info">Online order</ToneBadge>}
          </span>
        }
        description={`Version ${quote.current_version} · created ${formatDateTime(quote.created_at)}`}
        actions={
          manage && (
            <>
              {quote.status === "draft" && <ApproveQuoteButton quoteId={quote.id} />}
              {["approved", "sent"].includes(quote.status) && status !== "expired" && (
                <IssueLinkButton
                  quoteId={quote.id}
                  label={quote.status === "approved" ? "Create customer link" : "New customer link"}
                />
              )}
              {quote.status === "accepted" && <IssueLinkButton quoteId={quote.id} label="New link (to pay)" />}
              {can(user.role, "payment.request") && canRequestBooking && (
                <RequestQuotePaymentDialog quoteId={quote.id} kind="advance" amount={bookingAmount(total, quote.project ? bookingRuleOf(quote.project) : 3)} />
              )}
              {can(user.role, "payment.request") && canRequestFinal && (
                <RequestQuotePaymentDialog quoteId={quote.id} kind="final" amount={total - received} />
              )}
              {editable && (
                <Button variant="outline" asChild>
                  <Link href={`/quotes/${quote.id}/revise`}>
                    <Pencil /> Change package / options
                  </Link>
                </Button>
              )}
              {editable && <WithdrawQuoteDialog quoteId={quote.id} />}
            </>
          )
        }
      />
      {quote.status === "accepted" && (
        <p className="rounded-xl border border-emerald-300/50 bg-emerald-50 p-3 text-sm text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">
          Accepted by <strong>{quote.accepted_by_name}</strong> on {formatDateTime(quote.accepted_at)} (version{" "}
          {quote.accepted_version}). The quote is locked. Accepting is not a payment — money is recorded only when the customer
          pays through the official payment link.
        </p>
      )}
      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <div className="grid content-start gap-6">
          {shownVersion && (
            <Card>
              <CardHeader>
                <CardTitle>{shownVersion.package_snapshot.name}</CardTitle>
                <CardDescription>
                  {shownVersion.package_snapshot.included_pages} pages included · about{" "}
                  {shownVersion.package_snapshot.delivery_days} days · valid until {formatDate(shownVersion.valid_until)}
                </CardDescription>
              </CardHeader>
              <CardContent className="grid gap-4">
                <PriceTable price={{ ...shownVersion, total: Number(shownVersion.total) }} />
                {shownVersion.adjustment !== 0 && (
                  <p className="text-muted-foreground text-xs">Adjustment reason (internal): {shownVersion.adjustment_reason}</p>
                )}
                {shownVersion.terms && <p className="text-muted-foreground text-sm whitespace-pre-wrap">{shownVersion.terms}</p>}
              </CardContent>
            </Card>
          )}
          <Card>
            <CardHeader>
              <CardTitle>Price history</CardTitle>
              <CardDescription>Every package and option change is recorded. Saved versions cannot be edited.</CardDescription>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Version</TableHead>
                    <TableHead className="text-right">Total</TableHead>
                    <TableHead>Prepared by</TableHead>
                    <TableHead>Why</TableHead>
                    <TableHead>Approved</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {versions.map((x) => (
                    <TableRow key={x.id}>
                      <TableCell>v{x.version}</TableCell>
                      <TableCell className="text-right tabular-nums">{formatMoney(Number(x.total))}</TableCell>
                      <TableCell className="text-sm">
                        {x.creator?.full_name ?? (quote.source === "instant" ? "Online checkout" : "—")}
                        <p className="text-muted-foreground text-xs">{formatDateTime(x.created_at)}</p>
                      </TableCell>
                      <TableCell className="max-w-64 text-sm">
                        {x.change_reason ?? (x.version === 1 ? "First version" : "—")}
                        {x.adjustment !== 0 && (
                          <p className="text-muted-foreground text-xs">
                            {x.adjustment < 0 ? "Discount" : "Extra charge"} {formatMoney(Math.abs(Number(x.adjustment)))}:{" "}
                            {x.adjustment_reason}
                          </p>
                        )}
                      </TableCell>
                      <TableCell className="text-sm">
                        {x.approver ? (
                          <>
                            {x.approver.full_name}
                            <p className="text-muted-foreground text-xs">{formatDateTime(x.approved_at)}</p>
                          </>
                        ) : (
                          <span className="text-muted-foreground">Not approved</span>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </div>
        <div className="grid content-start gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Customer</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="grid gap-3">
                <DetailRow label="Name">{quote.customer_name}</DetailRow>
                <DetailRow label="Business">{quote.customer_business || "—"}</DetailRow>
                <DetailRow label="Phone">{quote.customer_phone || "—"}</DetailRow>
                <DetailRow label="Email">{quote.customer_email || "—"}</DetailRow>
                <DetailRow label="Enquiry">
                  {quote.lead_id && quote.lead ? (
                    <Link href={`/leads/${quote.lead_id}`} className="text-primary hover:underline">
                      {quote.lead.reference}
                    </Link>
                  ) : (
                    "—"
                  )}
                </DetailRow>
                <DetailRow label="Project">
                  {quote.project_id && quote.project ? (
                    <Link href={`/projects/${quote.project_id}`} className="text-primary hover:underline">
                      {quote.project.title} ({quote.project.reference})
                    </Link>
                  ) : (
                    "—"
                  )}
                </DetailRow>
                <DetailRow label="Customer link">
                  {quote.token_expires_at ? `Active until ${formatDateTime(quote.token_expires_at)}` : "None"}
                </DetailRow>
                {quote.decline_reason && <DetailRow label="Decline reason">{quote.decline_reason}</DetailRow>}
                {quote.withdrawn_reason && <DetailRow label="Withdrawn because">{quote.withdrawn_reason}</DetailRow>}
                {quote.internal_note && (
                  <DetailRow label="Internal note">
                    <span className="whitespace-pre-wrap">{quote.internal_note}</span>
                  </DetailRow>
                )}
              </dl>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Payments</CardTitle>
              <CardDescription>
                Requests linked to this quote. Each needs founder approval; only verified provider events mark them paid.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-2 text-sm">
              {payments.length === 0 && <p className="text-muted-foreground">None yet.</p>}
              {payments.map((p) => (
                <Link
                  key={p.id}
                  href={`/payments/${p.id}`}
                  className="hover:bg-muted/50 flex items-center justify-between gap-2 rounded-lg border p-2"
                >
                  <span className="font-mono text-xs">{p.reference}</span>
                  <span className="tabular-nums">{formatMoney(Number(p.amount))}</span>
                  <ToneBadge tone={PAYMENT_STATUS_TONE[p.status]}>{PAYMENT_STATUS_LABELS[p.status]}</ToneBadge>
                </Link>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
