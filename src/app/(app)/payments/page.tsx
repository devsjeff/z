import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { ReceiptText } from "lucide-react";
import { requireCapability } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { formatMoney } from "@/lib/domain/money";
import { PAYMENT_KIND_LABELS, PAYMENT_STATUS_LABELS, PAYMENT_STATUSES, type PaymentKind, type PaymentStatus } from "@/lib/domain/payments";
import { formatDate } from "@/lib/format";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/forms/native-select";
import { EmptyState, PageHeader, StatCard } from "@/components/page-header";
import { ModeBadge, PaymentStatusBadge } from "@/components/status-badges";
import { Pagination, readPage, readParam } from "@/components/pagination";

export const metadata: Metadata = { title: "Payment ledger" };

const PAGE_SIZE = 25;

interface LedgerRow {
  id: string;
  reference: string;
  kind: PaymentKind;
  amount: number;
  amount_paid: number;
  amount_refunded: number;
  currency: string;
  status: PaymentStatus;
  mode: "simulated" | "test" | "live" | null;
  created_at: string;
  paid_at: string | null;
  project: { id: string; reference: string; client: { business_name: string } | null } | null;
}

export default async function PaymentsPage({ searchParams }: PageProps<"/payments">) {
  await requireCapability("ledger.view");
  const sp = await searchParams;
  const status = readParam(sp.status);
  const mode = readParam(sp.mode);
  const page = readPage(sp.page);
  const supabase = await createClient();

  let query = supabase
    .from("payments")
    .select(
      "id, reference, kind, amount, amount_paid, amount_refunded, currency, status, mode, created_at, paid_at, project:projects(id, reference, client:clients(business_name))",
      { count: "exact" },
    );
  if (status && (PAYMENT_STATUSES as readonly string[]).includes(status)) query = query.eq("status", status);
  if (mode === "simulated" || mode === "test" || mode === "live") query = query.eq("mode", mode);
  query = query.order("created_at", { ascending: false }).range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);

  // Totals come from real rows only. Simulated payments are counted separately.
  const [{ data, count }, totalsRes, webhookFailures] = await Promise.all([
    query,
    supabase.from("payments").select("status, amount, amount_paid, amount_refunded, mode, currency"),
    supabase.from("payment_webhook_events").select("id", { count: "exact", head: true }).eq("status", "failed"),
  ]);
  const rows = (data ?? []) as unknown as LedgerRow[];
  const all = totalsRes.data ?? [];
  const real = all.filter((p) => p.mode !== "simulated" && p.currency === "INR");
  const collected = real.reduce((s, p) => s + Number(p.amount_paid), 0);
  const refunded = real.reduce((s, p) => s + Number(p.amount_refunded), 0);
  const outstanding = real.filter((p) => ["created", "authorized", "failed", "partially_paid"].includes(p.status)).reduce((s, p) => s + Number(p.amount) - Number(p.amount_paid), 0);
  const awaiting = all.filter((p) => p.status === "awaiting_approval").length;
  const simulatedCount = all.filter((p) => p.mode === "simulated").length;

  return (
    <div className="grid gap-6">
      <PageHeader title="Payment ledger" description="Every payment request, its provider status and refunds. Amounts are confirmed only by verified provider events." />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Collected (INR, real)" value={formatMoney(collected)} hint="Verified payments, excluding simulated" />
        <StatCard label="Refunded (INR, real)" value={formatMoney(refunded)} />
        <StatCard label="Awaiting payment" value={formatMoney(outstanding)} hint="Links sent, not yet paid" />
        <StatCard label="Requests awaiting approval" value={awaiting} href="/payments?status=awaiting_approval" tone={awaiting ? "warning" : "default"} />
      </div>
      {(webhookFailures.count ?? 0) > 0 && (
        <p className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-200">
          {webhookFailures.count} provider event(s) failed to process. Razorpay retries automatically; open a payment to see its event log, or check the server logs.
        </p>
      )}
      {simulatedCount > 0 && (
        <p className="text-xs text-muted-foreground">{simulatedCount} simulated payment(s) are excluded from the totals above.</p>
      )}

      <Form action="/payments" className="flex flex-wrap items-end gap-3 rounded-xl border bg-card p-4">
        <div className="grid gap-1.5">
          <Label htmlFor="status">Status</Label>
          <NativeSelect id="status" name="status" defaultValue={status ?? ""} className="w-64">
            <option value="">All statuses</option>
            {PAYMENT_STATUSES.map((s) => (
              <option key={s} value={s}>
                {PAYMENT_STATUS_LABELS[s]}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="mode">Mode</Label>
          <NativeSelect id="mode" name="mode" defaultValue={mode ?? ""} className="w-44">
            <option value="">Any</option>
            <option value="live">Live</option>
            <option value="test">Test</option>
            <option value="simulated">Simulated</option>
          </NativeSelect>
        </div>
        <Button type="submit" variant="secondary">Apply</Button>
        {(status || mode) && (
          <Button variant="ghost" asChild>
            <Link href="/payments">Clear</Link>
          </Button>
        )}
      </Form>

      {rows.length === 0 ? (
        <EmptyState icon={ReceiptText} title="No payments found" description="Payment requests are created from a project page by a manager or the founder." />
      ) : (
        <div className="grid gap-3">
          <div className="overflow-hidden rounded-xl border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Reference</TableHead>
                  <TableHead>Client</TableHead>
                  <TableHead className="hidden md:table-cell">Type</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="hidden lg:table-cell">Created</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell>
                      <Link href={`/payments/${p.id}`} className="font-mono text-sm font-medium hover:underline">
                        {p.reference}
                      </Link>
                    </TableCell>
                    <TableCell>
                      {p.project ? (
                        <Link href={`/projects/${p.project.id}`} className="hover:underline">
                          {p.project.client?.business_name ?? p.project.reference}
                        </Link>
                      ) : (
                        "—"
                      )}
                    </TableCell>
                    <TableCell className="hidden md:table-cell">{PAYMENT_KIND_LABELS[p.kind]}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatMoney(p.amount, p.currency)}
                      {p.amount_refunded > 0 && <span className="block text-xs text-muted-foreground">−{formatMoney(p.amount_refunded, p.currency)} refunded</span>}
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1">
                        <PaymentStatusBadge status={p.status} />
                        {p.mode === "simulated" && <ModeBadge mode="simulated" />}
                      </div>
                    </TableCell>
                    <TableCell className="hidden text-muted-foreground lg:table-cell">{formatDate(p.created_at)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <Pagination page={page} pageSize={PAGE_SIZE} total={count ?? 0} basePath="/payments" params={{ status, mode }} />
        </div>
      )}
    </div>
  );
}
