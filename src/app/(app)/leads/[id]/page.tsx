import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ExternalLink, Mail, MessageCircle, Phone } from "lucide-react";
import { requireCapability } from "@/lib/auth/session";
import { can } from "@/lib/domain/roles";
import { createClient } from "@/lib/supabase/server";
import { CATEGORY_LABELS } from "@/lib/domain/page-templates";
import { telLink, whatsappLink } from "@/lib/domain/contact";
import { getTemplate } from "@/lib/site-templates/catalog";
import { formatDateTime } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { DetailRow, PageHeader } from "@/components/page-header";
import { ToneBadge } from "@/components/status-badges";
import { DbUpdateNotice, isMissingSchema } from "@/components/db-update-notice";
import { ConvertLeadButton, LeadUpdateForm } from "../lead-controls";
import { QuotesCard } from "../../quotes/quotes-card";
import { LEAD_STATUS_LABELS, SERVICE_LABELS, type LeadRow } from "@/lib/domain/leads";

export const metadata: Metadata = { title: "Enquiry" };

export default async function LeadPage({ params }: PageProps<"/leads/[id]">) {
  const { id } = await params;
  const user = await requireCapability("leads.view");
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("leads")
    .select("*, agent:profiles!leads_referred_by_fkey(full_name), assignee:profiles!leads_assigned_to_fkey(full_name)")
    .eq("id", id)
    .maybeSingle();
  if (isMissingSchema(error)) return <DbUpdateNotice feature="Website enquiries" />;
  const lead = data as unknown as LeadRow | null;
  if (!lead) notFound();
  if (user.role === "sales" && lead.referred_by !== user.id && lead.assigned_to !== user.id) notFound();
  const { data: staff } = await supabase.from("profiles").select("id, full_name").eq("is_active", true).in("role", ["sales", "manager", "founder"]).order("full_name");
  const template = getTemplate(lead.template_id);
  const wa = whatsappLink(lead.phone, `Hello ${lead.name}, this is ZEP Tech Solution about your website enquiry (${lead.reference}).`);
  const tel = telLink(lead.phone);

  return (
    <div className="grid gap-6">
      <PageHeader
        back={{ href: "/leads", label: "Enquiries" }}
        title={
          <span className="flex flex-wrap items-center gap-2">
            {lead.name}
            <ToneBadge tone={lead.status === "converted" ? "success" : "info"}>{LEAD_STATUS_LABELS[lead.status] ?? lead.status}</ToneBadge>
          </span>
        }
        description={`${lead.reference} · received ${formatDateTime(lead.created_at)}`}
        actions={
          lead.project_id ? (
            <Button asChild>
              <Link href={`/projects/${lead.project_id}`}>Open project</Link>
            </Button>
          ) : (
            <ConvertLeadButton leadId={lead.id} templateId={template ? template.id : null} />
          )
        }
      />
      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="grid content-start gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Customer</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4">
              <div className="flex flex-wrap gap-2">
                {tel && (
                  <Button variant="outline" asChild>
                    <a href={tel}>
                      <Phone /> Call {lead.phone}
                    </a>
                  </Button>
                )}
                {wa && (
                  <Button variant="outline" asChild>
                    <a href={wa} target="_blank" rel="noopener noreferrer">
                      <MessageCircle className="text-[#25D366]" /> WhatsApp
                    </a>
                  </Button>
                )}
                {lead.email && (
                  <Button variant="outline" asChild>
                    <a href={`mailto:${lead.email}`}>
                      <Mail /> {lead.email}
                    </a>
                  </Button>
                )}
              </div>
              <dl className="grid gap-3">
                <DetailRow label="Business">{lead.business_name || "—"}</DetailRow>
                <DetailRow label="Type of business">{lead.category ? CATEGORY_LABELS[lead.category] : "—"}</DetailRow>
                <DetailRow label="City">{lead.city || "—"}</DetailRow>
                <DetailRow label="Service needed">{SERVICE_LABELS[lead.service] ?? lead.service}</DetailRow>
                <DetailRow label="Design they liked">
                  {template ? (
                    <a href={`/demo/${template.slug}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">
                      {template.name} <ExternalLink className="size-3" />
                    </a>
                  ) : (
                    "—"
                  )}
                </DetailRow>
                <DetailRow label="Message">
                  <span className="whitespace-pre-wrap">{lead.message || "—"}</span>
                </DetailRow>
              </dl>
            </CardContent>
          </Card>
        </div>
        <div className="grid content-start gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Source (internal)</CardTitle>
              <CardDescription>Never shown to the customer.</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-2 text-sm">
              {lead.source === "agent_link" ? (
                <>
                  <ToneBadge tone="info">Agent referral</ToneBadge>
                  <p>
                    Came through <strong>{lead.agent?.full_name ?? "an agent"}</strong>&apos;s referral link — the agent earns commission when it converts.
                  </p>
                </>
              ) : (
                <>
                  <ToneBadge tone="success">Direct customer</ToneBadge>
                  <p>Came to ZEP directly — eligible for the direct-customer discount (see Settings).</p>
                </>
              )}
            </CardContent>
          </Card>
          {can(user.role, "quotes.view") && (
            <QuotesCard leadId={lead.id} projectId={lead.project_id} canCreate={can(user.role, "quotes.manage") && lead.status !== "lost"} />
          )}
          <Card>
            <CardHeader>
              <CardTitle>Follow-up</CardTitle>
            </CardHeader>
            <CardContent>
              <LeadUpdateForm
                leadId={lead.id}
                status={lead.status}
                assignedTo={lead.assigned_to}
                note={lead.internal_note}
                assignees={staff ?? []}
                canAssign={can(user.role, "leads.manage")}
              />
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
