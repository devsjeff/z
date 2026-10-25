import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Button } from "@/components/ui/button";

/**
 * Regression tests for the "every click reloads the page / jumps back to the
 * same screen" reports:
 * 1. Plain <form method="get"> filters did a full browser reload; they must use
 *    next/form <Form> (client-side navigation).
 * 2. A <Button> without a type inside a form submitted the form.
 * 3. Saving a new request draft navigated to another route, remounting the
 *    wizard back at step 1.
 */
const SRC = path.resolve(import.meta.dirname, "../../src");
function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    return statSync(full).isDirectory() ? files(full) : name.endsWith(".tsx") ? [full] : [];
  });
}

describe("navigation regressions", () => {
  it("has no full-reload GET forms (use next/form)", () => {
    const offenders = files(SRC).filter((f) => /<form[^>]*method=["']get["']/i.test(readFileSync(f, "utf8")));
    expect(offenders.map((f) => path.relative(SRC, f))).toEqual([]);
  });

  it("renders Button as type=button unless told otherwise", () => {
    expect(renderToStaticMarkup(<Button>Open</Button>)).toContain('type="button"');
    expect(renderToStaticMarkup(<Button type="submit">Save</Button>)).toContain('type="submit"');
    // asChild: the child element decides (links must not get a type attribute).
    expect(renderToStaticMarkup(<Button asChild><a href="/x">Go</a></Button>)).not.toContain("type=");
  });

  it("keeps the request wizard mounted when a new draft is saved", () => {
    const wizard = readFileSync(path.join(SRC, "app/(app)/projects/intake-wizard.tsx"), "utf8");
    expect(wizard).not.toMatch(/router\.replace\(`\/projects\/\$\{id\}\/edit`\)/);
    expect(wizard).toContain('window.history.replaceState(null, "", `/projects/${id}/edit`)');
  });

  it("does not prefetch every private dashboard page from the always-visible sidebar", () => {
    const sidebar = readFileSync(path.join(SRC, "components/app-shell/sidebar-nav.tsx"), "utf8");
    // Only the few "Overview" pages (dashboard, calls, tasks…) are prefetched.
    expect(sidebar).toContain('prefetch={item.section === "Overview" ? "auto" : false}');
  });

  it("labels fictional prices without presenting them as one confusing range", () => {
    const gallery = readFileSync(path.join(SRC, "components/site-templates/template-gallery.tsx"), "utf8");
    expect(gallery).not.toContain("samplePriceRange");
    expect(gallery).toContain("Prices inside the design are fictional sample business prices, separate from this website package.");
  });
});
