import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Download, ExternalLink } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { getMyReferralCode } from "@/lib/queries/projects";
import { can } from "@/lib/domain/roles";
import { CATEGORY_LABELS } from "@/lib/domain/page-templates";
import { demoPath, getTemplateBySlug } from "@/lib/site-templates/catalog";
import { returnableProject } from "@/lib/queries/projects";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DetailRow, PageHeader } from "@/components/page-header";
import { readParam } from "@/components/pagination";
import { PreviewFrame } from "@/components/site-templates/preview-frame";
import { CopyDemoLinkButton } from "@/components/site-templates/template-actions";
import { createClient } from "@/lib/supabase/server";
import { getDisplayPackages } from "@/lib/queries/display-packages";
import { formatPackagePrice, getTemplatePackage } from "@/lib/domain/website-packages";
import { templateTier } from "@/lib/site-templates/tiers";

export async function generateMetadata({ params }: PageProps<"/templates/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  return { title: getTemplateBySlug(slug)?.name ?? "Template" };
}

export default async function TemplatePreviewPage({ params, searchParams }: PageProps<"/templates/[slug]">) {
  const user = await requireUser();
  const { slug } = await params;
  const template = getTemplateBySlug(slug);
  if (!template) notFound();
  const project = await returnableProject(readParam((await searchParams).project), user);
  const canSelect = can(user.role, "project.create");
  const pricePackage = getTemplatePackage(templateTier(template));
  const packages = await getDisplayPackages();
  const activePackage = packages.find((item) => item.slug === pricePackage.slug);
  let canDownloadSource = user.role === "founder";
  if (user.role === "developer") {
    const supabase = await createClient();
    const { data } = await supabase
      .from("projects")
      .select("id")
      .or(`developer_id.eq.${user.id},co_developer_id.eq.${user.id}`)
      .eq("template_id", template.id)
      .limit(1)
      .maybeSingle();
    canDownloadSource = Boolean(data);
  }
  const galleryHref = `/templates?category=${template.category}${project ? `&project=${project.id}` : ""}`;
  const selectHref = project ? `/projects/${project.id}/edit?template=${template.id}` : `/projects/new?template=${template.id}`;

  return (
    <div className="grid gap-6">
      <PageHeader
        back={{ href: galleryHref, label: "All templates" }}
        title={template.name}
        description={`${CATEGORY_LABELS[template.category]} · ${template.style}`}
        actions={
          <>
            {project && (
              <Button variant="outline" asChild>
                <Link href={`/projects/${project.id}/edit`}>
                  <ArrowLeft /> Back to requirements
                </Link>
              </Button>
            )}
            {canSelect && user.role !== "sales" && (
              <Button asChild>
                <Link href={selectHref}>Select template</Link>
              </Button>
            )}
            {user.role === "sales" && (
              <Button asChild>
                <Link href={`/leads/new?intent=project&template=${encodeURIComponent(template.id)}`}>Make order with this design</Link>
              </Button>
            )}
          </>
        }
      />
      <PreviewFrame
        template={template}
        toolbarEnd={
          <>
            <Button variant="outline" size="sm" asChild>
              <a href={demoPath(template.slug)} target="_blank" rel="noopener noreferrer">
                <ExternalLink /> Open customer view
              </a>
            </Button>
            {canDownloadSource && <Button variant="outline" size="sm" asChild>
              <a href={`/api/templates/${template.slug}/download`} download>
                <Download /> Download source
              </a>
            </Button>}
            <CopyDemoLinkButton slug={template.slug} shareCode={user.role === "developer" ? null : await getMyReferralCode(user.id)} />
          </>
        }
      />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>About this design</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="grid gap-3">
              <DetailRow label="Description">{template.description}</DetailRow>
              <DetailRow label="Best for">{template.idealFor}</DetailRow>
              <DetailRow label="Sample layout">{template.pageMode === "multi" ? `${template.pages.length} separate pages · ${template.pages.join(" · ")}` : "Single-page starter sample"}</DetailRow>
              <DetailRow label="Fixed website price">{activePackage?.displayPrice == null ? "Temporarily unavailable" : `${pricePackage.name} · ${formatPackagePrice(activePackage.displayPrice)}`}</DetailRow>
              <DetailRow label="Booking payment">{activePackage?.displayPrice == null ? "Ask the team to confirm availability" : `30% · ${formatPackagePrice(Math.round(activePackage.displayPrice * 30 / 100))}`}</DetailRow>
              <DetailRow label="Version">v{template.version}</DetailRow>
            </dl>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Features</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3">
            <ul className="flex flex-wrap gap-2">
              {template.features.map((f) => (
                <li key={f} className="rounded-full bg-muted px-3 py-1 text-sm">
                  {f}
                </li>
              ))}
            </ul>
            <p className="text-xs text-muted-foreground">
              The business name, people, prices and reviews shown are fictional samples. The customer link shows only this
              sample content and never any client, project or payment information.
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
