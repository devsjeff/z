import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/session";
import { can } from "@/lib/domain/roles";
import { getProject, getProjectRelations, toFormValues } from "@/lib/queries/projects";
import { PageHeader } from "@/components/page-header";
import { IntakeWizard } from "../../intake-wizard";
import { applyTemplateChoice } from "@/lib/site-templates/apply";
import { getDisplayPackages } from "@/lib/queries/display-packages";

export const metadata: Metadata = { title: "Edit request" };

export default async function EditProjectPage({ params, searchParams }: PageProps<"/projects/[id]/edit">) {
  const { id } = await params;
  const { template } = await searchParams;
  const user = await requireUser();
  const project = await getProject(id);
  if (!project) notFound();

  const isOwner = project.sales_agent_id === user.id;
  const isDraft = project.status === "draft";
  const canEditDraft = isDraft && (isOwner || can(user.role, "project.correct"));
  const canCorrect = !isDraft && can(user.role, "project.correct") && !["completed", "cancelled"].includes(project.status);
  if (!canEditDraft && !canCorrect) redirect(`/projects/${id}`);

  const { pages, assets } = await getProjectRelations(id, user.role);
  const livePackages = await getDisplayPackages();
  const packagePrices = Object.fromEntries(livePackages.map((item) => [item.slug, item.displayPrice]));
  return (
    <div className="mx-auto grid max-w-4xl gap-6">
      <PageHeader
        title={canCorrect ? `Correct requirements · ${project.reference}` : `Continue draft · ${project.reference}`}
        description={
          canCorrect
            ? "Corrections are recorded with your reason. The original submission is always kept."
            : "Finish the details and submit the request to managers."
        }
        back={{ href: `/projects/${id}`, label: "Back to project" }}
      />
      <IntakeWizard
        mode={canCorrect ? "correct" : "edit-draft"}
        salesMode={user.role === "sales"}
        projectId={id}
        initialValues={applyTemplateChoice(toFormValues(project, pages), template)}
        savedTemplateId={project.design_mode === "template" ? project.template_id : null}
        packagePrices={packagePrices}
        existingAssets={assets.map((a) => ({ id: a.id, kind: a.kind, originalName: a.original_name, sizeBytes: a.size_bytes }))}
      />
    </div>
  );
}
