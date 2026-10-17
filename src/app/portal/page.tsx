import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, ExternalLink, FolderKanban, LifeBuoy, Palette, Plus } from "lucide-react";
import { requireClient } from "@/lib/auth/session";
import { getClientProjects } from "@/lib/queries/client-portal";
import { STATUS_DESCRIPTIONS } from "@/lib/domain/project-status";
import { formatDate } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { EmptyState } from "@/components/page-header";
import { ProjectStatusBadge } from "@/components/status-badges";
import { formatMoney } from "@/lib/domain/money";
import { DbUpdateNotice, isMissingSchema } from "@/components/db-update-notice";

export const metadata: Metadata = { title: "My projects" };

export default async function PortalHome() {
  const user = await requireClient();
  const { projects, error } = await getClientProjects();
  const firstName = user.fullName.split(" ")[0];

  return (
    <div className="grid gap-8">
      <section className="relative overflow-hidden rounded-3xl border bg-[radial-gradient(circle_at_15%_20%,rgba(124,58,237,0.35),transparent_55%),radial-gradient(circle_at_90%_90%,rgba(47,107,255,0.25),transparent_50%)] p-6 sm:p-10">
        <p className="text-sm font-semibold tracking-widest text-primary uppercase">Welcome back</p>
        <h1 className="mt-2 text-3xl font-black tracking-tight sm:text-4xl">Hello, {firstName}</h1>
        <p className="mt-2 max-w-xl text-muted-foreground">Follow your website being built, open preview links, and reach the ZEP team whenever you need help.</p>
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
              <article key={p.id} className="grid gap-4 rounded-2xl border bg-card p-5 shadow-lg shadow-black/20">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="text-lg font-bold">{p.business_name}</h3>
                    <p className="text-xs text-muted-foreground">
                      {p.reference} · updated {formatDate(p.updated_at)}
                    </p>
                  </div>
                  <ProjectStatusBadge status={p.status} />
                </div>
                <p className="text-sm text-muted-foreground">{STATUS_DESCRIPTIONS[p.status]}</p>
                <div className="grid gap-1.5">
                  <div className="flex justify-between text-sm">
                    <span>Progress</span>
                    <span className="font-semibold tabular-nums">{p.progress_percent}%</span>
                  </div>
                  <Progress value={p.progress_percent} aria-label={`Progress ${p.progress_percent}%`} />
                </div>
                <dl className="grid grid-cols-2 gap-3 text-sm">
                  <div>
                    <dt className="text-xs text-muted-foreground">Website package</dt>
                    <dd className="font-semibold">{p.package_name || "To be confirmed"}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">Written project quote</dt>
                    <dd className="font-semibold tabular-nums">{p.quote_amount !== null ? formatMoney(p.quote_amount) : "Not entered yet"}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">Target date</dt>
                    <dd>{formatDate(p.deadline)}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">Design</dt>
                    <dd className="flex items-center gap-1">
                      <Palette className="size-3.5 text-primary" /> {p.design?.name ?? "To be confirmed"}
                    </dd>
                  </div>
                </dl>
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
