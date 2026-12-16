import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { Copy, Inbox, Plus, Search } from "lucide-react";
import { cn } from "cn";
import { requireCapability } from "@/lib/auth/session";
import { can } from "@/lib/domain/roles";
import { createClient } from "@/lib/supabase/server";
import { CATEGORY_LABELS } from "@/lib/domain/page-templates";
import { formatDate, formatRelative, isoDateFromToday, sanitizeSearch, todayIso } from "@/lib/format";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { NativeSelect } from "@/components/forms/native-select";
import { EmptyState, PageHeader, StatCard } from "@/components/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ToneBadge } from "@/components/status-badges";
import { readParam } from "@/components/pagination";
import { DbUpdateNotice, isMissingSchema } from "@/components/db-update-notice";
import {
  LEAD_STATUSES,
  LEAD_REQUEST_TYPE_LABELS,
  LEAD_REQUEST_TYPES,
  LEAD_STATUS_LABELS,
  SALES_LEAD_STATUS_LABELS,
  LEAD_STATUS_TONE as STATUS_TONE,
  OPEN_LEAD_STATUSES,
  SERVICE_LABELS,
  SOURCE_LABELS,
  followUpState,
  isOpenLead,
  salesNotebookCounts,
  type LeadRow,
} from "@/lib/domain/leads";

export const metadata: Metadata = { title: "Clients" };

const LIST_SELECT = "*, agent:profiles!leads_referred_by_fkey(full_name), assignee:profiles!leads_assigned_to_fkey(full_name)";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

interface SummaryRow {
  status: string;
  source: string;
  request_type: "project" | "discussion";
  phone_key: string;
  follow_up_on: string | null;
}

