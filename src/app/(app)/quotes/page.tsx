import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { FileText } from "lucide-react";
import { requireCapability } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { formatMoney } from "@/lib/domain/money";
import { QUOTE_STATUS_LABELS, QUOTE_STATUS_TONES, type QuoteStatus } from "@/lib/domain/quotes";
import { formatDate, formatRelative, isoDateFromToday } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { NativeSelect } from "@/components/forms/native-select";
import { EmptyState, PageHeader } from "@/components/page-header";
import { ToneBadge } from "@/components/status-badges";
import { readParam } from "@/components/pagination";
import { DbUpdateNotice, isMissingSchema } from "@/components/db-update-notice";

export const metadata: Metadata = { title: "Quotes" };

interface QuoteListRow {
  id: string;
  reference: string;
  status: QuoteStatus;
  source: "staff" | "instant";
  customer_name: string;
  customer_business: string;
  current_version: number;
  created_at: string;
  versions: { version: number; total: number; valid_until: string }[];
}

export default async function QuotesPage({ searchParams }: PageProps<"/quotes">) {
  await requireCapability("quotes.view");
  const status = readParam((await searchParams).status) ?? "open";
  const supabase = await createClient();
  let query = supabase
    .from("quotes")
    .select("id, reference, status, source, customer_name, customer_business, current_version, created_at, versions:quote_versions(version, total, valid_until)")
    .order("created_at", { ascending: false })
    .limit(300);
  if (status === "open") query = query.in("status", ["draft", "approved", "sent"]);
  else if (Object.keys(QUOTE_STATUS_LABELS).includes(status)) query = query.eq("status", status);
  const { data, error } = await query;
  const header = (
    <PageHeader title="Quotes" description="Proposals for enquiries and projects, and online orders from the website. Prices come from Settings → Packages." />
  );
  if (isMissingSchema(error)) {
    return (
      <div className="grid gap-6">
        {header}
        <DbUpdateNotice feature="Quotes" />
      </div>
    );
  }
  const rows = (data ?? []) as unknown as QuoteListRow[];
  const today = isoDateFromToday(0);

  return (
    <div className="grid gap-6">
      {header}
      <Form action="/quotes" className="flex flex-wrap items-end gap-3 rounded-2xl border bg-card p-4">
        <div className="grid gap-1.5">
          <Label htmlFor="status">Show</Label>
          <NativeSelect id="status" name="status" defaultValue={status} className="w-56">
            <option value="open">Waiting on us or the customer</option>
            <option value="all">Everything</option>
            {Object.entries(QUOTE_STATUS_LABELS)
              .filter(([k]) => k !== "expired")
              .map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
          </NativeSelect>
        </div>
        <Button type="submit" variant="secondary">
          Apply
        </Button>
      </Form>
      {rows.length === 0 ? (
        <EmptyState icon={FileText} title="No quotes here" description="Prepare a quote from an enquiry or a project page." />
      ) : (
        <div className="overflow-x-auto rounded-2xl border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Quote</TableHead>
                <TableHead>Customer</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Total</TableHead>
                <TableHead>Valid until</TableHead>
                <TableHead>Created</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((q) => {
                const v = q.versions.find((x) => x.version === q.current_version);
                const shown: QuoteStatus | "expired" = q.status === "sent" && v && v.valid_until < today ? "expired" : q.status;
                return (
                  <TableRow key={q.id}>
                    <TableCell>
                      <Link href={`/quotes/${q.id}`} className="font-mono text-sm text-primary hover:underline">
                        {q.reference}
                      </Link>
                      <p className="text-xs text-muted-foreground">
                        v{q.current_version}
                        {q.source === "instant" && " · online order"}
                      </p>
                    </TableCell>
                    <TableCell>
                      {q.customer_name}
                      {q.customer_business && <p className="text-xs text-muted-foreground">{q.customer_business}</p>}
                    </TableCell>
                    <TableCell>
                      <ToneBadge tone={QUOTE_STATUS_TONES[shown]}>{QUOTE_STATUS_LABELS[shown]}</ToneBadge>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{v ? formatMoney(Number(v.total)) : "—"}</TableCell>
                    <TableCell>{formatDate(v?.valid_until)}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">{formatRelative(q.created_at)}</TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
