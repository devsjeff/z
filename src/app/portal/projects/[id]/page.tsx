import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckCircle2, Circle, CreditCard, ExternalLink, Plus } from "lucide-react";
import { cn } from "cn";
import { requireClient } from "@/lib/auth/session";
import { getClientProject } from "@/lib/queries/client-portal";
import { CLIENT_STATUS_DESCRIPTIONS, CLIENT_STATUS_LABELS, STATUS_PATH, statusProgressIndex } from "@/lib/domain/project-status";
import { formatMoney } from "@/lib/domain/money";
import { CLIENT_PAYMENT_KIND_LABELS, CLIENT_PAYMENT_STATUS_LABELS, PAYMENT_STATUS_TONE } from "@/lib/domain/payments";
import { formatDate, formatDateTime } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ConcernForm } from "@/components/payments/concern-form";
import { Progress } from "@/components/ui/progress";
import { PageHeader } from "@/components/page-header";
import { ClientProjectStatusBadge, ModeBadge, ToneBadge } from "@/components/status-badges";
import { DbUpdateNotice, isMissingSchema } from "@/components/db-update-notice";

export const metadata: Metadata = { title: "Project" };

export default async function ClientProjectPage({ params }: PageProps<"/portal/projects/[id]">) {
  await requireClient();
  const { id } = await params;
  const { project: p, error } = await getClientProject(id);
  if (isMissingSchema(error)) return <DbUpdateNotice feature="The client portal" />;
  if (!p) notFound();
  const current = statusProgressIndex(p.status);

  return (
    <div className="grid gap-6">
      <PageHeader
        back={{ href: "/portal", label: "My projects" }}
        title={
          <span className="flex flex-wrap items-center gap-2">
            {p.business_name} <ClientProjectStatusBadge status={p.status} />
          </span>
        }
        description={`${p.reference} · ${CLIENT_STATUS_DESCRIPTIONS[p.status]}`}
        actions={
          <Button asChild>
            <Link href={`/portal/support/new?project=${p.id}`}>
              <Plus /> Report a problem / ask
            </Link>
          </Button>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="grid content-start gap-6">
          <Card className="border-primary/30 bg-primary/5">
            <CardHeader>
              <CardTitle>Your website package</CardTitle>
              <CardDescription>Your selected website package and agreed project total.</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-2">
              <div>
                <p className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">Selected tier</p>
                <p className="mt-1 text-lg font-bold">{p.package_name || "To be confirmed"}</p>
              </div>
              <div>
                <p className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">Written project quote</p>
                <p className="mt-1 text-lg font-bold tabular-nums">
                  {p.quote_amount !== null ? formatMoney(p.quote_amount) : "Not entered yet"}
                </p>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>What is happening</CardTitle>
              <CardDescription>
                Current stage: {CLIENT_STATUS_LABELS[p.status]} · Target date: {formatDate(p.deadline)}
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-5">
              <div className="grid gap-1.5">
                <div className="flex justify-between text-sm">
                  <span>Build progress</span>
                  <span className="font-semibold tabular-nums">{p.progress_percent}%</span>
                </div>
                <Progress value={p.progress_percent} aria-label="Build progress" />
              </div>
              <ol className="grid gap-2 sm:grid-cols-2">
                {STATUS_PATH.filter((s) => s !== "draft").map((s) => {
                  const idx = STATUS_PATH.indexOf(s);
                  const done = p.status !== "cancelled" && idx <= current;
                  return (
                    <li
                      key={s}
                      className={cn("flex items-center gap-2 text-sm", done ? "text-foreground" : "text-muted-foreground")}
                    >
                      {done ? <CheckCircle2 className="text-primary size-4" /> : <Circle className="size-4" />}
                      {CLIENT_STATUS_LABELS[s]}
                    </li>
                  );
                })}
              </ol>
            </CardContent>
          </Card>

          {(p.preview_url || p.live_url) && (
            <div className="grid gap-3 sm:grid-cols-2">
              {p.preview_url && (
                <a
                  href={p.preview_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="bg-card hover:border-primary/50 rounded-2xl border p-4"
                >
                  <p className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">Manager-approved preview</p>
                  <p className="text-primary mt-1 flex items-center gap-1 truncate">
                    {p.preview_url} <ExternalLink className="size-3.5 shrink-0" />
                  </p>
                </a>
              )}
              {p.live_url && (
                <a
                  href={p.live_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="border-primary/40 bg-primary/10 rounded-2xl border p-4"
                >
                  <p className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">Live website</p>
                  <p className="text-primary mt-1 flex items-center gap-1 truncate">
                    {p.live_url} <ExternalLink className="size-3.5 shrink-0" />
                  </p>
                </a>
              )}
            </div>
          )}

          <Card>
            <CardHeader>
              <CardTitle>Website pages ({p.pages?.length ?? 0})</CardTitle>
              {p.design && (
                <CardDescription>
                  Design: {p.design.name}
                  {p.design.slug && (
                    <>
                      {" · "}
                      <a
                        href={`/demo/${p.design.slug}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-primary hover:underline"
                      >
                        view the sample design
                      </a>
                    </>
                  )}
                </CardDescription>
              )}
            </CardHeader>
            <CardContent>
              <ol className="flex flex-wrap gap-2">
                {(p.pages ?? []).map((name, i) => (
                  <li key={`${name}-${i}`} className="bg-muted/40 rounded-lg border px-2.5 py-1 text-sm">
                    {name}
                  </li>
                ))}
              </ol>
            </CardContent>
          </Card>
        </div>

        <div className="grid content-start gap-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <CreditCard className="size-4" /> Payments
              </CardTitle>
            </CardHeader>
            <CardContent>
              {p.quote_amount !== null && (
                <div className="bg-muted/20 mb-3 rounded-xl border p-3 text-sm">
                  <div className="flex justify-between gap-2">
                    <span>Project total</span>
                    <strong className="tabular-nums">{formatMoney(p.quote_amount)}</strong>
                  </div>
                  <div className="text-muted-foreground mt-1 flex justify-between gap-2">
                    <span>Confirmed so far</span>
                    <span className="tabular-nums">
                      {formatMoney(
                        (p.payments ?? []).reduce((sum, pay) => sum + Math.max(0, pay.amount_paid - pay.amount_refunded), 0),
                      )}
                    </span>
                  </div>
                  <p className="text-muted-foreground mt-2 text-xs">
                    Booking payment starts work. The final balance is requested after your preview is approved, before live
                    handover.
                  </p>
                </div>
              )}
              {(p.payments ?? []).length === 0 ? (
                <p className="text-muted-foreground text-sm">No payment link is waiting for you right now.</p>
              ) : (
                <ul className="grid gap-3">
                  {p.payments!.map((pay) => (
                    <li key={pay.reference} className="grid gap-2 rounded-xl border p-3 text-sm">
                      <div className="flex justify-between gap-2">
                        <span className="font-medium">{CLIENT_PAYMENT_KIND_LABELS[pay.kind]}</span>
                        <span className="font-semibold tabular-nums">{formatMoney(pay.amount, pay.currency)}</span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        <ToneBadge tone={PAYMENT_STATUS_TONE[pay.status]}>{CLIENT_PAYMENT_STATUS_LABELS[pay.status]}</ToneBadge>
                        {pay.mode === "simulated" && <ModeBadge mode="simulated" />}
                      </div>
                      {pay.pay_url && (
                        <Button size="sm" asChild>
                          <a href={pay.pay_url} target="_blank" rel="noopener noreferrer">
                            Pay now
                          </a>
                        </Button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
              <div className="mt-3 grid gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs">
                <p className="font-semibold">Pay only with the “Pay now” button here.</p>
                <p className="text-muted-foreground">
                  ZEP never asks you to pay in cash, to a personal UPI ID or to a personal bank account, and never asks for your
                  card number or UPI PIN. Your website is handed over only after payment through this official link.
                </p>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Asked to pay another way?</CardTitle>
              <CardDescription>Tell our founder privately. Staff cannot see these reports.</CardDescription>
            </CardHeader>
            <CardContent>
              <ConcernForm defaultProjectId={p.id} />
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Timeline</CardTitle>
            </CardHeader>
            <CardContent>
              <ol className="relative grid gap-3 border-l pl-4">
                {(p.timeline ?? []).map((t, i) => (
                  <li key={i} className="relative text-sm">
                    <span className="border-background bg-primary absolute top-1.5 -left-[21px] size-2.5 rounded-full border-2" />
                    <p className="font-medium">{CLIENT_STATUS_LABELS[t.status]}</p>
                    <p className="text-muted-foreground text-xs">{formatDateTime(t.at)}</p>
                  </li>
                ))}
              </ol>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
