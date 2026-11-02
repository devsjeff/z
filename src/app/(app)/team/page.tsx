import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { personMatches } from "@/lib/domain/workspace";
import { Ban, MapPin, MessageCircle, Phone, Search, ShieldCheck } from "lucide-react";
import { requireCapability } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { getPeopleNumbers } from "@/lib/queries/people-stats";
import { getAuthAccountInfo } from "@/lib/queries/account-invitations";
import {
  INVITATION_STATUS_LABELS,
  INVITATION_STATUS_TONE,
  invitationActions,
  invitationStatus,
  inviteLinkTtlSeconds,
  type InvitationStatus,
} from "@/lib/domain/invitations";
import { can, canManageRole, canRevokeAccess, manageableRoles, ROLE_DESCRIPTIONS, ROLE_LABELS, ROLES, type Role } from "@/lib/domain/roles";
import { formatMoney } from "@/lib/domain/money";
import { telLink, whatsappLink } from "@/lib/domain/contact";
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
  DeleteStaffAccountButton,
  EditAccountDialog,
  ResendInvitationButton,
  RevokeInvitationButton,
  RevokeStaffAccessButton,
  RestoreStaffAccessButton,
  CopyLoginLinkButton,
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

type Person = ProfileRow & { referral_code?: string | null; city?: string | null; district?: string | null; blocked_by_founder?: boolean };

const norm = (v: string | null | undefined) => (v ?? "").trim().toLowerCase();

function teamHref(params: Record<string, string | undefined>) {
  const q = new URLSearchParams(Object.entries(params).filter((e): e is [string, string] => Boolean(e[1])));
  const s = q.toString();
  return s ? `/team?${s}` : "/team";
}

