import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { getMyReferralCode } from "@/lib/queries/projects";
import { can } from "@/lib/domain/roles";
import { isCategory } from "@/lib/domain/page-templates";
import { returnableProject } from "@/lib/queries/projects";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/page-header";
import { readParam } from "@/components/pagination";
import { TemplateGallery } from "@/components/site-templates/template-gallery";
import { createClient } from "@/lib/supabase/server";
import { getDisplayPackages } from "@/lib/queries/display-packages";

export const metadata: Metadata = { title: "Website templates" };

export default async function TemplatesPage({ searchParams }: PageProps<"/templates">) {
  const user = await requireUser();
  const sp = await searchParams;
  const category = readParam(sp.category);
  const startProject = readParam(sp.startProject) === "1";
  const project = await returnableProject(readParam(sp.project), user);
  const canSelect = can(user.role, "project.create");
  const livePackages = await getDisplayPackages();
  const packagePrices = Object.fromEntries(livePackages.map((item) => [item.slug, item.displayPrice]));
  const canDownloadAll = user.role === "founder";
  let downloadableTemplateIds: string[] = [];
  if (user.role === "developer") {
    const supabase = await createClient();
    const { data } = await supabase
      .from("projects")
      .select("template_id")
      .or(`developer_id.eq.${user.id},co_developer_id.eq.${user.id}`)
      .not("template_id", "is", null);
    downloadableTemplateIds = [...new Set((data ?? []).map((row) => row.template_id).filter((id): id is string => Boolean(id)))];
  }
  const backHref = project ? `/projects/${project.id}/edit` : startProject ? "/dashboard" : canSelect ? "/projects/new" : null;

  return (
    <div className="grid gap-6">
      <PageHeader
        title="Website templates"
        description={startProject && user.role === "sales"
          ? "Choose a design the customer has agreed to buy. The fixed package price is shown on each design."
          : "Show clients real design options on your phone or laptop. Every design uses fictional sample content, so the customer link is safe to share."}
        actions={
          backHref && (
            <Button variant="outline" asChild>
                <Link href={backHref}>
                <ArrowLeft /> {startProject ? "Back to dashboard" : "Back to requirements"}
              </Link>
            </Button>
          )
        }
      />
      {user.role === "developer" && (
        <p className="rounded-xl border bg-muted/40 p-3 text-sm text-muted-foreground">
          Templates are design references agreed with clients. They are not built client websites.
        </p>
      )}
      <TemplateGallery
        mode="browse"
        initialCategory={category && isCategory(category) && category !== "other" ? category : ""}
        canSelect={canSelect}
        salesLeadMode={user.role === "sales"}
        salesOrderMode={user.role === "sales" && startProject}
        returnProjectId={project?.id ?? null}
        canDownloadAll={canDownloadAll}
        downloadableTemplateIds={downloadableTemplateIds}
        packagePrices={packagePrices}
        shareCode={user.role === "sales" ? await getMyReferralCode(user.id) : null}
      />
    </div>
  );
}
