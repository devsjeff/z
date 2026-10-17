import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SiteRenderer } from "@/components/site-templates/site-renderer";
import { getTemplate, SITE_TEMPLATES } from "@/lib/site-templates/catalog";
import { personaliseTemplate } from "@/lib/site-templates/personalize";

describe("personalised design preview", () => {
  it("shows the customer's business name, city and description", () => {
    const t = getTemplate("salon-luxe")!;
    const { template } = personaliseTemplate(t, { businessName: "Asha Beauty Studio", city: "Nagpur", about: "Bridal and party makeup in Dharampeth." });
    const html = renderToStaticMarkup(<SiteRenderer template={template} />);
    expect(html).toContain("Asha Beauty Studio");
    expect(html).toContain("Nagpur");
    expect(html).toContain("Bridal and party makeup in Dharampeth.");
    expect(html).not.toContain(t.demo.businessName);
  });

  it("never presents fictional reviews, staff or hours as the customer's", () => {
    for (const t of SITE_TEMPLATES) {
      const { template, replacedSamples } = personaliseTemplate(t, { businessName: "My Shop" });
      expect(template.sections.some((s) => s.kind === "testimonials" || s.kind === "team"), t.id).toBe(false);
      expect(template.demo.hoursSummary).toBe("Your opening hours");
      for (const r of t.demo.testimonials ?? []) expect(JSON.stringify(template.demo)).not.toContain(r.quote);
      for (const m of t.demo.team ?? []) expect(JSON.stringify(template.demo)).not.toContain(m.name);
      expect(replacedSamples.length, t.id).toBeGreaterThan(0);
      // Still renders cleanly.
      expect(() => renderToStaticMarkup(<SiteRenderer template={template} mode="thumbnail" />), t.id).not.toThrow();
    }
  });

  it("falls back to clear placeholders and leaves the catalog untouched", () => {
    const t = getTemplate("cafe-casual")!;
    const before = JSON.stringify(t);
    const { template } = personaliseTemplate(t, { businessName: "   " });
    expect(template.demo.businessName).toBe("Your Business Name");
    expect(template.demo.area).toBe("Your City");
    expect(JSON.stringify(t)).toBe(before);
  });
});
