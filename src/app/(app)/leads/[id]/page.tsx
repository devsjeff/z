import type { Metadata } from "next";
import { getAppOrigin } from "@/lib/app-url";
import { zepPayPage } from "@/lib/domain/payments";
import { defaultClientPassword } from "@/lib/domain/contact";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, Check, ExternalLink, Mail, MessageCircle, Phone } from "lucide-react";
import { cn } from "cn";
import { requireCapability } from "@/lib/auth/session";
import { can } from "@/lib/domain/roles";
import { createClient } from "@/lib/supabase/server";
import { CATEGORY_LABELS } from "@/lib/domain/page-templates";
import { STATUS_LABELS } from "@/lib/domain/project-status";
import { PAYMENT_STAGE_LABELS, PAYMENT_STAGE_TONES, isPaymentStage } from "@/lib/domain/project-flow";
import { telLink, whatsappLink } from "@/lib/domain/contact";
import { getTemplate } from "@/lib/site-templates/catalog";
import { formatDate, formatDateTime, formatRelative, todayIso } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { DetailRow, PageHeader } from "@/components/page-header";
import { ToneBadge } from "@/components/status-badges";
import { DbUpdateNotice, isMissingSchema } from "@/components/db-update-notice";
import { ConvertLeadButton, LeadActivityForm, LeadFollowUpForm, LeadOwnerForm, LeadStatusForm, RequestManagementCallButton } from "../lead-controls";
import { QuotesCard } from "../../quotes/quotes-card";
import { SalesNextStep } from "@/components/leads/sales-next-step";
import { getSalesKit } from "@/lib/queries/sales-kit";
import {
  ACTIVITY_LABELS,
  LEAD_STATUS_LABELS,
  LEAD_STATUS_TONE,
  SALES_LEAD_STATUS_LABELS,
  SERVICE_LABELS,
  SOURCE_LABELS,
  followUpState,
  isOpenLead,
  type LeadActivityRow,
  type LeadDuplicate,
  type LeadRow,
} from "@/lib/domain/leads";

export const metadata: Metadata = { title: "Client record" };

const LEAD_SELECT =
  "*, agent:profiles!leads_referred_by_fkey(full_name), assignee:profiles!leads_assigned_to_fkey(full_name), creator:profiles!leads_created_by_fkey(full_name)";
const ACTIVITY_SELECT =
  "id, kind, body, from_status, to_status, follow_up_on, created_at, actor:profiles!lead_activities_actor_id_fkey(full_name), from_owner_profile:profiles!lead_activities_from_owner_fkey(full_name), to_owner_profile:profiles!lead_activities_to_owner_fkey(full_name)";
const PIPELINE = ["new", "contacted", "qualified", "quote_sent", "won"] as const;

