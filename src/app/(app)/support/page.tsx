import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { Headset, Plus } from "lucide-react";
import { requireCapability } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { developerProjectIds, NO_PROJECT } from "@/lib/queries/projects";
import { formatRelative } from "@/lib/format";
import {
  OPEN_TICKET_STATUSES,
  TICKET_KIND_SHORT,
  TICKET_KINDS,
  TICKET_STATUS_LABELS,
  TICKET_STATUS_TONE,
  TICKET_STATUSES,
  type TicketKind,
  type TicketRow,
  type TicketStatus,
} from "@/lib/domain/support";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { NativeSelect } from "@/components/forms/native-select";
import { EmptyState, PageHeader, StatCard } from "@/components/page-header";
import { PriorityBadge, ToneBadge } from "@/components/status-badges";
import { readParam } from "@/components/pagination";
import { DbUpdateNotice, isMissingSchema } from "@/components/db-update-notice";

export const metadata: Metadata = { title: "Support desk" };

type Row = TicketRow & {
  project: { id: string; reference: string; title: string } | null;
  assignee: { full_name: string } | null;
  creator: { full_name: string; role: string } | null;
};

export default async function SupportPage({ searchParams }: PageProps<"/support">) {
  const user = await requireCapability("support.view");
  const sp = await searchParams;
  const status = readParam(sp.status) ?? "open_all";
  const kind = readParam(sp.kind);
  const mine = readParam(sp.mine) === "1";
  const supabase = await createClient();

  // Explicit scoping for developers / sales (also makes the founder's "view as" accurate).
  let scopedProjects: string[] | null = null;
  if (user.role === "developer" || user.role === "sales") {
    if (user.role === "developer") scopedProjects = await developerProjectIds(user.id);
    else {
      const { data } = await supabase.from("projects").select("id").eq("sales_agent_id", user.id);
      scopedProjects = (data ?? []).map((p) => p.id).concat(NO_PROJECT);
    }
  }

  let query = supabase
    .from("support_tickets")
    .select(
      "*, project:projects(id, reference, title), assignee:profiles!support_tickets_assigned_to_fkey(full_name), creator:profiles!support_tickets_created_by_fkey(full_name, role)",
    );
  if (status === "open_all") query = query.in("status", OPEN_TICKET_STATUSES);
  else if ((TICKET_STATUSES as readonly string[]).includes(status)) query = query.eq("status", status);
  if (kind && (TICKET_KINDS as readonly string[]).includes(kind)) query = query.eq("kind", kind);
  if (mine) query = query.eq("assigned_to", user.id);
  if (scopedProjects) query = query.in("project_id", scopedProjects);
  let summaryQuery = supabase.from("support_tickets").select("status, kind, created_at, resolved_at");
  if (scopedProjects) summaryQuery = summaryQuery.in("project_id", scopedProjects);

  const [{ data, error }, summary] = await Promise.all([query.order("updated_at", { ascending: false }).limit(200), summaryQuery]);

  if (isMissingSchema(error) || isMissingSchema(summary.error)) {
    return (
      <div className="grid gap-6">
        <PageHeader title="Support desk" description="Client bugs, questions, remote-support and change requests." />
        <DbUpdateNotice feature="The support desk" />
      </div>
    );
  }
  const rows = (data ?? []) as unknown as Row[];
  const all = (summary.data ?? []) as { status: TicketStatus; kind: TicketKind; created_at: string; resolved_at: string | null }[];
  const resolved = all.filter((t) => t.resolved_at);
  const avgHours = resolved.length
    ? Math.round(resolved.reduce((s, t) => s + (new Date(t.resolved_at!).getTime() - new Date(t.created_at).getTime()), 0) / resolved.length / 3_600_000)
    : null;
  const openCount = all.filter((t) => OPEN_TICKET_STATUSES.includes(t.status)).length;

  return (
    <div className="grid gap-6">
      <PageHeader
        title="Support desk"
        description="Every bug, question, remote-support and change request from clients and the team, with a live summary."
        actions={
          <Button asChild>
            <Link href="/support/new">
              <Plus /> New request
            </Link>
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Open requests" value={openCount} tone={openCount ? "warning" : "default"} href="/support" />
        <StatCard label="Waiting on client" value={all.filter((t) => t.status === "waiting_on_client").length} href="/support?status=waiting_on_client" />
        <StatCard label="Resolved" value={all.filter((t) => t.status === "resolved" || t.status === "closed").length} href="/support?status=resolved" />
        <StatCard label="Average time to resolve" value={avgHours === null ? "—" : avgHours < 48 ? `${avgHours} h` : `${Math.round(avgHours / 24)} days`} hint="From request to resolved" />
      </div>

      <section className="grid gap-3 rounded-2xl border bg-card p-5">
        <h2 className="font-semibold">Requests by type</h2>
        <div className="grid gap-2 sm:grid-cols-5">
          {TICKET_KINDS.map((k) => {
            const total = all.filter((t) => t.kind === k).length;
            const open = all.filter((t) => t.kind === k && OPEN_TICKET_STATUSES.includes(t.status)).length;
            const max = Math.max(1, ...TICKET_KINDS.map((x) => all.filter((t) => t.kind === x).length));
            return (
              <Link key={k} href={`/support?status=all&kind=${k}`} className="grid gap-2 rounded-xl bg-muted/60 p-3 hover:bg-muted">
                <span className="text-sm font-medium">{TICKET_KIND_SHORT[k]}</span>
                <span className="text-2xl font-bold tabular-nums">{total}</span>
                <span className="h-1.5 rounded-full bg-background">
                  <span className="block h-1.5 rounded-full bg-primary" style={{ width: `${(total / max) * 100}%` }} />
                </span>
                <span className="text-xs text-muted-foreground">{open} open</span>
              </Link>
            );
          })}
        </div>
      </section>

      <Form action="/support" className="flex flex-wrap items-end gap-3 rounded-2xl border bg-card p-4">
        <div className="grid gap-1.5">
          <Label htmlFor="status">Status</Label>
          <NativeSelect id="status" name="status" defaultValue={status} className="w-52">
            <option value="open_all">All open</option>
            <option value="all">Everything</option>
            {TICKET_STATUSES.map((s) => (
              <option key={s} value={s}>
                {TICKET_STATUS_LABELS[s]}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="kind">Type</Label>
          <NativeSelect id="kind" name="kind" defaultValue={kind ?? ""} className="w-44">
            <option value="">Any type</option>
            {TICKET_KINDS.map((k) => (
              <option key={k} value={k}>
                {TICKET_KIND_SHORT[k]}
              </option>
            ))}
          </NativeSelect>
        </div>
        <label className="flex h-8 items-center gap-2 text-sm">
          <input type="checkbox" name="mine" value="1" defaultChecked={mine} className="size-4 accent-[var(--primary)]" />
          Assigned to me
        </label>
        <Button type="submit" variant="secondary">
          Apply
        </Button>
      </Form>

      {rows.length === 0 ? (
        <EmptyState icon={Headset} title="No requests here" description="Client requests appear here as soon as they are raised from the client portal." />
      ) : (
        <div className="overflow-hidden rounded-2xl border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Request</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="hidden md:table-cell">Priority</TableHead>
                <TableHead className="hidden lg:table-cell">From</TableHead>
                <TableHead className="hidden lg:table-cell">Assigned</TableHead>
                <TableHead className="hidden sm:table-cell">Updated</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((t) => (
                <TableRow key={t.id}>
                  <TableCell className="max-w-96">
                    <Link href={`/support/${t.id}`} className="font-medium hover:underline">
                      {t.title}
                    </Link>
                    <p className="text-xs text-muted-foreground">
                      {t.reference} · {TICKET_KIND_SHORT[t.kind]} · {t.project?.title ?? "—"}
                    </p>
                  </TableCell>
                  <TableCell>
                    <ToneBadge tone={TICKET_STATUS_TONE[t.status]}>{TICKET_STATUS_LABELS[t.status]}</ToneBadge>
                  </TableCell>
                  <TableCell className="hidden md:table-cell">
                    <PriorityBadge priority={t.priority} />
                  </TableCell>
                  <TableCell className="hidden text-sm lg:table-cell">
                    {t.creator?.full_name ?? "—"}
                    {t.creator?.role === "client" && <span className="ml-1 text-xs text-primary">client</span>}
                  </TableCell>
                  <TableCell className="hidden text-sm lg:table-cell">{t.assignee?.full_name ?? <span className="text-muted-foreground">Unassigned</span>}</TableCell>
                  <TableCell className="hidden text-muted-foreground sm:table-cell">{formatRelative(t.updated_at)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
