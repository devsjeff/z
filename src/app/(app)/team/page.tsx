import type { Metadata } from "next";
import { requireCapability } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { ROLE_LABELS } from "@/lib/domain/roles";
import { formatDate } from "@/lib/format";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PageHeader, StatCard } from "@/components/page-header";
import { ToneBadge } from "@/components/status-badges";
import type { ProfileRow } from "@/lib/types";
import { EditStaffDialog, InviteStaffDialog, SendAccessLinkButton } from "./team-controls";

export const metadata: Metadata = { title: "Team" };

export default async function TeamPage() {
  const user = await requireCapability("staff.manage");
  const supabase = await createClient();
  const [{ data }, { data: workload }] = await Promise.all([
    supabase.from("profiles").select("id, email, full_name, role, phone, is_active, created_at, last_invited_at, deactivated_at").order("is_active", { ascending: false }).order("full_name"),
    supabase.from("projects").select("developer_id").not("status", "in", "(completed,cancelled,delivered,draft)").not("developer_id", "is", null),
  ]);
  const staff = (data ?? []) as ProfileRow[];
  const load = new Map<string, number>();
  for (const w of workload ?? []) load.set(w.developer_id as string, (load.get(w.developer_id as string) ?? 0) + 1);
  const active = staff.filter((s) => s.is_active);

  return (
    <div className="grid gap-6">
      <PageHeader title="Team" description="Invite staff, change roles and control access. Passwords are never visible to anyone." actions={<InviteStaffDialog />} />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {(["founder", "manager", "sales", "developer"] as const).map((r) => (
          <StatCard key={r} label={`${ROLE_LABELS[r]}s`} value={active.filter((s) => s.role === r).length} hint="Active accounts" />
        ))}
      </div>
      <div className="overflow-hidden rounded-xl border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Role</TableHead>
              <TableHead>Access</TableHead>
              <TableHead className="hidden md:table-cell">Active projects</TableHead>
              <TableHead className="hidden lg:table-cell">Joined</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {staff.map((s) => (
              <TableRow key={s.id} className={s.is_active ? undefined : "opacity-60"}>
                <TableCell>
                  <p className="font-medium">
                    {s.full_name}
                    {s.id === user.id && <span className="ml-1 text-xs text-muted-foreground">(you)</span>}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {s.email}
                    {s.phone ? ` · ${s.phone}` : ""}
                  </p>
                </TableCell>
                <TableCell>{ROLE_LABELS[s.role]}</TableCell>
                <TableCell>{s.is_active ? <ToneBadge tone="success">Active</ToneBadge> : <ToneBadge tone="muted">Deactivated {formatDate(s.deactivated_at)}</ToneBadge>}</TableCell>
                <TableCell className="hidden tabular-nums md:table-cell">{s.role === "developer" ? (load.get(s.id) ?? 0) : "—"}</TableCell>
                <TableCell className="hidden text-muted-foreground lg:table-cell">{formatDate(s.created_at)}</TableCell>
                <TableCell className="text-right">
                  <div className="flex justify-end gap-1">
                    {s.is_active && s.id !== user.id && <SendAccessLinkButton userId={s.id} email={s.email} />}
                    <EditStaffDialog
                      userId={s.id}
                      isSelf={s.id === user.id}
                      initial={{ role: s.role, isActive: s.is_active, fullName: s.full_name, phone: s.phone ?? "" }}
                    />
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
