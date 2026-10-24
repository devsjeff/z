import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTemplateBySlug, SITE_TEMPLATES } from "@/lib/site-templates/catalog";
import { SiteRenderer } from "@/components/site-templates/site-renderer";
import { DemoSalesAction } from "@/components/site-templates/demo-sales-action";

/**
 * PUBLIC, customer-safe design preview. It renders only the fixed sample
 * content stored in the template catalog — no database access, no session,
 * no project, staff, payment or client information. Safe to share.
 */
export const dynamicParams = false;

export function generateStaticParams() {
  return SITE_TEMPLATES.map((t) => ({ slug: t.slug }));
}

export async function generateMetadata({ params }: PageProps<"/demo/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const template = getTemplateBySlug(slug);
  return {
    title: template ? `Sample design — ${template.name}` : "Sample design",
    description: "Website design preview with fictional sample content.",
    robots: { index: false, follow: false },
  };
}

export default async function DemoPage({ params }: PageProps<"/demo/[slug]">) {
  const { slug } = await params;
  const template = getTemplateBySlug(slug);
  if (!template) notFound();
  return (
    <main lang="en" className="min-h-svh">
      <SiteRenderer template={template} />
      <DemoSalesAction templateId={template.id} />
    </main>
  );
}