export default async function TeamPage({ searchParams }: PageProps<"/team">) {
  const user = await requireCapability("accounts.manage");
  const sp = await searchParams;
  const roleFilter = readParam(sp.role);
  const cityFilter = readParam(sp.city);
  const districtFilter = readParam(sp.district);
  const q = (readParam(sp.q) ?? "").trim().slice(0, 80);
  const supabase = await createClient();
  const [{ data }, access, projects, authInfo] = await Promise.all([
    supabase.from("profiles").select("*").order("is_active", { ascending: false }).order("full_name"),
    supabase.from("client_project_access").select("user_id, project_id"),
    supabase.from("projects").select("id, reference, title, status").not("submitted_at", "is", null).neq("status", "cancelled").order("updated_at", { ascending: false }).limit(300),
    getAuthAccountInfo(),
  ]);
  const people = (data ?? []) as Person[];
  const numbers = await getPeopleNumbers(people);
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
  const ttl = inviteLinkTtlSeconds(process.env.AUTH_EMAIL_LINK_TTL_SECONDS);
  const statusOf = new Map<string, InvitationStatus | null>();
  for (const p of people) {
    const info = authInfo ? (authInfo.get(p.id) ?? { lastSignInAt: null, hasOwnSignIn: false }) : undefined;
    statusOf.set(
      p.id,
      invitationStatus(
        { isActive: p.is_active, lastInvitedAt: p.last_invited_at, inviteRevokedAt: p.invite_revoked_at, lastSignInAt: info?.lastSignInAt, hasOwnSignIn: info?.hasOwnSignIn },
        { ttlSeconds: ttl },
      ),
    );
  }
  const awaiting = (id: string) => ["pending", "expired"].includes(statusOf.get(id) ?? "");
  const active = people.filter((p) => p.is_active);
  const pendingCount = active.filter((p) => awaiting(p.id)).length;
  const isFounder = user.role === "founder";
  const viewing = Boolean(user.viewedBy);

  // Area filters: distinct cities, and districts within the chosen city.
  const cities = [...new Map(people.filter((p) => p.city).map((p) => [norm(p.city), p.city!.trim()])).values()].sort();
  const districts = [
    ...new Map(people.filter((p) => p.district && (!cityFilter || norm(p.city) === norm(cityFilter))).map((p) => [norm(p.district), p.district!.trim()])).values(),
  ].sort();
  const incomplete = active.filter((p) => (p.role !== "founder" && !p.phone) || ((p.role === "developer" || p.role === "sales") && (!p.city || !p.district)));

  const visible = people.filter((p) => {
    if (roleFilter === "inactive" && p.is_active) return false;
    if (roleFilter === "blocked" && !p.blocked_by_founder) return false;
    if (roleFilter === "invited" && !(p.is_active && awaiting(p.id))) return false;
    if (roleFilter === "incomplete" && !incomplete.includes(p)) return false;
    if (roleFilter && (ROLES as readonly string[]).includes(roleFilter) && p.role !== roleFilter) return false;
    if (cityFilter && norm(p.city) !== norm(cityFilter)) return false;
    if (districtFilter && norm(p.district) !== norm(districtFilter)) return false;
    // Phone matches on digits only (spaces and +91 do not matter); words can be in any order.
    if (q && !personMatches(p, q)) return false;
    return true;
  });
  const base = { role: roleFilter, city: cityFilter, district: districtFilter, q: q || undefined };

  return (
    <div className="grid gap-6">
      <PageHeader
        title="Team & accounts"
        description={
          isFounder
            ? "You control every account: add people, set emails and passwords, change roles, block access, or view the portal as anyone."
            : "Add and manage developer, sales and client logins. Only the founder can manage managers or unblock someone the founder blocked."
        }
        actions={!viewing && allowed.length > 0 ? <AddAccountDialog allowedRoles={allowed} /> : undefined}
      />

      {!clientsSupported && (
        <p className="rounded-xl border border-amber-900 bg-amber-950/60 p-3 text-sm text-amber-200">
          Client logins need the latest database update. Run <code className="font-mono">npx supabase db push</code> to enable them.
        </p>
      )}
      {incomplete.length > 0 && (
        <Link href={teamHref({ ...base, role: "incomplete" })} className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-sm hover:underline">
          {incomplete.length} active account(s) are missing a phone number{incomplete.some((p) => p.role === "developer" || p.role === "sales") ? " or city / district" : ""}. Show them →
        </Link>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {(["founder", "manager", "sales", "developer", "client"] as const).map((r) => (
          <StatCard key={r} label={r === "sales" ? "Sales agents" : `${ROLE_LABELS[r]}s`} value={active.filter((s) => s.role === r).length} hint="Active accounts" href={`/team?role=${r}`} />
        ))}
      </div>

      <div className="grid gap-3">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by role">
          {[
            ["", "Everyone"],
            ...ROLES.map((r) => [r, r === "sales" ? "Sales agents" : `${ROLE_LABELS[r]}s`]),
            ["invited", `Pending invites (${pendingCount})`],
            ["inactive", "Deactivated"],
            ["blocked", "Blocked by founder"],
          ].map(([value, label]) => (
            <Link
              key={value || "all"}
              href={teamHref({ ...base, role: value || undefined })}
              className={
                "rounded-full border px-4 py-1.5 text-sm font-medium transition-colors " +
                ((roleFilter ?? "") === value ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted")
              }
            >
              {label}
            </Link>
          ))}
        </div>
        <Form action="/team" className="flex flex-wrap items-end gap-2" role="search">
          {roleFilter && <input type="hidden" name="role" value={roleFilter} />}
          <label className="grid gap-1 text-xs text-muted-foreground">
            Search
            <span className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2" aria-hidden />
              <input name="q" defaultValue={q} placeholder="Name, phone or email" className="h-10 w-56 rounded-lg border bg-background pr-3 pl-8 text-sm text-foreground" />
            </span>
          </label>
          <label className="grid gap-1 text-xs text-muted-foreground">
            City
            <select name="city" defaultValue={cityFilter ?? ""} className="h-10 rounded-lg border bg-background px-3 text-sm text-foreground">
              <option value="">All cities</option>
              {cities.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1 text-xs text-muted-foreground">
            District
            <select name="district" defaultValue={districtFilter ?? ""} className="h-10 rounded-lg border bg-background px-3 text-sm text-foreground">
              <option value="">All districts</option>
              {districts.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </label>
          <button type="submit" className="h-10 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground">
            Apply
          </button>
          {(cityFilter || districtFilter || q) && (
            <Link href={teamHref({ role: roleFilter })} className="h-10 content-center px-2 text-sm text-muted-foreground hover:underline">
              Clear
            </Link>
          )}
        </Form>
        <p className="text-xs text-muted-foreground">
          Showing {visible.length} of {people.length}. Numbers are lifetime: sales = requests filed · deals shipped (completed) · customers · collected; developers = unfinished now ·
          completed · overdue; managers = assigned · completed · revisions asked.
        </p>
      </div>

      {!authInfo && (
        <p className="text-xs text-muted-foreground">Invitation status is unavailable right now (Supabase Auth could not be read). Accounts and actions still work.</p>
      )}

      <div className="overflow-x-auto rounded-2xl border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Person</TableHead>
              <TableHead>Role</TableHead>
              <TableHead className="hidden md:table-cell">Area</TableHead>
              <TableHead>Access</TableHead>
              <TableHead className="hidden lg:table-cell">Numbers (lifetime)</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {visible.map((s) => {
              const blockedForMe = Boolean(s.blocked_by_founder) && !isFounder;
              const manageable = canManageRole(user.role, s.role) && !viewing && !blockedForMe;
              const isSelf = s.id === user.id;
              const n = numbers.get(s.id);
              const status = statusOf.get(s.id) ?? null;
              const onboarding = invitationActions({ actorRole: user.role, targetRole: s.role, isSelf, isActive: s.is_active, status, readOnly: viewing || blockedForMe });
              const lastSignIn = authInfo?.get(s.id)?.lastSignInAt;
              return (
                <TableRow key={s.id} className={s.is_active ? undefined : "opacity-60"}>
                  <TableCell>
                    <p className="font-medium">
                      {s.full_name}
                      {isSelf && <span className="ml-1 text-xs text-muted-foreground">(you)</span>}
                    </p>
                    <p className="text-xs text-muted-foreground">{s.email}</p>
                    <p className="font-mono text-[10px] text-muted-foreground" title={s.id}>
                      ID {s.id}
                    </p>
                    {s.phone ? (
                      <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs">
                        <a href={telLink(s.phone) ?? undefined} className="inline-flex items-center gap-1 hover:underline">
                          <Phone className="size-3" /> {s.phone}
                        </a>
                        {whatsappLink(s.phone) && (
                          <a href={whatsappLink(s.phone)!} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-emerald-400 hover:underline">
                            <MessageCircle className="size-3" /> WhatsApp
                          </a>
                        )}
                      </p>
                    ) : (
                      s.role !== "founder" && <p className="mt-0.5 text-xs text-amber-400">Phone missing</p>
                    )}
                  </TableCell>
                  <TableCell>
                    <ToneBadge tone={ROLE_TONE[s.role]}>{ROLE_LABELS[s.role]}</ToneBadge>
                  </TableCell>
                  <TableCell className="hidden text-sm md:table-cell">
                    {s.city || s.district ? (
                      <Link href={teamHref({ city: s.city ?? undefined, district: s.district ?? undefined })} className="inline-flex items-center gap-1 hover:underline">
                        <MapPin className="size-3.5 text-muted-foreground" />
                        {[s.city, s.district].filter(Boolean).join(", ")}
                      </Link>
                    ) : s.role === "developer" || s.role === "sales" ? (
                      <span className="text-xs text-amber-400">City missing</span>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-col items-start gap-1">
                      {status === "revoked" ? (
                        <ToneBadge tone={INVITATION_STATUS_TONE.revoked}>
                          {INVITATION_STATUS_LABELS.revoked} {formatDate(s.invite_revoked_at)}
                        </ToneBadge>
                      ) : (
                        <>
                          {s.is_active ? (
                            <ToneBadge tone="success">Active</ToneBadge>
                          ) : s.blocked_by_founder ? (
                            <ToneBadge tone="danger">
                              <Ban className="mr-1 inline size-3" />
                              Blocked by founder
                            </ToneBadge>
                          ) : (
                            <ToneBadge tone="muted">Deactivated {formatDate(s.deactivated_at)}</ToneBadge>
                          )}
                          {status && (
                            <ToneBadge tone={INVITATION_STATUS_TONE[status]}>
                              {INVITATION_STATUS_LABELS[status]}
                              {status !== "accepted" && s.last_invited_at ? ` · sent ${formatDate(s.last_invited_at)}` : ""}
                            </ToneBadge>
                          )}
                          {status === "accepted" && lastSignIn && <span className="text-xs text-muted-foreground">Last sign-in {formatDate(lastSignIn)}</span>}
                        </>
                      )}
                    </div>
                  </TableCell>
                  <TableCell className="hidden text-sm tabular-nums lg:table-cell">
                    {s.role === "sales" && n ? (
                      <span title="Requests filed · deals shipped · customers · collected">
                        {n.primary} filed · <strong>{n.completed} shipped</strong> · {n.secondary} customers · {formatMoney(n.collected)}
                      </span>
                    ) : s.role === "developer" && n ? (
                      <span title="Unfinished now · completed · overdue">
                        {n.primary} active · <strong>{n.completed} completed</strong>
                        {n.secondary ? <span className="text-destructive"> · {n.secondary} overdue</span> : null}
                      </span>
                    ) : (s.role === "manager" || s.role === "founder") && n ? (
                      <span title="Projects assigned · completed · revisions asked">
                        {n.primary} assigned · <strong>{n.completed} completed</strong> · {n.secondary} revisions
                      </span>
                    ) : s.role === "client" ? (
                      `${accessByUser.get(s.id)?.length ?? 0} project(s)`
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex flex-wrap justify-end gap-1">
                      {isFounder && !viewing && s.is_active && !isSelf && ["manager", "developer", "sales"].includes(s.role) && (
                        <ViewAsButton userId={s.id} name={s.full_name} />
                      )}
                      {isFounder && !viewing && s.is_active && !isSelf && s.role !== "founder" && (
                        <RevokeStaffAccessButton userId={s.id} name={s.full_name} role={s.role} phone={s.phone ?? ""} city={s.city ?? ""} district={s.district ?? ""} />
                      )}
                      {!s.is_active && !viewing && !isSelf && canRevokeAccess(user.role, s.role) && !blockedForMe && (
                        <>
                          <RestoreStaffAccessButton userId={s.id} name={s.full_name} role={s.role} phone={s.phone ?? ""} city={s.city ?? ""} district={s.district ?? ""} />
                          {/* Permanent deletion is founder-only (also enforced in the database). */}
                          {isFounder && <DeleteStaffAccountButton userId={s.id} name={s.full_name} role={s.role} />}
                        </>
                      )}
                      {manageable && s.role === "client" && clientsSupported && (
                        <ClientProjectsDialog userId={s.id} name={s.full_name} granted={accessByUser.get(s.id) ?? []} available={available} />
                      )}
                      {(manageable || (isSelf && isFounder)) && (
                        <>
                          <SetPasswordDialog userId={s.id} name={s.full_name} />
                          {s.is_active && !isSelf && <CopyLoginLinkButton userId={s.id} name={s.full_name} />}
                          <ChangeEmailDialog userId={s.id} currentEmail={s.email} />
                        </>
                      )}
                      {onboarding.resend && <ResendInvitationButton userId={s.id} email={s.email} expired={status === "expired"} />}
                      {onboarding.revoke && <RevokeInvitationButton userId={s.id} name={s.full_name} email={s.email} />}
                      {onboarding.accessLink && <SendAccessLinkButton userId={s.id} email={s.email} />}
                      {manageable && (
                        <EditAccountDialog
                          userId={s.id}
                          isSelf={isSelf}
                          canChangeAccess={canRevokeAccess(user.role, s.role) && !viewing && !blockedForMe}
                          allowedRoles={manageableRoles(user.role)}
                          initial={{ role: s.role, isActive: s.is_active, fullName: s.full_name, phone: s.phone ?? "", city: s.city ?? "", district: s.district ?? "" }}
                          key={`${s.id}:${s.role}:${s.is_active}`}
                        />
                      )}
                      {blockedForMe && <span className="px-2 text-xs text-muted-foreground">Blocked by founder — founder only</span>}
                      {!manageable && !blockedForMe && !isSelf && <span className="px-2 text-xs text-muted-foreground">Founder only</span>}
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
        <p className="text-xs text-muted-foreground">
          When the founder deactivates someone, they are <strong>blocked by founder</strong>: managers cannot reactivate them, edit them, reset their password or change
          their email. Every change is recorded in the audit log.
        </p>
        {can(user.role, "staff.viewAs") && (
          <p className="text-xs text-muted-foreground">
            Founder tip: “View as” shows the portal exactly as that person sees it (read-only). Use the “Exit” button in the purple bar to return.
          </p>
        )}
      </section>
    </div>
  );
}
