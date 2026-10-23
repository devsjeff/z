import { JOURNEY_STAGES, journeyStatuses } from "@/lib/domain/project-flow";
import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { FolderKanban, Plus, Search } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { developerProjectIds } from "@/lib/queries/projects";
import { can } from "@/lib/domain/roles";
import { PROJECT_STATUSES, STATUS_LABELS, type ProjectStatus } from "@/lib/domain/project-status";
import { BUSINESS_CATEGORIES, CATEGORY_LABELS } from "@/lib/domain/page-templates";
import { PRIORITIES, PRIORITY_LABELS } from "@/lib/validation/intake";
import { formatDate, formatRelative, isOverdue, sanitizeSearch, todayIso } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { NativeSelect } from "@/components/forms/native-select";
import { EmptyState, PageHeader } from "@/components/page-header";
import { PriorityBadge, ProjectStatusBadge } from "@/components/status-badges";
import { Pagination, readPage, readParam } from "@/components/pagination";
import type { BusinessCategory } from "@/lib/domain/page-templates";
import type { Priority } from "@/lib/validation/intake";

export const metadata: Metadata = { title: "Projects" };

const PAGE_SIZE = 20;
const SORTS = {
  updated: { column: "updated_at", ascending: false, label: "Recently updated" },
  deadline: { column: "deadline", ascending: true, label: "Deadline (soonest)" },
  created: { column: "created_at", ascending: false, label: "Newest first" },
  priority: { column: "priority", ascending: false, label: "Priority (highest)" },
} as const;

interface ListRow {
  id: string;
  reference: string;
  title: string;
  status: ProjectStatus;
  priority: Priority;
  deadline: string | null;
  updated_at: string;
  progress_percent: number;
  client: { business_name: string; category: BusinessCategory } | null;
  developer: { full_name: string } | null;
  sales: { full_name: string } | null;
}

