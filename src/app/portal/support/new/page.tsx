import type { Metadata } from "next";
import { requireClient } from "@/lib/auth/session";
import { getClientProjects } from "@/lib/queries/client-portal";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/page-header";
import { readParam } from "@/components/pagination";
import { NewTicketForm } from "@/components/support/ticket-forms";
import { DbUpdateNotice, isMissingSchema } from "@/components/db-update-notice";

export const metadata: Metadata = { title: "New request" };

export default async function PortalNewTicketPage({ searchParams }: PageProps<"/portal/support/new">) {
  await requireClient();
  const project = readParam((await searchParams).project);
  const { projects, error } = await getClientProjects();
  if (isMissingSchema(error)) return <DbUpdateNotice feature="Support requests" />;
  return (
    <div className="mx-auto grid max-w-3xl gap-6">
      <PageHeader back={{ href: "/portal/support", label: "Support" }} title="New request" description="Tell us what you need. The more detail, the faster we can help." />
      <Card>
        <CardContent className="pt-6">
          <NewTicketForm
            projects={projects.map((p) => ({ id: p.id, label: `${p.business_name} (${p.reference})` }))}
            defaultProjectId={project}
            detailBase="/portal/support"
            isClient
          />
        </CardContent>
      </Card>
    </div>
  );
}
