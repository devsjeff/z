import Link from "next/link";
import { FilePlus2 } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { formatMoney } from "@/lib/domain/money";
import { QUOTE_STATUS_LABELS, QUOTE_STATUS_TONES, type QuoteStatus } from "@/lib/domain/quotes";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ToneBadge } from "@/components/status-badges";

/** Quotes linked to an enquiry or a project, with a "Prepare quote" button. */
export async function QuotesCard({ leadId, projectId, canCreate }: { leadId?: string | null; projectId?: string | null; canCreate: boolean }) {
  const supabase = await createClient();
  let query = supabase
    .from("quotes")
    .select("id, reference, status, current_version, versions:quote_versions(version, total)")
    .order("created_at", { ascending: false })
    .limit(20);
  if (leadId && projectId) query = query.or(`lead_id.eq.${leadId},project_id.eq.${projectId}`);
  else if (projectId) query = query.eq("project_id", projectId);
  else if (leadId) query = query.eq("lead_id", leadId);
  const { data, error } = await query;
  if (error) return null; // e.g. the quotes migration is not applied yet
  const rows = (data ?? []) as unknown as { id: string; reference: string; status: QuoteStatus; current_version: number; versions: { version: number; total: number }[] }[];
  const newHref = projectId ? `/quotes/new?project=${projectId}` : `/quotes/new?lead=${leadId}`;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Quotes</CardTitle>
        <CardDescription>Priced from Settings → Packages. Accepting a quote is not a payment.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-2 text-sm">
        {rows.length === 0 && <p className="text-muted-foreground">No quotes yet.</p>}
        {rows.map((q) => {
          const v = q.versions.find((x) => x.version === q.current_version);
          return (
            <Link key={q.id} href={`/quotes/${q.id}`} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-2 hover:bg-muted/50">
              <span className="font-mono text-xs">{q.reference}</span>
              <span className="tabular-nums">{v ? formatMoney(Number(v.total)) : "—"}</span>
              <ToneBadge tone={QUOTE_STATUS_TONES[q.status]}>{QUOTE_STATUS_LABELS[q.status]}</ToneBadge>
            </Link>
          );
        })}
        {canCreate && (
          <Button variant="outline" asChild className="w-fit">
            <Link href={newHref}>
              <FilePlus2 /> Prepare quote
            </Link>
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
