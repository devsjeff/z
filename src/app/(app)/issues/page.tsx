import type { Metadata } from "next";
import Link from "next/link";
import { CircleAlert } from "lucide-react";
import { requireCapability } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { ISSUE_STATUS_LABELS, ISSUE_STATUSES } from "@/lib/domain/payments";
import { formatRelative } from "@/lib/format";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/forms/native-select";
import { EmptyState, PageHeader } from "@/components/page-header";
import { IssueStatusBadge, PriorityBadge, ToneBadge } from "@/components/status-badges";
import { Pagination, readPage, readParam } from "@/components/pagination";
import type { IssueRow, PersonRef } from "@/lib/types";

export const metadata: Metadata = { title: "Payment issues" };

const PAGE_SIZE = 25;

type IssueListRow = IssueRow & {
  assignee: PersonRef | null;
  project: { id: string; client: { business_name: string } | null } | null;
  payment: { reference: string } | null;
};

export default async function IssuesPage({ searchParams }: PageProps<"/issues">) {
  const user = await requireCapability("issue.view");
  const sp = await searchParams;
  const status = readParam(sp.status) ?? "open_all";
  const mine = readParam(sp.mine) === "1";
  const page = readPage(sp.page);
  const supabase = await createClient();

  let query = supabase
    .from("payment_issues")
    .select(
      "*, assignee:profiles!payment_issues_assigned_to_fkey(id, full_name), project:projects(id, client:clients(business_name)), payment:payments(reference)",
      { count: "exact" },
    );
  if (status === "open_all") query = query.not("status", "in", "(resolved,closed)");
  else if ((ISSUE_STATUSES as readonly string[]).includes(status)) query = query.eq("status", status);
  if (mine) query = query.eq("assigned_to", user.id);
  if (user.role === "developer") {
    const { data: mineProjects } = await supabase.from("projects").select("id").eq("developer_id", user.id);
    query = query.in("project_id", (mineProjects ?? []).map((p) => p.id).concat("00000000-0000-0000-0000-000000000000"));
  }
  query = query
    .order("priority", { ascending: false })
    .order("created_at", { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  const { data, count } = await query;
  const rows = (data ?? []) as unknown as IssueListRow[];

  return (
    <div className="grid gap-6">
      <PageHeader
        title="Payment issues"
        description={
          user.role === "developer"
            ? "Payment problems on projects assigned to you. Add findings and mark the technical part resolved."
            : "Failed payments, mismatches, disputes and other payment problems. Separate from development tasks."
        }
      />
      <form method="get" className="flex flex-wrap items-end gap-3 rounded-xl border bg-card p-4">
        <div className="grid gap-1.5">
          <Label htmlFor="status">Status</Label>
          <NativeSelect id="status" name="status" defaultValue={status} className="w-56">
            <option value="open_all">All unresolved</option>
            <option value="all">Everything</option>
            {ISSUE_STATUSES.map((s) => (
              <option key={s} value={s}>
                {ISSUE_STATUS_LABELS[s]}
              </option>
            ))}
          </NativeSelect>
        </div>
        <label className="flex h-8 items-center gap-2 text-sm">
          <input type="checkbox" name="mine" value="1" defaultChecked={mine} className="size-4 accent-[var(--primary)]" />
          Assigned to me
        </label>
        <Button type="submit" variant="secondary">Apply</Button>
      </form>
      {rows.length === 0 ? (
        <EmptyState icon={CircleAlert} title="No payment issues" description="Issues are opened automatically for failed or mismatched payments, or manually from a project." />
      ) : (
        <div className="grid gap-3">
          <div className="overflow-hidden rounded-xl border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Issue</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="hidden md:table-cell">Priority</TableHead>
                  <TableHead className="hidden lg:table-cell">Assigned to</TableHead>
                  <TableHead className="hidden sm:table-cell">Opened</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((i) => (
                  <TableRow key={i.id}>
                    <TableCell className="max-w-96">
                      <Link href={`/issues/${i.id}`} className="font-medium hover:underline">
                        {i.title}
                      </Link>
                      <p className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                        {i.reference} · {i.project?.client?.business_name ?? "—"}
                        {i.payment && ` · ${i.payment.reference}`}
                        {i.source === "system" && <ToneBadge tone="muted">Automatic</ToneBadge>}
                      </p>
                    </TableCell>
                    <TableCell>
                      <IssueStatusBadge status={i.status} />
                    </TableCell>
                    <TableCell className="hidden md:table-cell">
                      <PriorityBadge priority={i.priority} />
                    </TableCell>
                    <TableCell className="hidden lg:table-cell">{i.assignee?.full_name ?? <span className="text-muted-foreground">Unassigned</span>}</TableCell>
                    <TableCell className="hidden text-muted-foreground sm:table-cell">{formatRelative(i.created_at)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <Pagination page={page} pageSize={PAGE_SIZE} total={count ?? 0} basePath="/issues" params={{ status, mine: mine ? "1" : undefined }} />
        </div>
      )}
    </div>
  );
}
