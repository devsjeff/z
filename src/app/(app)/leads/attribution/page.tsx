import type { Metadata } from "next";
import Link from "next/link";
import { requireCapability } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { formatDateTime } from "@/lib/format";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { DbUpdateNotice, isMissingSchema } from "@/components/db-update-notice";
import { PageHeader } from "@/components/page-header";
import { ToneBadge } from "@/components/status-badges";
import { ResolveReviewButtons } from "./review-controls";

export const metadata: Metadata = { title: "Attribution reviews" };

interface ReviewRow {
  id: string;
  kind: "conflicting_links" | "existing_customer_other_agent";
  details: string;
  status: string;
  resolution: string | null;
  created_at: string;
  lead: { id: string; reference: string; name: string; business_name: string } | null;
  project: { id: string; reference: string; title: string } | null;
  current: { full_name: string } | null;
  other: { full_name: string } | null;
  resolver: { full_name: string } | null;
}

const KIND_LABELS: Record<ReviewRow["kind"], string> = {
  conflicting_links: "Opened links from two agents",
  existing_customer_other_agent: "Returning customer, different agent",
};

export default async function AttributionReviewsPage({ searchParams }: PageProps<"/leads/attribution">) {
  await requireCapability("project.attribution");
  const showClosed = (await searchParams).show === "closed";
  const supabase = await createClient();
  let query = supabase
    .from("attribution_reviews")
    .select(
      `id, kind, details, status, resolution, created_at,
       lead:leads(id, reference, name, business_name), project:projects(id, reference, title),
       current:profiles!attribution_reviews_current_agent_id_fkey(full_name),
       other:profiles!attribution_reviews_other_agent_id_fkey(full_name),
       resolver:profiles!attribution_reviews_resolved_by_fkey(full_name)`,
    )
    .order("created_at", { ascending: false })
    .limit(200);
  query = showClosed ? query.neq("status", "open") : query.eq("status", "open");
  const { data, error } = await query;
  const rows = (data ?? []) as unknown as ReviewRow[];

  return (
    <div className="grid gap-6">
      <PageHeader
        back={{ href: "/leads", label: "Enquiries" }}
        title="Attribution reviews"
        description="Cases where commission could go to more than one agent. Nothing is credited twice automatically. Decide here, and change the agent on the project (with a reason) if needed."
      />
      <div className="flex gap-2 text-sm">
        <Link href="/leads/attribution" className={!showClosed ? "font-semibold text-primary" : "text-muted-foreground hover:underline"}>
          Open
        </Link>
        <span aria-hidden>·</span>
        <Link href="/leads/attribution?show=closed" className={showClosed ? "font-semibold text-primary" : "text-muted-foreground hover:underline"}>
          Closed
        </Link>
      </div>
      {error && isMissingSchema(error) ? (
        <DbUpdateNotice feature="Attribution reviews" />
      ) : rows.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">{showClosed ? "No closed reviews yet." : "Nothing to review right now."}</CardContent>
        </Card>
      ) : (
        <ul className="grid gap-4">
          {rows.map((r) => (
            <li key={r.id}>
              <Card>
                <CardHeader>
                  <CardTitle className="flex flex-wrap items-center gap-2 text-base">
                    {KIND_LABELS[r.kind]}
                    <ToneBadge tone={r.status === "open" ? "warning" : "success"}>{r.status}</ToneBadge>
                  </CardTitle>
                  <CardDescription>{formatDateTime(r.created_at)}</CardDescription>
                </CardHeader>
                <CardContent className="grid gap-3 text-sm">
                  <dl className="grid gap-2 sm:grid-cols-2">
                    <div>
                      <dt className="text-muted-foreground">Enquiry</dt>
                      <dd>
                        {r.lead ? (
                          <Link href={`/leads/${r.lead.id}`} className="text-primary hover:underline">
                            {r.lead.reference} · {r.lead.business_name || r.lead.name}
                          </Link>
                        ) : (
                          "—"
                        )}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">Project</dt>
                      <dd>
                        {r.project ? (
                          <Link href={`/projects/${r.project.id}`} className="text-primary hover:underline">
                            {r.project.reference} · {r.project.title}
                          </Link>
                        ) : (
                          "Not converted yet"
                        )}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">Credited now</dt>
                      <dd>{r.current?.full_name ?? "Direct (no agent)"}</dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">Other agent</dt>
                      <dd>{r.other?.full_name ?? "Direct (no agent)"}</dd>
                    </div>
                  </dl>
                  {r.details && <p className="text-muted-foreground">{r.details}</p>}
                  {r.status === "open" ? (
                    <ResolveReviewButtons reviewId={r.id} />
                  ) : (
                    <p className="rounded-lg bg-muted/50 p-3">
                      <strong>{r.resolver?.full_name ?? "Someone"}</strong>: {r.resolution}
                    </p>
                  )}
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
