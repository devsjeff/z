import { readFileSync } from "node:fs";
import path from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SITE_TEMPLATES } from "@/lib/site-templates/catalog";
import { SiteRenderer } from "@/components/site-templates/site-renderer";

const root = path.resolve(import.meta.dirname, "../..");
const escapeHtml = (v: string) => v.replaceAll("&", "&amp;").replaceAll("'", "&#x27;");

describe("template renderer", () => {
  it.each(SITE_TEMPLATES.map((t) => [t.id, t] as const))("renders %s with sample labels and inert links", (_id, template) => {
    const html = renderToStaticMarkup(<SiteRenderer template={template} />);
    expect(html).toContain("SAMPLE DESIGN");
    expect(html).toContain(escapeHtml(template.demo.businessName));
    expect(html).toContain(`data-template="${template.id}"`);
    // Demo buttons never dial, message or navigate anywhere real.
    const hrefs = [...html.matchAll(/href="([^"]*)"/g)].map((m) => m[1]);
    expect(hrefs.length).toBeGreaterThan(3);
    for (const href of hrefs) expect(href.startsWith("#"), href).toBe(true);
    expect(html).not.toMatch(/tel:|wa\.me|maps\.google|<img|<script/);
    // Every section configured for the template is present.
    for (const s of template.sections) expect(html).toContain(`id="${s.kind}"`);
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
      "src/lib/site-templates/catalog/core.ts",
      "src/lib/site-templates/catalog/extended.ts",
    ];
    for (const file of files) {
      const source = readFileSync(path.join(root, file), "utf8");
      expect(source, file).not.toMatch(/supabase|server-only|@\/lib\/queries|@\/lib\/auth|cookies\(|process\.env/);
    }
  });
});
