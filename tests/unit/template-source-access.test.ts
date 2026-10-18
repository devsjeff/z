import { describe, expect, it } from "vitest";
import { canAccessTemplateSource } from "@/lib/domain/template-source-access";

describe("template source access", () => {
  it("allows the founder to access every template source", () => {
    expect(canAccessTemplateSource("founder")).toBe(true);
  });

  it("allows developers only for designs assigned to them", () => {
    expect(canAccessTemplateSource("developer", true)).toBe(true);
    expect(canAccessTemplateSource("developer", false)).toBe(false);
  });

  it.each(["manager", "sales", "client"] as const)("denies %s source access", (role) => {
    expect(canAccessTemplateSource(role, true)).toBe(false);
  });
});