export default async function LeadPage({ params }: PageProps<"/leads/[id]">) {
  const { id } = await params;
  const user = await requireCapability("leads.view");
  const statusLabels = user.role === "sales" ? SALES_LEAD_STATUS_LABELS : LEAD_STATUS_LABELS;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const supabase = await createClient();
  const { data, error } = await supabase.from("leads").select(LEAD_SELECT).eq("id", id).maybeSingle();
  if (isMissingSchema(error) || error?.code === "PGRST200") return <DbUpdateNotice feature="Enquiry follow-ups" />;
  const lead = data as unknown as LeadRow | null;
  if (!lead) notFound();

  const [{ data: staff }, { data: activityData }, { data: dupData }] = await Promise.all([
    supabase.from("profiles").select("id, full_name").eq("is_active", true).in("role", ["sales", "manager", "founder"]).order("full_name"),
    supabase.from("lead_activities").select(ACTIVITY_SELECT).eq("lead_id", id).order("created_at", { ascending: false }).limit(200),
    supabase.rpc("find_lead_duplicates", { p_phone: lead.phone, p_exclude: lead.id }),
  ]);
  const activity = (activityData ?? []) as unknown as LeadActivityRow[];
  const duplicates = (dupData ?? []) as LeadDuplicate[];
  const linkedProjectResult = lead.project_id
    ? await supabase.from("projects").select("id, reference, status").eq("id", lead.project_id).maybeSingle()
    : { data: null };
  const linkedProject = linkedProjectResult.data;
  const paymentStageResult = linkedProject
    ? await supabase.rpc("get_project_payment_stages", { p_project_ids: [linkedProject.id] })
    : { data: null };
  const paymentStages = paymentStageResult.data as Record<string, string> | null;
  const paymentStageValue = linkedProject ? paymentStages?.[linkedProject.id] : undefined;
  const paymentStage = isPaymentStage(paymentStageValue) ? paymentStageValue : null;
  // Sales: the client's active secure payment link (if any) and their own designs link.
  const salesView = user.role === "sales";
  const [payLink, kit] = salesView
    ? await Promise.all([
        linkedProject
          ? supabase
              .rpc("get_project_payment_summaries", { p_project_id: linkedProject.id })
              .then(async ({ data }) => {
                const open = ((data ?? []) as { id: string; payment_link_url: string | null }[]).find((p) => p.payment_link_url);
                return open ? zepPayPage(await getAppOrigin().catch(() => ""), open.id) : null;
              })
          : Promise.resolve(null),
        getSalesKit(user.id),
      ])
    : [null, null];

  const manager = can(user.role, "leads.manage");
  const canWork = manager || lead.assigned_to === user.id || (!lead.assigned_to && (lead.referred_by === user.id || lead.created_by === user.id));
  const today = todayIso();
  const closed = !isOpenLead(lead.status);
  const due = followUpState(lead.follow_up_on, lead.status, today);
  const template = getTemplate(lead.template_id);
  const wa = whatsappLink(lead.phone, `Hello ${lead.name}, this is ZEP Tech Solution following up about your website request (${lead.reference}).`);
  const tel = telLink(lead.phone);

  return (
    <div className="grid gap-6">
      <PageHeader
        back={{ href: "/leads", label: user.role === "sales" ? "My customers" : "Customers" }}
        title={
          <span className="flex flex-wrap items-center gap-2">
            {lead.name}
            <ToneBadge tone={LEAD_STATUS_TONE[lead.status] ?? "muted"}>{statusLabels[lead.status] ?? lead.status}</ToneBadge>
            {due === "overdue" && <ToneBadge tone="danger">Follow-up overdue</ToneBadge>}
            {due === "today" && <ToneBadge tone="warning">Follow up today</ToneBadge>}
            {lead.request_type === "discussion" && <ToneBadge tone="warning">Call requested</ToneBadge>}
          </span>
        }
        description={`${lead.reference} · saved ${formatDateTime(lead.created_at)}`}
        actions={
          <div className="flex flex-wrap gap-2">
          {salesView && canWork && !closed && !lead.project_id && lead.request_type !== "discussion" && (
            <RequestManagementCallButton leadId={lead.id} />
          )}
          {lead.project_id ? (
            <Button asChild>
              <Link href={`/projects/${lead.project_id}`}>Open project</Link>
            </Button>
          ) : (
            canWork && (lead.request_type !== "discussion" || manager) && (
              <ConvertLeadButton
                leadId={lead.id}
                templateId={template ? template.id : null}
                label={lead.request_type === "discussion" ? "Start project after call" : salesView ? "Fill website request" : "Convert to project"}
              />
            )
          )}
          </div>
        }
      />

      {lead.request_type === "discussion" && (
        <Card className="border-2 border-amber-400/50 bg-amber-400/5">
          <CardHeader>
            <CardTitle>Client wants to discuss</CardTitle>
            <CardDescription>This is a call request, not a project yet. Management handles the call; the Sales referral remains attached if it becomes a project.</CardDescription>
          </CardHeader>
          {manager && tel && (
            <CardContent>
              <Button asChild><a href={tel}><Phone /> Call {lead.phone}</a></Button>
            </CardContent>
          )}
        </Card>
      )}

      {salesView && canWork && (
        <SalesNextStep
          lead={lead}
          projectId={linkedProject?.id ?? null}
          projectStatus={linkedProject?.status ?? null}
          paymentStage={paymentStage}
          payLink={payLink}
          designsLink={kit?.designsLink ?? null}
          me={user.fullName.split(" ")[0]}
          login={lead.email && defaultClientPassword(lead.phone) ? { email: lead.email, password: defaultClientPassword(lead.phone)!, loginUrl: `${await getAppOrigin().catch(() => "")}/login?for=client` } : null}
        />
      )}
      <PipelineSteps status={lead.status} labels={statusLabels} />
      {linkedProject && (
        <Card className="border-primary/25">
          <CardHeader>
            <CardTitle className="flex flex-wrap items-center gap-2">
              Project and payment
              {paymentStage && <ToneBadge tone={PAYMENT_STAGE_TONES[paymentStage]}>{PAYMENT_STAGE_LABELS[paymentStage]}</ToneBadge>}
            </CardTitle>
            <CardDescription>
              {STATUS_LABELS[linkedProject.status as keyof typeof STATUS_LABELS] ?? linkedProject.status} · {linkedProject.reference}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap items-center justify-between gap-3">
            <p className="max-w-2xl text-sm text-muted-foreground">
              {linkedProject.status === "draft"
                ? "Finish the client details and choose a design. Its saved package price is fixed; a secure booking link is created from that price. Management sees the project after the payment provider confirms the booking."
                : paymentStage === "link_sent"
                  ? "The official payment link is with the client. Work remains locked until Razorpay confirms the booking payment."
                  : paymentStage === "booking_paid" || paymentStage === "fully_paid"
                    ? "Payment is confirmed. The manager can assign the project to a developer."
                    : "Track the project and payment progress here. Payment status changes only after verified provider confirmation."}
            </p>
            <Button asChild>
              <Link href={linkedProject.status === "draft" ? `/projects/${linkedProject.id}/edit` : `/projects/${linkedProject.id}`}>
                {linkedProject.status === "draft" ? "Finish project details" : "Open project"}
              </Link>
            </Button>
          </CardContent>
        </Card>
      )}
      {lead.status === "lost" && lead.lost_reason && (
        <p className="-mt-3 text-sm text-muted-foreground">
          Lost: <span className="text-foreground">{lead.lost_reason}</span>
        </p>
      )}

      {duplicates.length > 0 && (
        <Card className="border-amber-300 dark:border-amber-800">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <AlertTriangle className="size-4 text-amber-600" /> Same phone number as {duplicates.length} other {user.role === "sales" ? (duplicates.length === 1 ? "contact" : "contacts") : (duplicates.length === 1 ? "enquiry" : "enquiries")}
            </CardTitle>
            <CardDescription>Check before calling so the customer is not contacted twice.</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="divide-y text-sm">
              {duplicates.map((d, i) => (
                <li key={d.id ?? `hidden-${i}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
                  {d.visible && d.id ? (
                    <>
                      <Link href={`/leads/${d.id}`} className="font-medium hover:underline">
                        {d.name}
                      </Link>
                      <span className="text-muted-foreground">{d.reference}</span>
                      {d.status && <ToneBadge tone={LEAD_STATUS_TONE[d.status] ?? "muted"}>{statusLabels[d.status] ?? d.status}</ToneBadge>}
                      <span className="text-muted-foreground">Owner: {d.owner_name ?? "unassigned"}</span>
                    </>
                  ) : (
                    <span className="text-muted-foreground">Handled by another team member — ask a manager before contacting.</span>
                  )}
                  <span className="ml-auto text-xs text-muted-foreground">{formatDate(d.created_at)}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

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
                <DetailRow label="Request type">{lead.request_type === "discussion" ? "Call requested" : "Website project"}</DetailRow>
                {lead.request_type !== "discussion" && <DetailRow label="Service needed">{SERVICE_LABELS[lead.service] ?? lead.service}</DetailRow>}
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

          <Card>
            <CardHeader>
              <CardTitle>Activity</CardTitle>
              <CardDescription>Calls, messages, notes and every change, newest first. History cannot be edited.</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-6">
              {canWork && <LeadActivityForm leadId={lead.id} today={today} closed={closed} />}
              {activity.length === 0 ? (
                <p className="text-sm text-muted-foreground">No activity yet.</p>
              ) : (
                <ol className="grid gap-4 border-l pl-4">
                  {activity.map((a) => (
                    <li key={a.id} className="relative grid gap-0.5">
                      <span className="absolute top-1.5 -left-[21px] size-2.5 rounded-full border-2 border-background bg-primary" />
                      <p className="text-sm">
                        <span className="font-medium">{ACTIVITY_LABELS[a.kind] ?? a.kind}</span>
                        <ActivitySummary a={a} labels={statusLabels} />
                      </p>
                      {a.body && <p className="text-sm whitespace-pre-wrap text-muted-foreground">{a.body}</p>}
                      <p className="text-xs text-muted-foreground" title={formatDateTime(a.created_at)}>
                        {a.actor?.full_name ?? "System"} · {formatRelative(a.created_at)}
                      </p>
                    </li>
                  ))}
                </ol>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="grid content-start gap-6">
          {canWork && (
            <Card>
              <CardHeader>
                <CardTitle>Follow-up</CardTitle>
                {lead.follow_up_on && (
                  <CardDescription className={cn(due === "overdue" && "font-medium text-destructive")}>
                    Planned for {formatDate(lead.follow_up_on)}
                    {due === "overdue" ? " — overdue" : due === "today" ? " — today" : ""}
                  </CardDescription>
                )}
              </CardHeader>
              <CardContent className="grid gap-6">
                <LeadFollowUpForm key={lead.follow_up_on ?? "none"} leadId={lead.id} followUpOn={lead.follow_up_on ?? null} today={today} closed={closed} />
                {!lead.project_id && <LeadStatusForm key={lead.status} leadId={lead.id} status={lead.status} />}
              </CardContent>
            </Card>
          )}
          {can(user.role, "quotes.view") && (
            <QuotesCard leadId={lead.id} projectId={lead.project_id} canCreate={can(user.role, "quotes.manage") && lead.status !== "lost"} />
          )}
          <Card>
            <CardHeader>
              <CardTitle>Owner and source</CardTitle>
              <CardDescription>Internal — never shown to the customer. The source and referrer never change, even when the owner does.</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4 text-sm">
              <dl className="grid gap-3">
                <DetailRow label="Came from">
                  <ToneBadge tone={lead.source === "direct" ? "success" : "info"}>{SOURCE_LABELS[lead.source] ?? lead.source}</ToneBadge>
                </DetailRow>
                <DetailRow label="Referred by">{lead.agent?.full_name ?? "—"}</DetailRow>
                {lead.source === "staff_entry" && <DetailRow label="Added by">{lead.creator?.full_name ?? "—"}</DetailRow>}
                {!manager && <DetailRow label="Current owner">{lead.assignee?.full_name ?? "Unassigned"}</DetailRow>}
              </dl>
              <p className="text-muted-foreground">
                {lead.referred_by
                  ? `${lead.agent?.full_name ?? "The referring agent"} earns the commission when this converts.`
                  : "Direct customer — eligible for the direct-customer discount (see Settings)."}
              </p>
              {manager && <LeadOwnerForm key={lead.assigned_to ?? "none"} leadId={lead.id} ownerId={lead.assigned_to} assignees={staff ?? []} />}
              {!canWork && <p className="text-muted-foreground">Another team member owns this record now. Ask a manager if you need to work on it.</p>}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

function ActivitySummary({ a, labels }: { a: LeadActivityRow; labels: Record<string, string> }) {
  if (a.kind === "status_change" || a.kind === "converted") {
    return (
      <span className="text-muted-foreground">
        {" "}
        · {labels[a.from_status ?? ""] ?? a.from_status} → {labels[a.to_status ?? ""] ?? a.to_status}
      </span>
    );
  }
  if (a.kind === "assignment") {
    return (
      <span className="text-muted-foreground">
        {" "}
        · {a.from_owner_profile?.full_name ?? "Unassigned"} → {a.to_owner_profile?.full_name ?? "Unassigned"}
      </span>
    );
  }
  if (a.follow_up_on) return <span className="text-muted-foreground"> · next follow-up {formatDate(a.follow_up_on)}</span>;
  if (a.kind === "follow_up") return <span className="text-muted-foreground"> · cleared</span>;
  return null;
}

function PipelineSteps({ status, labels }: { status: string; labels: Record<string, string> }) {
  const lost = status === "lost";
  const current = PIPELINE.indexOf(status as (typeof PIPELINE)[number]);
  return (
    <ol className="flex flex-wrap items-center gap-1.5 text-xs" aria-label="Pipeline">
      {PIPELINE.map((s, i) => {
        const done = !lost && current >= 0 && i < current;
        const active = !lost && i === current;
        return (
          <li key={s} className="flex items-center gap-1.5">
            <span
              aria-current={active ? "step" : undefined}
              className={cn(
                "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 font-medium",
                active && "border-primary bg-primary text-primary-foreground",
                done && "border-primary/40 text-primary",
                !active && !done && "text-muted-foreground",
              )}
            >
              {done && <Check className="size-3" />}
              {labels[s]}
            </span>
            {i < PIPELINE.length - 1 && <span className="h-px w-3 bg-border" />}
          </li>
        );
      })}
      <li className="ml-2">
        <span className={cn("inline-flex rounded-full border px-2.5 py-1 font-medium", lost ? "border-destructive bg-destructive/10 text-destructive" : "text-muted-foreground")}>
          {labels.lost}
        </span>
      </li>
    </ol>
  );
}
