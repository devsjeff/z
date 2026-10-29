import type { Metadata } from "next";
import Link from "next/link";
import { CreditCard, ExternalLink, ShieldCheck } from "lucide-react";
import { requireClient } from "@/lib/auth/session";
import { getClientProject, getClientProjects, type ClientProject } from "@/lib/queries/client-portal";
import { formatMoney } from "@/lib/domain/money";
import { CLIENT_PAYMENT_KIND_LABELS, CLIENT_PAYMENT_STATUS_LABELS, PAYMENT_STATUS_TONE } from "@/lib/domain/payments";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/page-header";
import { ModeBadge, ToneBadge } from "@/components/status-badges";
import { DbUpdateNotice, isMissingSchema } from "@/components/db-update-notice";

export const metadata: Metadata = { title: "Payments" };

/** Money actually received for a project (paid minus refunded). */
function received(project: ClientProject): number {
  return (project.payments ?? []).reduce((sum, pay) => sum + Math.max(0, pay.amount_paid - pay.amount_refunded), 0);
}

/** Every payment of every project the client can see, with totals. Uses the same customer-safe RPCs as the project pages. */
export default async function PortalPaymentsPage() {
  await requireClient();
  const { projects: list, error } = await getClientProjects();
  if (isMissingSchema(error)) return <DbUpdateNotice feature="The client portal" />;
  const projects = (await Promise.all(list.map((p) => getClientProject(p.id)))).map((r) => r.project).filter((p): p is ClientProject => p !== null);

  const total = projects.reduce((sum, p) => sum + (p.quote_amount ?? 0), 0);
  const paid = projects.reduce((sum, p) => sum + received(p), 0);
  const due = projects.flatMap((p) => (p.payments ?? []).filter((pay) => pay.pay_url).map((pay) => ({ project: p, pay })));

  return (
    <div className="grid gap-6">
      <PageHeader title="Payments" description="Everything you have paid and what is still due, for all your projects." />

      <div className="grid gap-3 sm:grid-cols-3">
        {[
          { label: "Project total", value: formatMoney(total), tone: "from-primary/15" },
          { label: "Paid so far", value: formatMoney(paid), tone: "from-emerald-500/15" },
          { label: "Remaining", value: formatMoney(Math.max(0, total - paid)), tone: "from-amber-500/15" },
        ].map((s) => (
          <Card key={s.label} className={`bg-gradient-to-br ${s.tone} to-transparent`}>
            <CardContent className="grid gap-1 pt-6">
              <span className="text-xs font-medium text-muted-foreground uppercase">{s.label}</span>
              <span className="text-2xl font-bold tabular-nums">{s.value}</span>
            </CardContent>
          </Card>
        ))}
      </div>

      {due.length > 0 && (
        <Card className="border-primary/40">
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><CreditCard className="size-4" /> Waiting for your payment</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3">
            {due.map(({ project, pay }) => (
              <div key={pay.reference} className="flex flex-wrap items-center gap-3 rounded-xl border p-3 text-sm">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{CLIENT_PAYMENT_KIND_LABELS[pay.kind]} · {project.business_name}</p>
                  <p className="text-xs text-muted-foreground">Ref {pay.reference}</p>
                </div>
                <Button asChild>
                  <a href={pay.pay_url!} target="_blank" rel="noopener noreferrer">
                    Pay {formatMoney(pay.amount, pay.currency)} <ExternalLink />
                  </a>
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {projects.length === 0 ? (
        <Card>
          <CardContent className="pt-6 text-sm text-muted-foreground">No projects are linked to your account yet. Your ZEP Sales representative adds them.</CardContent>
        </Card>
      ) : (
        projects.map((p) => (
          <Card key={p.id}>
            <CardHeader>
              <CardTitle className="flex flex-wrap items-center justify-between gap-2">
                <Link href={`/portal/projects/${p.id}`} className="hover:underline">{p.business_name}</Link>
                <span className="text-sm font-medium text-muted-foreground tabular-nums">
                  {formatMoney(received(p))} of {p.quote_amount !== null ? formatMoney(p.quote_amount) : "—"} paid
                </span>
              </CardTitle>
              <CardDescription>{p.package_name} · Ref {p.reference}</CardDescription>
            </CardHeader>
            <CardContent>
              {(p.payments ?? []).length === 0 ? (
                <p className="text-sm text-muted-foreground">No payments yet.</p>
              ) : (
                <ul className="divide-y rounded-xl border">
                  {p.payments!.map((pay) => (
                    <li key={pay.reference} className="flex flex-wrap items-center gap-3 p-3 text-sm">
                      <div className="min-w-0 flex-1">
                        <p className="font-medium">{CLIENT_PAYMENT_KIND_LABELS[pay.kind]}</p>
                        <p className="text-xs text-muted-foreground">Ref {pay.reference}{pay.amount_refunded > 0 ? ` · ${formatMoney(pay.amount_refunded, pay.currency)} refunded` : ""}</p>
                      </div>
                      <span className="font-semibold tabular-nums">{formatMoney(pay.amount, pay.currency)}</span>
                      <ToneBadge tone={PAYMENT_STATUS_TONE[pay.status]}>{CLIENT_PAYMENT_STATUS_LABELS[pay.status]}</ToneBadge>
                      {pay.mode === "simulated" && <ModeBadge mode="simulated" />}
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        ))
      )}

      <p className="flex items-start gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs">
        <ShieldCheck className="size-4 shrink-0 text-amber-600" />
        Pay only with the official &ldquo;Pay&rdquo; buttons in this portal. ZEP never asks for cash, a personal UPI ID, your card number or UPI PIN.
      </p>
    </div>
  );
}
