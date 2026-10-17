import { describe, expect, it } from "vitest";
import { composeEnquiryMessage } from "@/lib/validation/enquiry";

describe("custom project enquiry message", () => {
  it("adds reference sites, budget and deadline for the team", () => {
    const m = composeEnquiryMessage({ message: "Need booking", referenceSites: "https://a.example", budget: "₹25,000 – ₹50,000", deadline: "by March" });
    expect(m).toBe("Need booking\n\nReference websites: https://a.example\nBudget range: ₹25,000 – ₹50,000\nWanted by: by March");
  });

  it("stays empty when nothing was given and never exceeds 2000 characters", () => {
    expect(composeEnquiryMessage({ message: "", referenceSites: "", budget: "", deadline: "" })).toBe("");
    expect(composeEnquiryMessage({ message: "x".repeat(2000), referenceSites: "y", budget: "", deadline: "" }).length).toBe(2000);
  });
});
