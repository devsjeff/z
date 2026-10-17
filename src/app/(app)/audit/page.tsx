import type { Metadata } from "next";
import Form from "next/form";
import { ScrollText } from "lucide-react";
import { requireCapability } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { formatDateTime } from "@/lib/format";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/forms/native-select";
import { EmptyState, PageHeader } from "@/components/page-header";
import { Pagination, readPage, readParam } from "@/components/pagination";
import type { AuditRow } from "@/lib/types";

export const metadata: Metadata = { title: "Audit log" };

const PAGE_SIZE = 50;
const ENTITY_TYPES = ["project", "payment", "refund_request", "payment_issue", "profile", "app_setting", "maintenance_run"];

export default async function AuditPage({ searchParams }: PageProps<"/audit">) {
  await requireCapability("audit.view");
  const sp = await searchParams;
  const entity = readParam(sp.entity);
  const action = readParam(sp.action)?.replace(/[^a-z_.]/g, "");
  const page = readPage(sp.page);
  const supabase = await createClient();
  let query = supabase
    .from("audit_logs")
    .select("id, action, entity_type, entity_id, metadata, created_at, actor:profiles!audit_logs_actor_id_fkey(id, full_name)", { count: "exact" });
  if (entity && ENTITY_TYPES.includes(entity)) query = query.eq("entity_type", entity);
  if (action) query = query.ilike("action", `${action}%`);
  const { data, count } = await query.order("created_at", { ascending: false }).range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  const rows = (data ?? []) as unknown as AuditRow[];

  return (
    <div className="grid gap-6">
      <PageHeader title="Audit log" description="Append-only record of important actions. Entries cannot be edited or deleted — not even by the founder." />
      <Form action="/audit" className="flex flex-wrap items-end gap-3 rounded-xl border bg-card p-4">
        <div className="grid gap-1.5">
          <Label htmlFor="entity">Record type</Label>
          <NativeSelect id="entity" name="entity" defaultValue={entity ?? ""} className="w-48">
            <option value="">All</option>
            {ENTITY_TYPES.map((e) => (
              <option key={e} value={e}>
                {e.replaceAll("_", " ")}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="action">Action starts with</Label>
          <Input id="action" name="action" defaultValue={action} placeholder="e.g. payment. or refund." className="w-56" />
        </div>
        <Button type="submit" variant="secondary">Apply</Button>
      </Form>
      {rows.length === 0 ? (
        <EmptyState icon={ScrollText} title="No audit entries" />
      ) : (
        <div className="grid gap-3">
          <div className="overflow-hidden rounded-xl border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>When</TableHead>
                  <TableHead>Who</TableHead>
                  <TableHead>Action</TableHead>
                  <TableHead className="hidden md:table-cell">Details</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="whitespace-nowrap text-muted-foreground">{formatDateTime(r.created_at)}</TableCell>
                    <TableCell>{r.actor?.full_name ?? <span className="text-muted-foreground">System / provider</span>}</TableCell>
                    <TableCell>
                      <span className="font-mono text-xs">{r.action}</span>
                      <p className="text-xs text-muted-foreground">{r.entity_type.replaceAll("_", " ")}</p>
                    </TableCell>
                    <TableCell className="hidden max-w-md md:table-cell">
                      <code className="block truncate text-xs text-muted-foreground" title={JSON.stringify(r.metadata)}>
                        {JSON.stringify(r.metadata)}
                      </code>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <Pagination page={page} pageSize={PAGE_SIZE} total={count ?? 0} basePath="/audit" params={{ entity, action }} />
        </div>
      )}
    </div>
  );
}
