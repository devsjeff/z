import Link from "next/link";
import { ArrowRight, CalendarClock } from "lucide-react";
import type { createClient } from "@/lib/supabase/server";
import { formatDate, todayIso } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ToneBadge } from "@/components/status-badges";
import { LEAD_STATUS_LABELS, LEAD_STATUS_TONE, OPEN_LEAD_STATUSES } from "@/lib/domain/leads";

type Supabase = Awaited<ReturnType<typeof createClient>>;

interface DueLead {
  id: string;
  reference: string;
  name: string;
  business_name: string;
  status: string;
  follow_up_on: string;
  assignee: { full_name: string } | null;
}

/** Open enquiries whose follow-up is overdue or due today (RLS limits sales to their own). */
export async function loadDueFollowUps(supabase: Supabase, ownerId?: string) {
  let query = supabase
    .from("leads")
    .select("id, reference, name, business_name, status, follow_up_on, assignee:profiles!leads_assigned_to_fkey(full_name)")
    .in("status", [...OPEN_LEAD_STATUSES])
    .lte("follow_up_on", todayIso())
    .order("follow_up_on", { ascending: true })
    .limit(15);
  if (ownerId) query = query.eq("assigned_to", ownerId);
  const { data, error } = await query;
  // Empty until the CRM migration is applied.
  return error ? [] : ((data ?? []) as unknown as DueLead[]);
}

export function FollowUpsCard({ leads, showOwner, href }: { leads: DueLead[]; showOwner: boolean; href: string }) {
  const today = todayIso();
  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-2">
        <div className="grid gap-1">
          <CardTitle className="flex items-center gap-2">
            <CalendarClock className="size-4" /> Enquiry follow-ups due
          </CardTitle>
          <CardDescription>Overdue first. Log the call or message on the enquiry to clear it.</CardDescription>
        </div>
        <Button variant="ghost" size="sm" asChild>
          <Link href={href}>
            All follow-ups <ArrowRight />
          </Link>
        </Button>
      </CardHeader>
      <CardContent>
        {leads.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">No follow-ups due. Nice work.</p>
        ) : (
          <ul className="divide-y">
            {leads.map((l) => {
              const overdue = l.follow_up_on < today;
              return (
                <li key={l.id}>
                  <Link href={`/leads/${l.id}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-3 hover:bg-muted/40 sm:px-2">
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{l.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {l.reference}
                        {l.business_name ? ` · ${l.business_name}` : ""}
                        {showOwner ? ` · ${l.assignee?.full_name ?? "Unassigned"}` : ""}
                      </p>
                    </div>
                    <ToneBadge tone={LEAD_STATUS_TONE[l.status] ?? "muted"}>{LEAD_STATUS_LABELS[l.status] ?? l.status}</ToneBadge>
                    <span className={"w-32 text-right text-sm " + (overdue ? "font-medium text-destructive" : "font-medium text-amber-700 dark:text-amber-400")}>
                      {overdue ? `Overdue · ${formatDate(l.follow_up_on)}` : "Today"}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