export default async function LeadsPage({ searchParams }: PageProps<"/leads">) {
  const user = await requireCapability("leads.view");
  const statusLabels = user.role === "sales" ? SALES_LEAD_STATUS_LABELS : LEAD_STATUS_LABELS;
  const sp = await searchParams;
  const status = readParam(sp.status) ?? "open";
  const due = readParam(sp.due) ?? "";
  const owner = readParam(sp.owner) ?? "";
  const source = readParam(sp.source) ?? "";
  const requestType = readParam(sp.request) ?? "";
  const q = sanitizeSearch(readParam(sp.q) ?? "");
  const manager = can(user.role, "leads.manage");
  // Open attribution conflicts (founder/manager only; 0 before the migration is applied).
  const openReviews = can(user.role, "project.attribution")
    ? ((await (await createClient()).from("attribution_reviews").select("id", { count: "exact", head: true }).eq("status", "open")).count ?? 0)
    : 0;
  const today = todayIso();
  const supabase = await createClient();

  let query = supabase.from("leads").select(LIST_SELECT).limit(300);
  query = due ? query.order("follow_up_on", { ascending: true, nullsFirst: false }) : query.order("created_at", { ascending: false });
  if (status === "open" || due) query = query.in("status", [...OPEN_LEAD_STATUSES]);
  else if ((LEAD_STATUSES as readonly string[]).includes(status)) query = query.eq("status", status);
  if (due === "overdue") query = query.lt("follow_up_on", today);
  else if (due === "today") query = query.eq("follow_up_on", today);
  else if (due === "week") query = query.gte("follow_up_on", today).lte("follow_up_on", isoDateFromToday(7));
  else if (due === "upcoming") query = query.gte("follow_up_on", isoDateFromToday(1));
  else if (due === "none") query = query.is("follow_up_on", null);
  if (owner === "me") query = query.eq("assigned_to", user.id);
  else if (owner === "unassigned" && manager) query = query.is("assigned_to", null);
  else if (UUID.test(owner) && manager) query = query.eq("assigned_to", owner);
  if (source in SOURCE_LABELS) query = query.eq("source", source);
  if ((LEAD_REQUEST_TYPES as readonly string[]).includes(requestType)) query = query.eq("request_type", requestType);
  if (q) {
    const digits = q.replace(/\D/g, "");
    const terms = ["name", "business_name", "reference", "city", "email"].map((c) => `${c}.ilike.%${q}%`);
    if (digits.length >= 4) terms.push(`phone_key.like.%${digits.slice(-10)}%`);
    query = query.or(terms.join(","));
  }

  // RLS already limits sales agents to enquiries they referred, added or own.
  const summaryQuery = supabase.from("leads").select("status, source, request_type, phone_key, follow_up_on").limit(5000);
  const [{ data, error }, summary, { data: staff }] = await Promise.all([
    query,
    summaryQuery,
    manager ? supabase.from("profiles").select("id, full_name").eq("is_active", true).in("role", ["sales", "manager", "founder"]).order("full_name") : Promise.resolve({ data: [] }),
  ]);

  if (isMissingSchema(error) || isMissingSchema(summary.error)) {
    return (
      <div className="grid gap-6">
        <PageHeader title={user.role === "sales" ? "My customers" : "Customers"} description="Your registered customers and follow-ups." />
        <DbUpdateNotice feature="Enquiry follow-ups" />
      </div>
    );
  }
  const rows = (data ?? []) as unknown as LeadRow[];
  const all = (summary.data ?? []) as SummaryRow[];
  const open = all.filter((l) => isOpenLead(l.status));
  const overdue = open.filter((l) => l.follow_up_on && l.follow_up_on < today).length;
  const dueToday = open.filter((l) => l.follow_up_on === today).length;
  const won = all.filter((l) => l.status === "won").length;
  const callRequests = all.filter((l) => l.request_type === "discussion" && isOpenLead(l.status)).length;
  const notebook = salesNotebookCounts(all, today);
  const phoneCounts = new Map<string, number>();
  for (const l of all) phoneCounts.set(l.phone_key, (phoneCounts.get(l.phone_key) ?? 0) + 1);
  const filtered = Boolean(q || due || owner || source || requestType || status !== "open");

  const stageHref = (s: string) => {
    const p = new URLSearchParams();
    p.set("status", s);
    if (q) p.set("q", q);
    if (owner) p.set("owner", owner);
    if (source) p.set("source", source);
    if (requestType) p.set("request", requestType);
    return `/leads?${p.toString()}`;
  };

  return (
    <div className="grid gap-6">
      <PageHeader
        title={user.role === "sales" ? "My customers" : "Customers"}
        description={
          user.role === "sales"
            ? "Keep the people you speak with in one place. Save a note now, follow up later, and start a website request when they are ready."
            : "Your sales pipeline: website quote requests, referral-link enquiries and ones the team added. Source details are internal."
        }
        actions={
          <>
            {can(user.role, "project.attribution") && (
              <Button asChild variant={openReviews ? "default" : "outline"}>
                <Link href="/leads/attribution">Attribution reviews{openReviews ? ` (${openReviews})` : ""}</Link>
              </Button>
            )}
            <Button asChild>
              <Link href="/leads/new">
                <Plus /> {user.role === "sales" ? "Register customer" : "Add customer"}
              </Link>
            </Button>
          </>
        }
      />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label={user.role === "sales" ? "Contacts in progress" : "Open enquiries"} value={open.length} href="/leads" hint={`${all.filter((l) => l.status === "new").length} new, not contacted yet`} />
        <StatCard label="Overdue follow-ups" value={overdue} tone={overdue ? "danger" : "default"} href="/leads?due=overdue" />
        <StatCard label="Follow up today" value={dueToday} tone={dueToday ? "warning" : "default"} href="/leads?due=today" />
        <StatCard
          label={user.role === "sales" ? "Projects started" : "Won"}
          value={won}
          href="/leads?status=won"
          hint={all.length ? `${Math.round((won / all.length) * 100)}% of all · ${all.filter((l) => l.source === "direct").length} direct / ${all.filter((l) => l.source === "agent_link").length} via agents` : undefined}
        />
      </div>

      {user.role === "sales" && (
        <Card>
          <CardHeader>
            <CardTitle>My sales notebook</CardTitle>
            <CardDescription>Keep each customer in one place. Set a follow-up date to remember who to contact later.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-3">
            <StatCard label="Pending" value={notebook.pending} hint="Still needs a reply or next step" href="/leads?status=open" tone={notebook.pending ? "warning" : "default"} />
            <StatCard label="Contact later" value={notebook.contactLater} hint="Has a future follow-up date" href="/leads?due=upcoming" />
            <StatCard label="Completed" value={notebook.completed} hint="Customer agreed; project can move ahead" href="/leads?status=won" />
          </CardContent>
        </Card>
      )}

      {manager && callRequests > 0 && (
        <Card className="border-2 border-amber-400/50 bg-amber-400/5">
          <CardContent className="flex flex-wrap items-center justify-between gap-3 pt-5">
            <div>
              <p className="font-bold">Customers waiting for a call</p>
              <p className="text-sm text-muted-foreground">{callRequests} open {callRequests === 1 ? "request" : "requests"}. The Sales referral stays attached if a project starts.</p>
            </div>
            <Button asChild variant="outline"><Link href="/leads?request=discussion">View call requests</Link></Button>
          </CardContent>
        </Card>
      )}

      <nav aria-label="Pipeline stages" className="flex flex-wrap gap-2">
        {LEAD_STATUSES.map((s) => {
          const n = all.filter((l) => l.status === s).length;
          const active = status === s && !due;
          return (
            <Link
              key={s}
              href={stageHref(s)}
              aria-current={active ? "page" : undefined}
              className={cn(
                "inline-flex items-center gap-2 rounded-full border bg-card px-3 py-1.5 text-sm hover:bg-muted",
                active && "border-primary bg-primary/10 font-medium text-primary",
              )}
            >
              {statusLabels[s]}
              <span className="rounded-full bg-muted px-1.5 text-xs tabular-nums text-muted-foreground">{n}</span>
            </Link>
          );
        })}
      </nav>

      <Form action="/leads" className="flex flex-wrap items-end gap-3 rounded-2xl border bg-card p-4">
        <div className="grid min-w-56 flex-1 gap-1.5">
          <Label htmlFor="q">Search</Label>
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input id="q" name="q" defaultValue={q} placeholder="Name, business, phone, city or LEAD-…" className="pl-8" />
          </div>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="status">Stage</Label>
          <NativeSelect id="status" name="status" defaultValue={status} className="w-40">
            <option value="open">All open</option>
            <option value="all">Everything</option>
            {LEAD_STATUSES.map((k) => (
              <option key={k} value={k}>
                {statusLabels[k]}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="due">Follow-up</Label>
          <NativeSelect id="due" name="due" defaultValue={due} className="w-40">
            <option value="">Any</option>
            <option value="overdue">Overdue</option>
            <option value="today">Due today</option>
            <option value="week">Next 7 days</option>
            <option value="upcoming">Contact later</option>
            <option value="none">Not planned</option>
          </NativeSelect>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="owner">Owner</Label>
          <NativeSelect id="owner" name="owner" defaultValue={owner} className="w-44">
            <option value="">{manager ? "Everyone" : "All mine"}</option>
            <option value="me">Owned by me</option>
            {manager && <option value="unassigned">Unassigned</option>}
            {(staff ?? []).map((s: { id: string; full_name: string }) => (
              <option key={s.id} value={s.id}>
                {s.full_name}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="source">Source</Label>
          <NativeSelect id="source" name="source" defaultValue={source} className="w-44">
            <option value="">Any</option>
            {Object.entries(SOURCE_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="request">Request</Label>
          <NativeSelect id="request" name="request" defaultValue={requestType} className="w-44">
            <option value="">All requests</option>
            {LEAD_REQUEST_TYPES.map((kind) => (
              <option key={kind} value={kind}>{LEAD_REQUEST_TYPE_LABELS[kind]}</option>
            ))}
          </NativeSelect>
        </div>
        <Button type="submit" variant="secondary">
          Apply
        </Button>
        {filtered && (
          <Button variant="ghost" asChild>
            <Link href="/leads">Reset</Link>
          </Button>
        )}
      </Form>

      {rows.length === 0 ? (
        <EmptyState
          icon={Inbox}
          title={user.role === "sales" ? (filtered ? "No contacts match" : "Your client book is empty") : (filtered ? "No enquiries match" : "No open enquiries")}
          description={filtered ? "Try another stage or clear the search." : user.role === "sales" ? "Add someone you spoke with, then record a note or follow-up date. Choose a design when they are ready to discuss a website." : "Requests from the “Get a free quote” form on the ZEP website appear here instantly."}
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Customer</TableHead>
                <TableHead>{user.role === "sales" ? "Status" : "Stage"}</TableHead>
                <TableHead>Next follow-up</TableHead>
                <TableHead className="hidden lg:table-cell">Owner</TableHead>
                <TableHead className="hidden md:table-cell">Source</TableHead>
                <TableHead className="hidden xl:table-cell">Request</TableHead>
                <TableHead className="hidden sm:table-cell">Last activity</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((l) => {
                const state = followUpState(l.follow_up_on, l.status, today);
                const dup = (phoneCounts.get(l.phone_key ?? "") ?? 0) > 1;
                return (
                  <TableRow key={l.id}>
                    <TableCell>
                      <Link href={`/leads/${l.id}`} className="font-medium hover:underline">
                        {l.name}
                      </Link>
                      {dup && (
                        <ToneBadge tone="warning" className="ml-2">
                          <Copy className="size-3" /> Same phone
                        </ToneBadge>
                      )}
                      {l.request_type === "discussion" && <ToneBadge tone="warning" className="ml-2">Call requested</ToneBadge>}
                      <p className="text-xs text-muted-foreground">
                        {l.business_name || "—"} · {l.city || "—"}
                      </p>
                    </TableCell>
                    <TableCell>
                      <ToneBadge tone={STATUS_TONE[l.status] ?? "muted"}>{statusLabels[l.status] ?? l.status}</ToneBadge>
                    </TableCell>
                    <TableCell className={cn("text-sm whitespace-nowrap", state === "overdue" && "font-medium text-destructive", state === "today" && "font-medium text-amber-700 dark:text-amber-400")}>
                      {state ? (
                        <>
                          {state === "overdue" ? "Overdue · " : state === "today" ? "Today" : ""}
                          {state !== "today" && formatDate(l.follow_up_on)}
                        </>
                      ) : (
                        <span className="text-muted-foreground">{isOpenLead(l.status) ? "Not planned" : "—"}</span>
                      )}
                    </TableCell>
                    <TableCell className="hidden text-sm lg:table-cell">{l.assignee?.full_name ?? <span className="text-muted-foreground">Unassigned</span>}</TableCell>
                    <TableCell className="hidden md:table-cell">
                      {l.source === "agent_link" ? (
                        <ToneBadge tone="info">Agent: {l.agent?.full_name ?? "—"}</ToneBadge>
                      ) : l.source === "staff_entry" ? (
                        <ToneBadge tone="neutral">Added by staff</ToneBadge>
                      ) : (
                        <ToneBadge tone="success">Direct</ToneBadge>
                      )}
                    </TableCell>
                    <TableCell className="hidden text-sm xl:table-cell">
                      {l.request_type === "discussion" ? "Discuss by phone" : SERVICE_LABELS[l.service] ?? l.service}
                      {l.category && <span className="block text-xs text-muted-foreground">{CATEGORY_LABELS[l.category]}</span>}
                    </TableCell>
                    <TableCell className="hidden text-muted-foreground sm:table-cell">{formatRelative(l.last_activity_at ?? l.created_at)}</TableCell>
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
