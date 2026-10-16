import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireClient } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { TICKET_KIND_LABELS, TICKET_STATUS_LABELS, TICKET_STATUS_TONE, type TicketMessageRow, type TicketRow } from "@/lib/domain/support";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/page-header";
import { ToneBadge } from "@/components/status-badges";
import { TicketThread } from "@/components/support/ticket-thread";
import { ClientTicketControls, ReplyForm } from "@/components/support/ticket-forms";
import { DbUpdateNotice, isMissingSchema } from "@/components/db-update-notice";

export const metadata: Metadata = { title: "Support request" };

export default async function PortalTicketPage({ params }: PageProps<"/portal/support/[id]">) {
  const user = await requireClient();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const supabase = await createClient();
  const { data, error } = await supabase.from("support_tickets").select("*").eq("id", id).maybeSingle();
  if (isMissingSchema(error)) return <DbUpdateNotice feature="Support requests" />;
  const ticket = data as TicketRow | null;
  if (!ticket) notFound();
  // RLS returns only non-internal messages to clients.
  const { data: messages } = await supabase.from("support_ticket_messages").select("id, body, internal, created_at, author_id").eq("ticket_id", id).order("created_at");

  return (
    <div className="mx-auto grid max-w-3xl gap-6">
      <PageHeader
        back={{ href: "/portal/support", label: "Support" }}
        title={
          <span className="flex flex-wrap items-center gap-2">
            {ticket.title}
            <ToneBadge tone={TICKET_STATUS_TONE[ticket.status]}>{TICKET_STATUS_LABELS[ticket.status]}</ToneBadge>
          </span>
        }
        description={`${ticket.reference} · ${TICKET_KIND_LABELS[ticket.kind]}${ticket.preferred_time ? ` · preferred time: ${ticket.preferred_time}` : ""}`}
        actions={<ClientTicketControls ticketId={id} status={ticket.status} />}
      />
      <Card>
        <CardHeader>
          <CardTitle>Conversation</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-6">
          <TicketThread
            description={ticket.description}
            createdAt={ticket.created_at}
            createdByName={ticket.created_by === user.id ? "You" : "ZEP team"}
            messages={((messages ?? []) as Omit<TicketMessageRow, "author">[]).map((m) => ({ ...m, author: null }))}
            viewerId={user.id}
            viewerIsClient
          />
          {ticket.status === "closed" ? (
            <p className="text-sm text-muted-foreground">This request is closed. Raise a new request if you need more help.</p>
          ) : (
            <ReplyForm ticketId={id} allowInternal={false} />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
