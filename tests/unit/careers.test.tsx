import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { CAREERS_COPY, type CareersCopy } from "@/app/(site)/careers/copy";

vi.mock("@/app/(auth)/actions", () => ({
  signInAction: async () => ({}),
  requestPasswordResetAction: async () => ({}),
  updatePasswordAction: async () => ({}),
}));

/** Every string array must have the same length in both languages (nothing left untranslated). */
function shapeOf(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(shapeOf);
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, shapeOf(v)]));
  return typeof value;
}

describe("careers page text", () => {
  it("has the same sections, lists and list lengths in English and Hindi", () => {
    expect(shapeOf(CAREERS_COPY.hi)).toEqual(shapeOf(CAREERS_COPY.en));
  });

  it("uses Hindi script for the Hindi version", () => {
    const hi = CAREERS_COPY.hi;
    for (const text of [hi.hero.title, hi.sales.disclosure, hi.dev.disclosure, hi.next.title, ...hi.sales.workflow, ...hi.dev.workflow]) {
      expect(text, text).toMatch(/[ऀ-ॿ]/);
    }
    expect(hi.next.title).toBe("आगे क्या होगा?");
    expect(CAREERS_COPY.en.next.title).toBe("What Happens Next?");
  });

  it("shows the required workflows in order", () => {
    expect(CAREERS_COPY.en.sales.workflow).toEqual([
      "Lead generation", "Cold calling", "Requirement collection", "Sample designs", "Quotation", "Client approval",
      "30% advance payment", "Payment verification", "Developer assignment", "Project follow-up", "Final payment", "Website handover",
    ]);
    expect(CAREERS_COPY.en.dev.workflow).toEqual([
      "Project assignment", "Requirement review", "Scope confirmation", "Payment and deadline agreement", "Development", "Progress updates",
      "Preview submission", "Client feedback", "Revisions", "Quality testing", "Final payment verification", "Website handover",
    ]);
    expect(CAREERS_COPY.en.process.steps).toHaveLength(10);
  });

  it("shows a clearly qualified sales commission example and keeps the two pay models apart", () => {
    const all = (c: CareersCopy) => JSON.stringify(c).toLowerCase();
    const en = all(CAREERS_COPY.en);
    expect(en).toContain("performance-based earning potential");
    expect(en).toContain("₹60,000 or more in a month");
    expect(en).toContain("two eligible ₹1,00,000 projects are fully paid in the same month");
    expect(en).toContain("₹30,000 per project—₹60,000 combined");
    expect(en).toContain("daily automatic payout is available only when the founder enables it");
    expect(en).toContain("this is an illustration, not a typical or promised result");
    // Developers are paid a fixed amount per website, not a revenue share.
    expect(JSON.stringify(CAREERS_COPY.en.dev)).not.toContain("25%");
    expect(JSON.stringify(CAREERS_COPY.hi.dev)).not.toContain("25%");
    expect(CAREERS_COPY.en.sales.pay[0]).toContain("30% commission on eligible client payments");
    expect(CAREERS_COPY.en.sales.pay.join(" ")).toContain("Never collect a client's money");
    expect(CAREERS_COPY.en.sales.pay.join(" ")).toContain("monthly");
    // Internal founder / manager allocations stay private.
    expect(en).not.toMatch(/manager share|15%|founder share|company share/);
  });
});

describe("sign-in help", () => {
  it("tells each person what to do next, in English and Hindi", async () => {
    const { SignInHint } = await import("@/app/(auth)/auth-forms");
    const active = renderToStaticMarkup(<SignInHint hint="active_account" />);
    expect(active).toContain('href="/forgot-password"');
    expect(active).toContain("पासवर्ड");
    const pending = renderToStaticMarkup(<SignInHint hint="pending_application" />);
    expect(pending).toContain("wait for approval");
    expect(pending).not.toContain('href="/careers#apply"');
    const none = renderToStaticMarkup(<SignInHint hint="none" />);
    expect(none).toContain('href="/careers#apply"');
    expect(renderToStaticMarkup(<SignInHint hint="inactive_account" />)).toContain("switched off");
    const unverified = renderToStaticMarkup(<SignInHint hint="unknown" />);
    expect(unverified).toContain('href="/account-status"');
    expect(unverified).not.toContain("pending_application");
  });
});
