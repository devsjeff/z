import type { Metadata } from "next";
import Link from "next/link";
import { Inbox } from "lucide-react";
import { requireCapability } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { CATEGORY_LABELS } from "@/lib/domain/page-templates";
import { formatRelative } from "@/lib/format";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { NativeSelect } from "@/components/forms/native-select";
import { EmptyState, PageHeader, StatCard } from "@/components/page-header";
import { ToneBadge } from "@/components/status-badges";
import { readParam } from "@/components/pagination";
import { DbUpdateNotice, isMissingSchema } from "@/components/db-update-notice";
import { LEAD_STATUS_LABELS, LEAD_STATUS_TONE as STATUS_TONE, SERVICE_LABELS, type LeadRow } from "@/lib/domain/leads";

export const metadata: Metadata = { title: "Enquiries" };

export default async function LeadsPage({ searchParams }: PageProps<"/leads">) {
  const user = await requireCapability("leads.view");
  const status = readParam((await searchParams).status) ?? "open";
  const supabase = await createClient();
  let query = supabase
    .from("leads")
    .select("*, agent:profiles!leads_referred_by_fkey(full_name), assignee:profiles!leads_assigned_to_fkey(full_name)")
    .order("created_at", { ascending: false })
    .limit(300);
  if (status === "open") query = query.in("status", ["new", "contacted", "qualified"]);
  else if (Object.keys(LEAD_STATUS_LABELS).includes(status)) query = query.eq("status", status);
  if (user.role === "sales") query = query.or(`referred_by.eq.${user.id},assigned_to.eq.${user.id}`);
  let summaryQuery = supabase.from("leads").select("status, source");
  if (user.role === "sales") summaryQuery = summaryQuery.or(`referred_by.eq.${user.id},assigned_to.eq.${user.id}`);
  const [{ data, error }, summary] = await Promise.all([query, summaryQuery]);

  if (isMissingSchema(error)) {
    return (
      <div className="grid gap-6">
        <PageHeader title="Enquiries" description="Requests from the public ZEP website." />
        <DbUpdateNotice feature="Website enquiries" />
      </div>
    );
  }
  const rows = (data ?? []) as unknown as LeadRow[];
  const all = (summary.data ?? []) as { status: string; source: string }[];
  const converted = all.filter((l) => l.status === "converted").length;

  return (
    <div className="grid gap-6">
      <PageHeader
        title="Enquiries"
        description={
          user.role === "sales"
            ? "Enquiries that came through your referral link or were assigned to you."
            : "Quote requests from the public ZEP website. The source column is internal and never shown to customers."
        }
      />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="New" value={all.filter((l) => l.status === "new").length} tone={all.some((l) => l.status === "new") ? "warning" : "default"} href="/leads?status=new" />
        <StatCard label="In follow-up" value={all.filter((l) => ["contacted", "qualified"].includes(l.status)).length} href="/leads" />
        <StatCard label="Converted" value={converted} hint={all.length ? `${Math.round((converted / all.length) * 100)}% of all enquiries` : undefined} href="/leads?status=converted" />
        <StatCard label="Direct vs agent" value={`${all.filter((l) => l.source === "direct").length} / ${all.filter((l) => l.source === "agent_link").length}`} hint="Direct customers / agent referrals" />
      </div>
      <form method="get" className="flex flex-wrap items-end gap-3 rounded-2xl border bg-card p-4">
        <div className="grid gap-1.5">
          <Label htmlFor="status">Show</Label>
          <NativeSelect id="status" name="status" defaultValue={status} className="w-52">
            <option value="open">Needs follow-up</option>
            <option value="all">Everything</option>
            {Object.entries(LEAD_STATUS_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </NativeSelect>
        </div>
        <Button type="submit" variant="secondary">
          Apply
        </Button>
      </form>
      {rows.length === 0 ? (
        <EmptyState icon={Inbox} title="No enquiries here" description="Enquiries from the “Get a free quote” form on the ZEP website appear here instantly." />
      ) : (
        <div className="overflow-hidden rounded-2xl border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Customer</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="hidden md:table-cell">Wants</TableHead>
                <TableHead>Source</TableHead>
                <TableHead className="hidden lg:table-cell">Assigned</TableHead>
                <TableHead className="hidden sm:table-cell">Received</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((l) => (
                <TableRow key={l.id}>
                  <TableCell>
                    <Link href={`/leads/${l.id}`} className="font-medium hover:underline">
                      {l.name}
                    </Link>
                    <p className="text-xs text-muted-foreground">
                      {l.business_name || "—"} · {l.city || "—"}
                    </p>
                  </TableCell>
                  <TableCell>
                    <ToneBadge tone={STATUS_TONE[l.status] ?? "muted"}>{LEAD_STATUS_LABELS[l.status] ?? l.status}</ToneBadge>
                  </TableCell>
                  <TableCell className="hidden text-sm md:table-cell">
                    {SERVICE_LABELS[l.service] ?? l.service}
                    {l.category && <span className="block text-xs text-muted-foreground">{CATEGORY_LABELS[l.category]}</span>}
                  </TableCell>
                  <TableCell>
                    {l.source === "agent_link" ? (
                      <ToneBadge tone="info">Agent: {l.agent?.full_name ?? "—"}</ToneBadge>
                    ) : (
                      <ToneBadge tone="success">Direct</ToneBadge>
                    )}
                  </TableCell>
                  <TableCell className="hidden text-sm lg:table-cell">{l.assignee?.full_name ?? <span className="text-muted-foreground">—</span>}</TableCell>
                  <TableCell className="hidden text-muted-foreground sm:table-cell">{formatRelative(l.created_at)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
