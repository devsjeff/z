import { describe, expect, it } from "vitest";
import { availableTransitions, isTransitionAllowed, projectNextStep, statusProgressIndex } from "@/lib/domain/project-status";
import { can, canRevokeAccess, CAPABILITIES, ROLES } from "@/lib/domain/roles";
import { formatMoney, parseMajorToSubunits, subunitsToMajorString } from "@/lib/domain/money";
import { isSafeGithubRepoUrl, isSafeHttpsUrl, safeRedirectPath } from "@/lib/domain/urls";
import { navFor } from "@/components/app-shell/nav-items";

describe("project transitions", () => {
  it("explains the current project stage and next action for each role", () => {
    expect(projectNextStep("awaiting_assignment", "manager").title).toBe("Assign a developer");
    expect(projectNextStep("awaiting_assignment", "client").title).toBe("Waiting for a developer");
    expect(projectNextStep("in_progress", "developer").body).toMatch(/preview link/);
    expect(projectNextStep("ready_for_delivery", "manager").body).toMatch(/live URL/);
  });

  it("lets only the right people move work forward", () => {
    expect(isTransitionAllowed("assigned", "in_progress", "developer_assignee")).toBe(true);
    expect(isTransitionAllowed("internal_review", "ready_for_delivery", "developer_assignee")).toBe(false);
    expect(isTransitionAllowed("internal_review", "ready_for_delivery", "manager")).toBe(true);
    expect(isTransitionAllowed("submitted", "awaiting_assignment", "sales_owner")).toBe(false);
    expect(isTransitionAllowed("draft", "submitted", "sales_owner")).toBe(true);
    expect(isTransitionAllowed("completed", "in_progress", "founder")).toBe(false);
    expect(isTransitionAllowed("cancelled", "submitted", "founder")).toBe(false);
  });

  it("blocks review without a link and delivery without a live URL", () => {
    const review = availableTransitions({ status: "in_progress", statusBeforeHold: null, previewUrl: null, liveUrl: null }, "developer_assignee");
    expect(review.find((t) => t.to === "internal_review")?.blockedReason).toMatch(/preview or live/);
    const stagedReview = availableTransitions(
      { status: "in_progress", statusBeforeHold: null, previewUrl: "https://preview.example.com", liveUrl: null, paymentPlanVersion: 1 },
      "developer_assignee",
    );
    expect(stagedReview.find((t) => t.to === "internal_review")?.blockedReason).toMatch(/GitHub repo/);
    const stagedReady = availableTransitions(
      { status: "in_progress", statusBeforeHold: null, previewUrl: null, liveUrl: null, repoUrl: "https://github.com/zep/site", paymentPlanVersion: 1 },
      "developer_assignee",
    );
    expect(stagedReady.find((t) => t.to === "internal_review")?.blockedReason).toMatch(/preview link/);
    const deliver = availableTransitions({ status: "ready_for_delivery", statusBeforeHold: null, previewUrl: "https://a.example.com", liveUrl: null }, "manager");
    expect(deliver.find((t) => t.to === "delivered")?.blockedReason).toMatch(/live URL/);
  });

  it("blocks delivery and completion until paid, except a founder override with a note", () => {
    const ctx = { status: "ready_for_delivery" as const, statusBeforeHold: null, previewUrl: null, liveUrl: "https://a.example.com", paymentBlock: "No payment has been received" };
    expect(availableTransitions(ctx, "manager").find((t) => t.to === "delivered")?.blockedReason).toMatch(/Only the founder/);
    const founder = availableTransitions(ctx, "founder").find((t) => t.to === "delivered");
    expect(founder).toMatchObject({ blockedReason: null, requiresNote: true });
    expect(availableTransitions({ ...ctx, paymentBlock: null }, "manager").find((t) => t.to === "delivered")?.blockedReason).toBeNull();
  });

  it("only offers resume to the stage before the hold", () => {
    const t = availableTransitions({ status: "on_hold", statusBeforeHold: "in_progress", previewUrl: null, liveUrl: null }, "manager");
    expect(t.filter((x) => x.label === "Resume").map((x) => x.to)).toEqual(["in_progress"]);
  });

  it("offers nothing to people without a relationship to the project", () => {
    expect(availableTransitions({ status: "submitted", statusBeforeHold: null, previewUrl: null, liveUrl: null }, null)).toEqual([]);
  });

  it("requires notes for revisions, holds and cancellations", () => {
    const t = availableTransitions({ status: "internal_review", statusBeforeHold: null, previewUrl: "https://a.example.com", liveUrl: null }, "manager");
    expect(t.find((x) => x.to === "revision_requested")?.requiresNote).toBe(true);
    expect(t.find((x) => x.to === "on_hold")?.requiresNote).toBe(true);
    expect(t.find((x) => x.to === "cancelled")?.requiresNote).toBe(true);
    expect(t.find((x) => x.to === "ready_for_delivery")?.requiresNote).toBe(false);
  });

  it("maps revisions onto the in-progress step of the progress bar", () => {
    expect(statusProgressIndex("revision_requested")).toBe(statusProgressIndex("in_progress"));
  });
});

