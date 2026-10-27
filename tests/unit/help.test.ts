import { describe, expect, it } from "vitest";
import { HELP_ENTRIES, DEFAULT_SUGGESTIONS } from "@/lib/help/knowledge-base";
import { entriesForRole, findAnswers, getEntry, relatedFor, suggestionsFor, tokenize } from "@/lib/help/match";
import { ROLES } from "@/lib/domain/roles";

describe("help assistant knowledge base", () => {
  it("has unique ids and valid cross references", () => {
    const ids = HELP_ENTRIES.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const entry of HELP_ENTRIES) {
      for (const rel of entry.related ?? []) expect(ids, `${entry.id} -> ${rel}`).toContain(rel);
      if (entry.link) expect(entry.link.href.startsWith("/")).toBe(true);
    }
  });

  it("offers role-appropriate default suggestions", () => {
    for (const role of ROLES) {
      const suggestions = suggestionsFor(role);
      expect(suggestions).toHaveLength(DEFAULT_SUGGESTIONS[role].length);
    }
  });

  it("never shows founder-only answers to other roles", () => {
    expect(getEntry("founder-invite", "sales")).toBeUndefined();
    expect(getEntry("founder-invite", "founder")).toBeDefined();
    expect(entriesForRole("developer").some((e) => e.id === "refund-how")).toBe(false);
  });

  it("filters related questions by role", () => {
    const entry = getEntry("mgr-payment-request", "manager")!;
    expect(relatedFor(entry, "manager").map((e) => e.id)).toContain("refund-how");
  });
});

describe("question matching", () => {
  it("tokenizes and stems", () => {
    expect(tokenize("How do I upload photos?")).toEqual(["upload", "photo"]);
  });

  it.each([
    ["sales", "how do I upload the client's logo", "upload-logo"],
    ["sales", "I forgot my password", "forgot-password"],
    ["sales", "where is the live link for my client", "live-link"],
    ["sales", "client changed requirements", "change-requirements"],
    ["developer", "how do I share the preview url", "dev-share-link"],
    ["manager", "How is a demo shown to the client?", "dev-demo"],
    ["developer", "Can I ask the client for their Vercel or email password?", "never-share-password"],
    ["developer", "I'm blocked and stuck", "dev-progress"],
    ["manager", "assign a developer", "mgr-assign"],
    ["founder", "how to give a refund", "refund-how"],
    ["founder", "invite a new employee", "founder-invite"],
    ["founder", "deactivate someone who left", "founder-deactivate"],
    ["sales", "how do follow up reminders work", "lead-follow-up"],
    ["sales", "which enquiries are overdue", "lead-follow-up"],
    ["manager", "what does quote sent mean", "lead-pipeline"],
    ["manager", "if I reassign an enquiry who gets the commission", "lead-owner"],
    ["sales", "record a call with the customer", "lead-activity"],
    ["sales", "customer walked in, add enquiry", "lead-add"],
    ["manager", "same phone duplicate enquiry", "lead-duplicates"],
    ["sales", "when do I earn commission", "earnings-how"],
    ["founder", "how do I approve a payout for an agent", "payouts-how"],
    ["developer", "how do I change my upi id", "upi-add"],
    ["sales", "what do I tap after a call, interested or call back", "sales-calls"],
    ["developer", "where can I write a private note or checklist", "my-todo"],
    ["manager", "how to give a task to all sales", "tasks-how"],
    ["founder", "send an announcement to everyone", "announcements-how"],
    ["manager", "who is not working since 3 days", "team-active"],
    ["sales", "where do I find new numbers on google maps", "find-clients"],
    ["developer", "what should I do every day", "daily-routine"],
    ["sales", "how many calls a day is a good target", "sales-training"],
    ["sales", "how do I send the booking payment link on WhatsApp", "sales-booking-link"],
  ] as const)("%s: %s → %s", (role, question, expected) => {
    const [best] = findAnswers(question, role);
    expect(best?.entry.id).toBe(expected);
  });

  it("returns nothing for unrelated questions", () => {
    expect(findAnswers("what is the weather in paris", "sales")).toEqual([]);
    expect(findAnswers("   ", "sales")).toEqual([]);
  });

  it("does not answer a sales agent with founder-only content", () => {
    const ids = findAnswers("invite staff deactivate audit", "sales").map((m) => m.entry.id);
    expect(ids).not.toContain("founder-invite");
    expect(ids).not.toContain("founder-audit");
  });
});
