import type { Metadata } from "next";
import Link from "next/link";
import { LifeBuoy, Plus } from "lucide-react";
import { requireClient } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { formatRelative } from "@/lib/format";
import { TICKET_KIND_SHORT, TICKET_STATUS_LABELS, TICKET_STATUS_TONE, type TicketRow } from "@/lib/domain/support";
import { Button } from "@/components/ui/button";
import { EmptyState, PageHeader } from "@/components/page-header";
import { ToneBadge } from "@/components/status-badges";
import { DbUpdateNotice, isMissingSchema } from "@/components/db-update-notice";

export const metadata: Metadata = { title: "Support" };

export default async function PortalSupportPage() {
  await requireClient();
  const supabase = await createClient();
  const { data, error } = await supabase.from("support_tickets").select("*").order("updated_at", { ascending: false }).limit(200);
  if (isMissingSchema(error)) return <DbUpdateNotice feature="Support requests" />;
  const tickets = (data ?? []) as TicketRow[];
  return (
    <div className="grid gap-6">
      <PageHeader
        title="Support"
        description="Report bugs, ask questions, book remote help or request changes. You will be notified when we reply."
        actions={
          <Button asChild>
            <Link href="/portal/support/new">
              <Plus /> New request
            </Link>
          </Button>
        }
      />
      {tickets.length === 0 ? (
        <EmptyState icon={LifeBuoy} title="No requests yet" description="Something not working, or have a question? Raise a request and the team will get back to you here." />
      ) : (
        <ul className="grid gap-3">
          {tickets.map((t) => (
            <li key={t.id}>
              <Link href={`/portal/support/${t.id}`} className="flex flex-wrap items-center gap-3 rounded-2xl border bg-card p-4 transition-colors hover:border-primary/50">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{t.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {t.reference} · {TICKET_KIND_SHORT[t.kind]} · updated {formatRelative(t.updated_at)}
                  </p>
                </div>
                <ToneBadge tone={TICKET_STATUS_TONE[t.status]}>{TICKET_STATUS_LABELS[t.status]}</ToneBadge>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
