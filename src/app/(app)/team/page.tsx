import type { Metadata } from "next";
import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { requireCapability } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { can, canManageRole, manageableRoles, ROLE_DESCRIPTIONS, ROLE_LABELS, ROLES, type Role } from "@/lib/domain/roles";
import { formatDate } from "@/lib/format";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PageHeader, StatCard } from "@/components/page-header";
import { ToneBadge } from "@/components/status-badges";
import { readParam } from "@/components/pagination";
import type { ProfileRow } from "@/lib/types";
import {
  AddAccountDialog,
  ChangeEmailDialog,
  ClientProjectsDialog,
  EditAccountDialog,
  SendAccessLinkButton,
  SetPasswordDialog,
  ViewAsButton,
} from "./team-controls";

export const metadata: Metadata = { title: "Team & accounts" };

const ROLE_TONE: Record<Role, "danger" | "warning" | "info" | "success" | "neutral"> = {
  founder: "danger",
  manager: "warning",
  sales: "info",
  developer: "success",
  client: "neutral",
};

export default async function TeamPage({ searchParams }: PageProps<"/team">) {
  const user = await requireCapability("accounts.manage");
  const roleFilter = readParam((await searchParams).role);
  const supabase = await createClient();
  const [{ data }, { data: workload }, access, projects] = await Promise.all([
    supabase.from("profiles").select("*").order("is_active", { ascending: false }).order("full_name"),
    supabase.from("projects").select("developer_id").not("status", "in", "(completed,cancelled,delivered,draft)").not("developer_id", "is", null),
    supabase.from("client_project_access").select("user_id, project_id"),
    supabase.from("projects").select("id, reference, title, status").not("submitted_at", "is", null).neq("status", "cancelled").order("updated_at", { ascending: false }).limit(300),
  ]);
  const people = (data ?? []) as (ProfileRow & { referral_code?: string | null })[];
  const load = new Map<string, number>();
  for (const w of workload ?? []) load.set(w.developer_id as string, (load.get(w.developer_id as string) ?? 0) + 1);
  const projectLabel = new Map((projects.data ?? []).map((p) => [p.id, `${p.reference} · ${p.title}`]));
  const available = (projects.data ?? []).map((p) => ({ id: p.id, label: `${p.reference} · ${p.title}` }));
  const accessByUser = new Map<string, { id: string; label: string }[]>();
  for (const a of access.data ?? []) {
    const list = accessByUser.get(a.user_id) ?? [];
    list.push({ id: a.project_id, label: projectLabel.get(a.project_id) ?? a.project_id });
    accessByUser.set(a.user_id, list);
  }
  const clientsSupported = !access.error;
  const allowed = manageableRoles(user.role).filter((r) => r !== "client" || clientsSupported);
  const active = people.filter((p) => p.is_active);
  const visible = people.filter((p) =>
    roleFilter === "inactive" ? !p.is_active : roleFilter && (ROLES as readonly string[]).includes(roleFilter) ? p.role === roleFilter : true,
  );
  const isFounder = user.role === "founder";
  const viewing = Boolean(user.viewedBy);

  return (
    <div className="grid gap-6">
      <PageHeader
        title="Team & accounts"
        description={
          isFounder
            ? "You control every account: add people, set emails and passwords, change roles, remove access, or view the portal as anyone."
            : "Add and manage developer, sales and client logins. Only the founder can manage managers."
        }
        actions={!viewing && allowed.length > 0 ? <AddAccountDialog allowedRoles={allowed} /> : undefined}
      />

      {!clientsSupported && (
        <p className="rounded-xl border border-amber-900 bg-amber-950/60 p-3 text-sm text-amber-200">
          Client logins need the latest database update. Run <code className="font-mono">npx supabase db push</code> to enable them.
        </p>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {(["founder", "manager", "sales", "developer", "client"] as const).map((r) => (
          <StatCard key={r} label={r === "sales" ? "Sales agents" : `${ROLE_LABELS[r]}s`} value={active.filter((s) => s.role === r).length} hint="Active accounts" href={`/team?role=${r}`} />
        ))}
      </div>

      <div className="flex flex-wrap gap-2" role="group" aria-label="Filter accounts">
        {[["", "Everyone"], ...ROLES.map((r) => [r, r === "sales" ? "Sales agents" : `${ROLE_LABELS[r]}s`]), ["inactive", "Deactivated"]].map(([value, label]) => (
          <Link
            key={value || "all"}
            href={value ? `/team?role=${value}` : "/team"}
            className={
              "rounded-full border px-4 py-1.5 text-sm font-medium transition-colors " +
              ((roleFilter ?? "") === value ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted")
            }
          >
            {label}
          </Link>
        ))}
      </div>

      <div className="overflow-hidden rounded-2xl border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Person</TableHead>
              <TableHead>Role</TableHead>
              <TableHead>Access</TableHead>
              <TableHead className="hidden md:table-cell">Workload</TableHead>
              <TableHead className="hidden lg:table-cell">Joined</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {visible.map((s) => {
              const manageable = canManageRole(user.role, s.role) && !viewing;
              const isSelf = s.id === user.id;
              return (
                <TableRow key={s.id} className={s.is_active ? undefined : "opacity-60"}>
                  <TableCell>
                    <p className="font-medium">
                      {s.full_name}
                      {isSelf && <span className="ml-1 text-xs text-muted-foreground">(you)</span>}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {s.email}
                      {s.phone ? ` · ${s.phone}` : ""}
                    </p>
                  </TableCell>
                  <TableCell>
                    <ToneBadge tone={ROLE_TONE[s.role]}>{ROLE_LABELS[s.role]}</ToneBadge>
                  </TableCell>
                  <TableCell>
                    {s.is_active ? <ToneBadge tone="success">Active</ToneBadge> : <ToneBadge tone="muted">Deactivated {formatDate(s.deactivated_at)}</ToneBadge>}
                  </TableCell>
                  <TableCell className="hidden text-sm tabular-nums md:table-cell">
                    {s.role === "developer" ? `${load.get(s.id) ?? 0} active project(s)` : s.role === "client" ? `${accessByUser.get(s.id)?.length ?? 0} project(s)` : "—"}
                  </TableCell>
                  <TableCell className="hidden text-muted-foreground lg:table-cell">{formatDate(s.created_at)}</TableCell>
                  <TableCell className="text-right">
                    <div className="flex flex-wrap justify-end gap-1">
                      {isFounder && !viewing && s.is_active && !isSelf && ["manager", "developer", "sales"].includes(s.role) && (
                        <ViewAsButton userId={s.id} name={s.full_name} />
                      )}
                      {manageable && s.role === "client" && clientsSupported && (
                        <ClientProjectsDialog userId={s.id} name={s.full_name} granted={accessByUser.get(s.id) ?? []} available={available} />
                      )}
                      {(manageable || (isSelf && isFounder)) && (
                        <>
                          <SetPasswordDialog userId={s.id} name={s.full_name} />
                          <ChangeEmailDialog userId={s.id} currentEmail={s.email} />
                        </>
                      )}
                      {manageable && s.is_active && !isSelf && <SendAccessLinkButton userId={s.id} email={s.email} />}
                      {manageable && (
                        <EditAccountDialog
                          userId={s.id}
                          isSelf={isSelf}
                          allowedRoles={manageableRoles(user.role)}
                          initial={{ role: s.role, isActive: s.is_active, fullName: s.full_name, phone: s.phone ?? "" }}
                        />
                      )}
                      {!manageable && !isSelf && <span className="px-2 text-xs text-muted-foreground">Founder only</span>}
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
            {visible.length === 0 && (
              <TableRow>
                <TableCell colSpan={6} className="py-10 text-center text-sm text-muted-foreground">
                  No accounts in this view.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      <section className="grid gap-3 rounded-2xl border bg-card p-5">
        <h2 className="flex items-center gap-2 font-semibold">
          <ShieldCheck className="size-4 text-primary" /> Who can do what
        </h2>
        <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {ROLES.map((r) => (
            <div key={r} className="rounded-xl bg-muted/60 p-3">
              <dt className="text-sm font-semibold">{ROLE_LABELS[r]}</dt>
              <dd className="mt-1 text-xs text-muted-foreground">{ROLE_DESCRIPTIONS[r]}</dd>
            </div>
          ))}
        </dl>
        {can(user.role, "staff.viewAs") && (
          <p className="text-xs text-muted-foreground">
            Founder tip: “View as” shows the portal exactly as that person sees it (read-only). Use the “Exit” button in the purple bar to return.
          </p>
        )}
      </section>
    </div>
  );
}