describe("role capabilities", () => {
  it("lets managers revoke sales access only; founders can revoke other staff access", () => {
    expect(canRevokeAccess("manager", "sales")).toBe(true);
    for (const role of ["manager", "developer", "client"] as const) {
      expect(canRevokeAccess("manager", role)).toBe(false);
      expect(canRevokeAccess("founder", role)).toBe(true);
    }
  });

  it("reserves financial approvals and staff management for the founder", () => {
    for (const cap of ["payment.approve", "refund.approve", "staff.manage", "audit.view"] as const) {
      expect(ROLES.filter((r) => can(r, cap))).toEqual(["founder"]);
    }
  });

  it("never lets developers or sales request payments or refunds", () => {
    for (const role of ["developer", "sales"] as const) {
      expect(can(role, "payment.request")).toBe(false);
      expect(can(role, "refund.request")).toBe(false);
      expect(can(role, "ledger.view")).toBe(false);
    }
  });

  it("treats missing roles as no access", () => {
    expect(can(null, "project.create")).toBe(false);
    expect(Object.keys(CAPABILITIES).length).toBeGreaterThan(10);
  });

  it("shows navigation that matches capabilities", () => {
    expect(navFor("sales").map((n) => n.href)).not.toContain("/payments");
    expect(navFor("developer").map((n) => n.href)).not.toContain("/projects/new");
    // Managers manage developer, sales and client accounts; sales and developers do not.
    expect(navFor("manager").map((n) => n.href)).toEqual(expect.arrayContaining(["/team", "/leads", "/support"]));
    expect(navFor("sales").map((n) => n.href)).not.toContain("/team");
    expect(navFor("developer").map((n) => n.href)).not.toContain("/leads");
    expect(navFor("founder").map((n) => n.href)).toEqual(expect.arrayContaining(["/team", "/audit", "/refunds"]));
    expect(navFor("founder").map((n) => n.href)).toContain("/control");
    expect(navFor("manager").map((n) => n.href)).not.toContain("/control");
  });
});

describe("money", () => {
  it("parses rupees to paise without floating point errors", () => {
    expect(parseMajorToSubunits("12,500.50")).toBe(1250050);
    expect(parseMajorToSubunits("0.1")).toBe(10);
    expect(parseMajorToSubunits("19.99")).toBe(1999);
    expect(parseMajorToSubunits("₹ 1000")).toBe(100000);
  });

  it("rejects zero, negatives, too many decimals and nonsense", () => {
    for (const bad of ["0", "-5", "1.234", "abc", "", "1e5", "99999999999"]) expect(parseMajorToSubunits(bad)).toBeNull();
  });

  it("formats subunits", () => {
    expect(subunitsToMajorString(1250050)).toBe("12500.50");
    expect(formatMoney(1250050)).toContain("12,500.50");
    expect(formatMoney(null)).toBe("—");
  });
});

describe("URL safety", () => {
  it("accepts only https links to real hostnames", () => {
    expect(isSafeHttpsUrl("https://client-site.com/page?a=1")).toBe(true);
    for (const bad of ["http://site.com", "javascript:alert(1)", "https://localhost", "https://user:pass@site.com", "data:text/html,x", "https://10.0.0.1", "ftp://x.com"]) {
      expect(isSafeHttpsUrl(bad), bad).toBe(false);
    }
  });

  it("accepts only plain GitHub repository URLs", () => {
    expect(isSafeGithubRepoUrl("https://github.com/zep/company-site")).toBe(true);
    expect(isSafeGithubRepoUrl("https://github.com/zep/company.site.git")).toBe(true);
    for (const bad of [
      "http://github.com/zep/site",
      "https://github.com.evil.example/zep/site",
      "https://user:token@github.com/zep/site",
      "https://github.com/zep/site?token=secret",
      "https://github.com/zep",
      "https://gitlab.com/zep/site",
      "https://github.com/zep/site/tree/main",
      "https://github.com/zep/site#readme",
      "https://github.com/zep/site?tab=readme",
      "https://github.com:444/zep/site",
    ]) {
      expect(isSafeGithubRepoUrl(bad), bad).toBe(false);
    }
  });

  it("prevents open redirects", () => {
    expect(safeRedirectPath("/projects/1")).toBe("/projects/1");
    expect(safeRedirectPath("//evil.com")).toBe("/dashboard");
    expect(safeRedirectPath("https://evil.com")).toBe("/dashboard");
    expect(safeRedirectPath("/\\evil.com")).toBe("/dashboard");
    expect(safeRedirectPath(null)).toBe("/dashboard");
  });
});
