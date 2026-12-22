import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SiteRenderer } from "@/components/site-templates/site-renderer";
import { getTemplateBySlug, templatePageSlug } from "@/lib/site-templates/catalog";

// Every design has many sample pages (about a thousand in total), so each one is
// rendered on its first visit and then cached, not at build time.
export function generateStaticParams() {
  return [];
}

export async function generateMetadata({ params }: PageProps<"/demo/[slug]/[page]">): Promise<Metadata> {
  const { slug, page } = await params;
  const template = getTemplateBySlug(slug);
  const pageName = template?.pages.find((name) => templatePageSlug(name) === page);
  return {
    title: template && pageName ? `${pageName} — ${template.name}` : "Sample design",
    description: "Website design page with fictional sample content.",
    robots: { index: false, follow: false },
  };
}

export default async function DemoSubpage({ params }: PageProps<"/demo/[slug]/[page]">) {
  const { slug, page } = await params;
  const template = getTemplateBySlug(slug);
  const pageName = template?.pages.find((name) => templatePageSlug(name) === page);
  if (!template || template.pageMode !== "multi" || !pageName || templatePageSlug(pageName) === "home") notFound();
  return (
    <main lang="en" className="min-h-svh">
      <SiteRenderer template={template} page={pageName} />
    </main>
  );
}
