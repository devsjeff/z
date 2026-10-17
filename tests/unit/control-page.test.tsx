import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const { requireCapability } = vi.hoisted(() => ({ requireCapability: vi.fn(async () => ({ id: "founder", role: "founder" })) }));
vi.mock("@/lib/auth/session", () => ({ requireCapability }));

describe("founder control panel", () => {
  it("renders the operational areas and requires founder settings permission", async () => {
    const { default: ControlPage } = await import("@/app/(app)/control/page");
    const html = renderToStaticMarkup(await ControlPage());

    expect(requireCapability).toHaveBeenCalledWith("settings.manage");
    expect(html).toContain("Founder control panel");
    expect(html).toContain("Project pipeline");
    expect(html).toContain("Payment ledger");
    expect(html).toContain("Team and accounts");
    expect(html).toContain("Website packages");
    expect(html).toContain("Audit log");
    expect(html).toContain('href="/projects"');
    expect(html).toContain('href="/payments/concerns"');
  });
});
