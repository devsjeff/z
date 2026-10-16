import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Clock } from "lucide-react";
import { requireCapability } from "@/lib/auth/session";
import { can } from "@/lib/domain/roles";
import { createClient } from "@/lib/supabase/server";
import { isProjectDeveloper } from "@/lib/queries/projects";
import { formatDateTime } from "@/lib/format";
import { TICKET_KIND_LABELS, TICKET_STATUS_LABELS, TICKET_STATUS_TONE, type TicketMessageRow, type TicketRow } from "@/lib/domain/support";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DetailRow, PageHeader } from "@/components/page-header";
import { PriorityBadge, ToneBadge } from "@/components/status-badges";
import { TicketThread } from "@/components/support/ticket-thread";
import { ReplyForm, StaffTicketControls } from "@/components/support/ticket-forms";
import { DbUpdateNotice, isMissingSchema } from "@/components/db-update-notice";

export const metadata: Metadata = { title: "Support request" };

type Detail = TicketRow & {
  project: { id: string; reference: string; title: string; developer_id: string | null; co_developer_id?: string | null; sales_agent_id: string } | null;
  creator: { full_name: string; role: string } | null;
};

export default async function SupportTicketPage({ params }: PageProps<"/support/[id]">) {
  const { id } = await params;
  const user = await requireCapability("support.view");
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("support_tickets")
    .select("*, project:projects(*), creator:profiles!support_tickets_created_by_fkey(full_name, role)")
    .eq("id", id)
    .maybeSingle();
  if (isMissingSchema(error)) return <DbUpdateNotice feature="The support desk" />;
  const ticket = data as unknown as Detail | null;
  if (!ticket) notFound();
  if (user.role === "developer" && !(ticket.project && isProjectDeveloper(ticket.project, user.id))) notFound();
  if (user.role === "sales" && ticket.project?.sales_agent_id !== user.id) notFound();

  const [{ data: messages }, { data: staff }] = await Promise.all([
    supabase
      .from("support_ticket_messages")
      .select("id, body, internal, created_at, author_id, author:profiles!support_ticket_messages_author_id_fkey(id, full_name, role)")
      .eq("ticket_id", id)
      .order("created_at"),
    supabase.from("profiles").select("id, full_name").eq("is_active", true).in("role", ["founder", "manager", "developer"]).order("full_name"),
  ]);
  const canManage = can(user.role, "support.manage");

  return (
    <div className="grid gap-6">
      <PageHeader
        back={{ href: "/support", label: "Support desk" }}
        title={
          <span className="flex flex-wrap items-center gap-2">
            {ticket.title}
            <ToneBadge tone={TICKET_STATUS_TONE[ticket.status]}>{TICKET_STATUS_LABELS[ticket.status]}</ToneBadge>
          </span>
        }
        description={
          <span className="flex flex-wrap items-center gap-2">
            <span className="font-mono">{ticket.reference}</span>
            <span>{TICKET_KIND_LABELS[ticket.kind]}</span>
            <PriorityBadge priority={ticket.priority} />
          </span>
        }
      />
      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <Card>
          <CardHeader>
            <CardTitle>Conversation</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-6">
            <TicketThread
              description={ticket.description}
              createdAt={ticket.created_at}
              createdByName={ticket.creator?.full_name ?? "Client"}
              messages={(messages ?? []) as unknown as TicketMessageRow[]}
              viewerId={user.id}
              viewerIsClient={false}
            />
            {ticket.status !== "closed" ? (
              <ReplyForm ticketId={id} allowInternal />
            ) : (
              <p className="text-sm text-muted-foreground">This request is closed.</p>
            )}
          </CardContent>
        </Card>
        <div className="grid content-start gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Details</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="grid gap-3">
                <DetailRow label="Project">
                  {ticket.project ? (
                    <Link className="text-primary hover:underline" href={`/projects/${ticket.project.id}`}>
                      {ticket.project.reference} · {ticket.project.title}
                    </Link>
                  ) : (
                    "—"
                  )}
                </DetailRow>
                <DetailRow label="Raised by">
                  {ticket.creator?.full_name ?? "—"} {ticket.creator?.role === "client" && <span className="text-xs text-primary">(client)</span>}
                </DetailRow>
                <DetailRow label="Raised">{formatDateTime(ticket.created_at)}</DetailRow>
                {ticket.preferred_time && (
                  <DetailRow label="Preferred time">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="size-3.5" /> {ticket.preferred_time}
                    </span>
                  </DetailRow>
                )}
                {ticket.resolved_at && <DetailRow label="Resolved">{formatDateTime(ticket.resolved_at)}</DetailRow>}
              </dl>
            </CardContent>
          </Card>
          {ticket.status !== "closed" && (
            <Card>
              <CardHeader>
                <CardTitle>{canManage ? "Manage" : "Update status"}</CardTitle>
              </CardHeader>
              <CardContent>
                <StaffTicketControls
                  ticketId={id}
                  status={ticket.status}
                  priority={ticket.priority}
                  assignedTo={ticket.assigned_to}
                  assignees={staff ?? []}
                  canManage={canManage}
                />
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
