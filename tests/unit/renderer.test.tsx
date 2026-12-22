import { readFileSync } from "node:fs";
import path from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { demoPagePath, SITE_TEMPLATES } from "@/lib/site-templates/catalog";
import { SiteRenderer } from "@/components/site-templates/site-renderer";

const root = path.resolve(import.meta.dirname, "../..");
const escapeHtml = (v: string) => v.replaceAll("&", "&amp;").replaceAll("'", "&#x27;");

describe("template renderer", () => {
  it("ships every catalog design with the expanded, versioned page structure", () => {
    expect(SITE_TEMPLATES.length).toBeGreaterThan(0);
    for (const template of SITE_TEMPLATES) {
      expect(template.version).toBeGreaterThan(1);
      expect(template.sections.length, template.id).toBeGreaterThanOrEqual(6);
      for (const kind of ["highlights", "about", "gallery", "cta", "contact"] as const) {
        expect(template.sections.some((section) => section.kind === kind), `${template.id} is missing ${kind}`).toBe(true);
      }
    }
  });

  it("renders the larger design scale and modern motion hooks", () => {
    const template = SITE_TEMPLATES[0];
    const html = renderToStaticMarkup(<SiteRenderer template={template} />);
    expect(html).toContain('data-motion="depth"');
    expect(html).toContain("template-scroll-reveal");
    expect(html).toContain("5.6cqw");
    expect(html).toContain("viewBox=\"0 0 640 500\"");
    expect(html).toContain("max-w-[1600px]");
    expect(html).toContain("template-hero-copy");
  });

  it.each(SITE_TEMPLATES.map((t) => [t.id, t] as const))("renders %s with sample labels and inert links", (_id, template) => {
    const html = renderToStaticMarkup(<SiteRenderer template={template} />);
    expect(html).toContain("SAMPLE DESIGN");
    expect(html).toContain(escapeHtml(template.demo.businessName));
    expect(html).toContain(`data-template="${template.id}"`);
    // Demo buttons never dial or leave this sample site. Premium page links stay local.
    const hrefs = [...html.matchAll(/href="([^"]*)"/g)].map((m) => m[1]);
    expect(hrefs.length).toBeGreaterThanOrEqual(3);
    for (const href of hrefs) {
      expect(href.startsWith("#") || href === `/demo/${template.slug}` || href.startsWith(`/demo/${template.slug}/`), href).toBe(true);
    }
    expect(html).not.toMatch(/tel:|wa\.me|maps\.google|<img|<script/);
    // Multi-page designs distribute sections across their sample pages.
    if(template.pageMode==="multi"){
      const contactPage=template.sections.find(s=>s.kind==="contact")?.page ?? template.pages.at(-1)!;
      const target=contactPage===template.pages[0]?"#contact":demoPagePath(template.slug,contactPage)+"#contact";
      expect(hrefs).toContain(target);
      for (const page of template.pages) expect(hrefs).toContain(demoPagePath(template.slug,page));
      expect(renderToStaticMarkup(<SiteRenderer template={template} page={contactPage}/>)).toContain('id="contact"');
    }
    const visibleKinds = new Set<string>();
    for (const page of template.pages) {
      const pageHtml = renderToStaticMarkup(<SiteRenderer template={template} page={page} />);
      for (const section of template.sections) {
        if (pageHtml.includes(`id="${section.kind}"`)) visibleKinds.add(section.kind);
      }
    }
    for (const s of template.sections) expect(visibleKinds.has(s.kind), `${template.id} is missing ${s.kind}`).toBe(true);
    // Hindi text is marked for screen readers and fonts.
    expect(html).toContain('lang="hi"');
  });

  it("renders compact thumbnails without the full page", () => {
    const t = SITE_TEMPLATES[0];
    const html = renderToStaticMarkup(<SiteRenderer template={t} mode="thumbnail" />);
    expect(html).not.toContain("SAMPLE DESIGN");
    expect(html).not.toContain('id="contact"');
  });

  it("builds the public demo page only from the static catalog (no database, session or project data)", () => {
    const files = [
      "src/app/demo/[slug]/page.tsx",
      "src/components/site-templates/site-renderer.tsx",
      "src/components/site-templates/site-icon.tsx",
      "src/lib/site-templates/catalog.ts",
      "src/lib/site-templates/design.ts",
      "src/lib/site-templates/enrich.ts",
      "src/components/site-templates/render-kit.tsx",
      "src/lib/site-templates/catalog/core.ts",
      "src/lib/site-templates/catalog/extended.ts",
    ];
    for (const file of files) {
      const source = readFileSync(path.join(root, file), "utf8");
      expect(source, file).not.toMatch(/supabase|server-only|@\/lib\/queries|@\/lib\/auth|cookies\(|process\.env/);
    }
  });
});