export default async function ProjectsPage({ searchParams }: PageProps<"/projects">) {
  const user = await requireUser();
  const sp = await searchParams;
  const q = sanitizeSearch(readParam(sp.q) ?? "");
  const status = readParam(sp.status);
  // Journey stage from the dashboard (several statuses at once).
  const stage = readParam(sp.stage);
  const stageStatuses = stage ? journeyStatuses(stage) : null;
  const developer = readParam(sp.developer);
  const sales = readParam(sp.sales);
  const category = readParam(sp.category);
  const priority = readParam(sp.priority);
  const from = readParam(sp.from);
  const to = readParam(sp.to);
  const overdue = readParam(sp.overdue) === "1";
  const sortKey = (readParam(sp.sort) ?? "updated") as keyof typeof SORTS;
  const sort = SORTS[sortKey] ?? SORTS.updated;
  const page = readPage(sp.page);
  const seeAll = can(user.role, "project.viewAll");

  const supabase = await createClient();
  let query = supabase
    .from("projects")
    .select(
      `id, reference, title, status, priority, deadline, updated_at, progress_percent,
       client:clients!inner(business_name, category),
       developer:profiles!projects_developer_id_fkey(full_name),
       sales:profiles!projects_sales_agent_id_fkey(full_name)`,
      { count: "exact" },
    );
  // Explicit scoping (RLS already does this for real users; needed for the founder's read-only "view as").
  if (user.role === "sales") query = query.eq("sales_agent_id", user.id);
  if (user.role === "developer") query = query.in("id", await developerProjectIds(user.id));
  if (q) query = query.or(`title.ilike.%${q}%,reference.ilike.%${q}%`);
  if (status && (PROJECT_STATUSES as readonly string[]).includes(status)) query = query.eq("status", status);
  else if (status === "active") query = query.not("status", "in", "(completed,cancelled,draft)");
  if (stageStatuses) query = query.in("status", [...stageStatuses]);
  if (developer && /^[0-9a-f-]{36}$/.test(developer)) query = query.in("id", await developerProjectIds(developer));
  if (sales && /^[0-9a-f-]{36}$/.test(sales)) query = query.eq("sales_agent_id", sales);
  if (category && (BUSINESS_CATEGORIES as readonly string[]).includes(category)) query = query.eq("client.category", category);
  if (priority && (PRIORITIES as readonly string[]).includes(priority)) query = query.eq("priority", priority);
  if (from && /^\d{4}-\d{2}-\d{2}$/.test(from)) query = query.gte("deadline", from);
  if (to && /^\d{4}-\d{2}-\d{2}$/.test(to)) query = query.lte("deadline", to);
  if (overdue) query = query.lt("deadline", todayIso()).not("status", "in", "(delivered,completed,cancelled)");
  query = query
    .order(sort.column, { ascending: sort.ascending, nullsFirst: false })
    .order("id")
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);

  const [{ data, count, error }, staff] = await Promise.all([
    query,
    seeAll
      ? supabase.from("profiles").select("id, full_name, role").in("role", ["developer", "sales"]).order("full_name")
      : Promise.resolve({ data: [] as { id: string; full_name: string; role: string }[] }),
  ]);
  if (error) console.error("[projects] list query failed", { code: error.code });
  const rows = (data ?? []) as unknown as ListRow[];
  const developers = (staff.data ?? []).filter((s) => s.role === "developer");
  const salesAgents = (staff.data ?? []).filter((s) => s.role === "sales");
  const filtersActive = Boolean(q || status || stageStatuses || developer || sales || category || priority || from || to || overdue);
  const params = { q, status, stage: stageStatuses ? stage : undefined, developer, sales, category, priority, from, to, overdue: overdue ? "1" : undefined, sort: sortKey };

  return (
    <div className="grid gap-6">
      <PageHeader
        title="Projects"
        description={
          user.role === "sales"
            ? "Client requests you have submitted."
            : user.role === "developer"
              ? "Projects currently assigned to you."
              : "Every client project across the agency."
        }
        actions={
          can(user.role, "project.create") && (
            <Button asChild>
              <Link href="/projects/new">
                <Plus />
                New request
              </Link>
            </Button>
          )
        }
      />

      {stageStatuses && (
        <p className="flex flex-wrap items-center gap-2 text-sm">
          Showing step: <strong>{JOURNEY_STAGES.find((j) => j.key === stage)?.label}</strong>
          <Link href="/projects" className="text-primary hover:underline">
            Show all projects
          </Link>
        </p>
      )}

      <Form action="/projects" className="grid gap-3 rounded-xl border bg-card p-4" role="search" aria-label="Filter projects">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="grid gap-1.5 sm:col-span-2">
            <Label htmlFor="q">Search</Label>
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input id="q" name="q" defaultValue={q} placeholder="Business name or reference (AOP-…)" className="pl-8" />
            </div>
          </div>
          <FilterSelect id="status" label="Status" value={status}>
            <option value="">All statuses</option>
            <option value="active">All active</option>
            {PROJECT_STATUSES.map((s) => (
              <option key={s} value={s}>
                {STATUS_LABELS[s]}
              </option>
            ))}
          </FilterSelect>
          <FilterSelect id="sort" label="Sort by" value={sortKey}>
            {Object.entries(SORTS).map(([k, s]) => (
              <option key={k} value={k}>
                {s.label}
              </option>
            ))}
          </FilterSelect>
          {seeAll && (
            <>
              <FilterSelect id="developer" label="Developer" value={developer}>
                <option value="">Any developer</option>
                {developers.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.full_name}
                  </option>
                ))}
              </FilterSelect>
              <FilterSelect id="sales" label="Sales agent" value={sales}>
                <option value="">Any sales agent</option>
                {salesAgents.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.full_name}
                  </option>
                ))}
              </FilterSelect>
            </>
          )}
          <FilterSelect id="category" label="Category" value={category}>
            <option value="">All categories</option>
            {BUSINESS_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {CATEGORY_LABELS[c]}
              </option>
            ))}
          </FilterSelect>
          <FilterSelect id="priority" label="Priority" value={priority}>
            <option value="">Any priority</option>
            {PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {PRIORITY_LABELS[p]}
              </option>
            ))}
          </FilterSelect>
          <div className="grid gap-1.5">
            <Label htmlFor="from">Deadline from</Label>
            <Input id="from" name="from" type="date" defaultValue={from} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="to">Deadline to</Label>
            <Input id="to" name="to" type="date" defaultValue={to} />
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="overdue" value="1" defaultChecked={overdue} className="size-4 accent-[var(--primary)]" />
            Only overdue
          </label>
          <div className="ml-auto flex gap-2">
            {filtersActive && (
              <Button variant="ghost" asChild>
                <Link href="/projects">Clear filters</Link>
              </Button>
            )}
            <Button type="submit" variant="secondary">
              Apply filters
            </Button>
          </div>
        </div>
      </Form>

      {rows.length === 0 ? (
        <EmptyState
          icon={FolderKanban}
          title={filtersActive ? "No projects match these filters" : "No projects yet"}
          description={
            filtersActive
              ? "Try removing some filters."
              : user.role === "developer"
                ? "When a manager assigns you a project it will appear here."
                : "Client requests will appear here once they are created."
          }
          action={
            !filtersActive && can(user.role, "project.create") ? (
              <Button asChild>
                <Link href="/projects/new">Create the first request</Link>
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid gap-3">
          <div className="overflow-hidden rounded-xl border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Project</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="hidden md:table-cell">Priority</TableHead>
                  <TableHead>Deadline</TableHead>
                  <TableHead className="hidden lg:table-cell">Developer</TableHead>
                  {seeAll && <TableHead className="hidden xl:table-cell">Sales</TableHead>}
                  <TableHead className="hidden sm:table-cell">Updated</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((p) => {
                  const late = isOverdue(p.deadline, p.status);
                  return (
                    <TableRow key={p.id}>
                      <TableCell className="max-w-72">
                        <Link href={`/projects/${p.id}`} className="font-medium hover:underline">
                          {p.client?.business_name ?? p.title}
                        </Link>
                        <p className="text-xs text-muted-foreground">
                          {p.reference} · {p.client ? CATEGORY_LABELS[p.client.category] : ""}
                        </p>
                      </TableCell>
                      <TableCell>
                        <ProjectStatusBadge status={p.status} />
                      </TableCell>
                      <TableCell className="hidden md:table-cell">
                        <PriorityBadge priority={p.priority} />
                      </TableCell>
                      <TableCell className={late ? "font-medium text-destructive" : undefined}>
                        {formatDate(p.deadline)}
                        {late && <span className="block text-xs">Overdue</span>}
                      </TableCell>
                      <TableCell className="hidden lg:table-cell">{p.developer?.full_name ?? <span className="text-muted-foreground">Unassigned</span>}</TableCell>
                      {seeAll && <TableCell className="hidden xl:table-cell">{p.sales?.full_name ?? "—"}</TableCell>}
                      <TableCell className="hidden text-muted-foreground sm:table-cell">{formatRelative(p.updated_at)}</TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
          <Pagination page={page} pageSize={PAGE_SIZE} total={count ?? 0} basePath="/projects" params={params} />
        </div>
      )}
    </div>
  );
}

function FilterSelect({ id, label, value, children }: { id: string; label: string; value?: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <NativeSelect id={id} name={id} defaultValue={value ?? ""}>
        {children}
      </NativeSelect>
    </div>
  );
}
