import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Check, ExternalLink, FolderKanban, LifeBuoy, Palette, Plus } from "lucide-react";
import { cn } from "cn";
import { requireClient } from "@/lib/auth/session";
import { getClientProjects } from "@/lib/queries/client-portal";
import { CLIENT_STATUS_DESCRIPTIONS } from "@/lib/domain/project-status";
import { formatDate } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { EmptyState } from "@/components/page-header";
import { ClientProjectStatusBadge } from "@/components/status-badges";
import { formatMoney } from "@/lib/domain/money";
import { CLIENT_PAYMENT_KIND_LABELS, CLIENT_PAYMENT_STATUS_LABELS } from "@/lib/domain/payments";
import { DbUpdateNotice, isMissingSchema } from "@/components/db-update-notice";
import { CLIENT_STEPS, clientStepIndex } from "@/lib/domain/project-flow";
import type { ProjectStatus } from "@/lib/domain/project-status";
import { getMyAnnouncements } from "@/lib/queries/workspace";
import { AnnouncementStrip } from "@/components/workspace/announcements";
import { DashboardActionCenter, type DashboardAction } from "@/components/dashboard/action-center";

export const metadata: Metadata = { title: "My projects" };

export default async function PortalHome() {
  const user = await requireClient();
  const [{ projects, error }, announcements] = await Promise.all([getClientProjects(), getMyAnnouncements()]);
  const firstName = user.fullName.split(" ")[0];
  const actions: DashboardAction[] = [];

  for (const project of projects) {
    const due = project.payment_summary?.next_payment;
    if (!due) continue;
    actions.push({
      id: `payment:${project.id}`,
      kind: "payment",
      title: `${CLIENT_PAYMENT_KIND_LABELS[due.kind]} due · ${project.business_name}`,
      detail: due.pay_url
        ? `${formatMoney(due.amount)}. Pay only through this secure ZEP link.`
        : "Your secure payment link is being prepared. Check here again soon.",
      href: due.pay_url ?? `/portal/projects/${project.id}`,
      buttonLabel: due.pay_url ? `Pay ${formatMoney(due.amount)}` : "Check payment status",
      external: Boolean(due.pay_url),
    });
  }

  const previewProject = projects.find((project) => project.preview_url);
  if (previewProject) {
    actions.push({
      id: `preview:${previewProject.id}`,
      kind: "preview",
      title: `Your website preview is ready · ${previewProject.business_name}`,
      detail: "Open the preview, then use project details to send feedback or request a change.",
      href: previewProject.preview_url!,
      buttonLabel: "View website preview",
      external: true,
    });
  }

  if (!actions.length && projects[0]) {
    actions.push({
      id: `progress:${projects[0].id}`,
      kind: "progress",
      title: `Your website is in progress · ${projects[0].business_name}`,
      detail: "See the latest status, progress and next step from the team.",
      href: `/portal/projects/${projects[0].id}`,
      buttonLabel: "See project progress",
    });
  }

  if (projects.length === 0) {
    actions.push({
      id: "help:project",
      kind: "help",
      title: "Need help finding your website project?",
      detail: "Send a message to the ZEP team and we will check your account.",
      href: "/portal/support/new",
      buttonLabel: "Contact the team",
    });
  }

  return (
    <div className="grid gap-8">
      <section className="relative overflow-hidden rounded-3xl border bg-[radial-gradient(circle_at_15%_20%,rgba(124,58,237,0.35),transparent_55%),radial-gradient(circle_at_90%_90%,rgba(47,107,255,0.25),transparent_50%)] p-6 sm:p-10">
        <p className="text-primary text-sm font-semibold tracking-widest uppercase">Your client dashboard</p>
        <h1 className="mt-2 text-3xl font-black tracking-tight sm:text-4xl">Hello, {firstName}</h1>
        <p className="text-muted-foreground mt-2 max-w-xl">
          See what stage your website is at, check payments, and open your approved preview or live site.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Button size="lg" asChild>
            <Link href="/portal/support/new">
              <Plus /> New support request
            </Link>
          </Button>
          <Button size="lg" variant="outline" asChild>
            <Link href="/portal/support">
              <LifeBuoy /> My requests
            </Link>
          </Button>
        </div>
      </section>

      <AnnouncementStrip items={announcements} allHref={null} />
      <DashboardActionCenter role="client" userId={user.id} actions={actions.slice(0, 5)} />

      {isMissingSchema(error) ? (
        <DbUpdateNotice feature="The client portal" />
      ) : projects.length === 0 ? (
        <EmptyState
          icon={FolderKanban}
          title="No projects linked yet"
          description="Once ZEP links your website project to your account, you will see its progress here. Contact your ZEP manager if this takes longer than expected."
        />
      ) : (
        <section className="grid gap-4">
          <h2 className="text-xl font-bold">Your projects</h2>
          <div className="grid gap-4 md:grid-cols-2">
            {projects.map((p) => (
              <article key={p.id} className="bg-card grid gap-4 rounded-2xl border p-5 shadow-lg shadow-black/20">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="text-lg font-bold">{p.business_name}</h3>
                    <p className="text-muted-foreground text-xs">
                      {p.reference} · updated {formatDate(p.updated_at)}
                    </p>
                  </div>
                  <ClientProjectStatusBadge status={p.status} />
                </div>
                <ClientSteps status={p.status} />
                <p className="text-sm">
                  <span className="font-semibold">What happens next: </span>
                  <span className="text-muted-foreground">{CLIENT_STATUS_DESCRIPTIONS[p.status]}</span>
                </p>
                <div className="grid gap-1.5">
                  <div className="flex justify-between text-sm">
                    <span>Progress</span>
                    <span className="font-semibold tabular-nums">{p.progress_percent}%</span>
                  </div>
                  <Progress value={p.progress_percent} aria-label={`Progress ${p.progress_percent}%`} />
                </div>
                <dl className="grid grid-cols-2 gap-3 text-sm">
                  <div>
                    <dt className="text-muted-foreground text-xs">Website package</dt>
                    <dd className="font-semibold">{p.package_name || "To be confirmed"}</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground text-xs">Target date</dt>
                    <dd>{formatDate(p.deadline)}</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground text-xs">Design</dt>
                    <dd className="flex items-center gap-1">
                      <Palette className="text-primary size-3.5" /> {p.design?.name ?? "To be confirmed"}
                    </dd>
                  </div>
                </dl>
                {p.payment_summary?.total != null && (
                  <div className="bg-muted/20 grid gap-1 rounded-xl border p-3 text-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-medium">Payments</span>
                      <span className="tabular-nums">
                        {formatMoney(p.payment_summary.paid)} received of {formatMoney(p.payment_summary.total)}
                      </span>
                    </div>
                    {p.payment_summary.next_payment ? (
                      <div className="text-muted-foreground flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span>
                          {CLIENT_PAYMENT_KIND_LABELS[p.payment_summary.next_payment.kind]} ·{" "}
                          {CLIENT_PAYMENT_STATUS_LABELS[p.payment_summary.next_payment.status]}
                        </span>
                        {p.payment_summary.next_payment.pay_url ? (
                          <a
                            className="text-primary font-semibold hover:underline"
                            href={p.payment_summary.next_payment.pay_url}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            Pay {formatMoney(p.payment_summary.next_payment.amount)}
                          </a>
                        ) : (
                          <span>{formatMoney(p.payment_summary.next_payment.amount)}</span>
                        )}
                      </div>
                    ) : p.payment_summary.balance > 0 ? (
                      <p className="text-muted-foreground text-xs">
                        {p.status === "ready_for_delivery"
                          ? `Your preview is approved. The final payment link for ${formatMoney(p.payment_summary.balance)} will appear here after ZEP approval.`
                          : `The remaining ${formatMoney(p.payment_summary.balance)} is due after your preview is approved.`}
                      </p>
                    ) : (
                      <p className="text-muted-foreground text-xs">Your project payments are complete.</p>
                    )}
                  </div>
                )}
                <div className="flex flex-wrap gap-2">
                  {p.live_url && (
                    <Button size="sm" asChild>
                      <a href={p.live_url} target="_blank" rel="noopener noreferrer">
                        <ExternalLink /> Live website
                      </a>
                    </Button>
                  )}
                  {p.preview_url && (
                    <Button size="sm" variant="outline" asChild>
                      <a href={p.preview_url} target="_blank" rel="noopener noreferrer">
                        <ExternalLink /> Preview
                      </a>
                    </Button>
                  )}
                  <Button size="sm" variant="ghost" asChild className="ml-auto">
                    <Link href={`/portal/projects/${p.id}`}>
                      Details <ArrowRight />
                    </Link>
                  </Button>
                </div>
                {p.open_tickets > 0 && <p className="text-xs text-amber-300">{p.open_tickets} open support request(s)</p>}
              </article>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

/** Five plain steps from request to live website; the current one is highlighted. */
function ClientSteps({ status }: { status: ProjectStatus }) {
  const current = clientStepIndex(status);
  if (current === null) return null;
  return (
    <ol className="grid grid-cols-5 gap-1" aria-label="Project steps">
      {CLIENT_STEPS.map((step, i) => {
        const done = i < current || (i === current && status === "completed");
        const now = i === current && !done;
        return (
          <li key={step.label} className="grid justify-items-center gap-1 text-center" aria-current={now ? "step" : undefined}>
            <span
              className={cn(
                "flex size-7 items-center justify-center rounded-full border text-xs font-semibold",
                done && "border-emerald-500 bg-emerald-500 text-white",
                now && "border-primary bg-primary text-primary-foreground",
                !done && !now && "text-muted-foreground",
              )}
            >
              {done ? <Check className="size-3.5" /> : i + 1}
            </span>
            <span className={cn("text-[11px] leading-tight", now ? "font-semibold" : "text-muted-foreground")}>{step.label}</span>
          </li>
        );
      })}
    </ol>
  );
}
