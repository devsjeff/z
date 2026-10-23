import { describe, expect, it } from "vitest";
import { PROJECT_STATUSES } from "@/lib/domain/project-status";
import {
  CLIENT_STEPS,
  clientStepIndex,
  isMyTurn,
  JOURNEY_STAGES,
  journeyStageOf,
  journeyStatuses,
  nextStep,
  PAYMENT_STAGE_LABELS,
  PAYMENT_STAGES,
} from "@/lib/domain/project-flow";
import { countJourney } from "@/lib/queries/dashboard";

describe("journey stages", () => {
  it("place every working status in exactly one step (hold and cancel stay outside)", () => {
    for (const status of PROJECT_STATUSES) {
      const matches = JOURNEY_STAGES.filter((s) => (s.statuses as readonly string[]).includes(status));
      expect(matches.length, status).toBe(status === "on_hold" || status === "cancelled" ? 0 : 1);
      const client = CLIENT_STEPS.filter((s) => (s.statuses as readonly string[]).includes(status));
      expect(client.length, `client ${status}`).toBe(status === "on_hold" || status === "cancelled" ? 0 : 1);
    }
    expect(journeyStageOf("revision_requested")).toBe("building");
    expect(journeyStatuses("preview")).toEqual(["internal_review", "ready_for_delivery"]);
    expect(journeyStatuses("nope")).toBeNull();
    expect(clientStepIndex("ready_for_delivery")).toBe(3);
    expect(clientStepIndex("cancelled")).toBeNull();
  });

  it("counts projects per step, keeping only recent completed work", () => {
    const now = Date.parse("2026-11-05T00:00:00Z");
    const counts = countJourney(
      [
        { status: "draft" },
        { status: "submitted" },
        { status: "in_progress" },
        { status: "on_hold" },
        { status: "completed", completed_at: "2026-11-01T00:00:00Z" },
        { status: "completed", completed_at: "2026-08-01T00:00:00Z" },
      ],
      now,
    );
    expect(counts).toMatchObject({ request: 2, setup: 0, building: 1, done: 1, on_hold: 1 });
  });

  it("has a label for every payment stage", () => {
    for (const s of PAYMENT_STAGES) expect(PAYMENT_STAGE_LABELS[s]).toBeTruthy();
  });
});

describe("next step", () => {
  it("waits for the booking payment before a developer is assigned or starts", () => {
    expect(nextStep("awaiting_assignment", "not_requested")).toMatchObject({ key: "request_booking", owner: "manager" });
    expect(nextStep("awaiting_assignment", "awaiting_approval")).toMatchObject({ key: "approve_booking", owner: "founder" });
    expect(nextStep("awaiting_assignment", "link_sent")).toMatchObject({ key: "pay_booking", owner: "customer" });
    expect(nextStep("awaiting_assignment", "no_total")).toMatchObject({ key: "confirm_price", owner: "manager" });
    expect(nextStep("awaiting_assignment", "booking_paid")).toMatchObject({ key: "assign_developer", owner: "manager" });
    expect(nextStep("assigned", "link_sent")).toMatchObject({ owner: "customer" });
    expect(nextStep("assigned", "booking_paid")).toMatchObject({ key: "start_building", owner: "developer" });
    // Payment unknown (older database): fall back to the work step.
    expect(nextStep("assigned", null)).toMatchObject({ key: "start_building" });
  });

  it("asks for the final payment before handover", () => {
    expect(nextStep("ready_for_delivery", "booking_paid")).toMatchObject({ key: "request_final", owner: "manager" });
    expect(nextStep("ready_for_delivery", "link_sent")).toMatchObject({ key: "pay_final", owner: "customer" });
    expect(nextStep("ready_for_delivery", "fully_paid")).toMatchObject({ key: "hand_over", owner: "manager" });
    expect(nextStep("ready_for_delivery", "under_review")).toMatchObject({ key: "resolve_dispute", owner: "founder" });
  });

  it("names an owner for every open status", () => {
    for (const status of PROJECT_STATUSES) {
      const step = nextStep(status, "booking_paid");
      expect(step.text.length, status).toBeGreaterThan(5);
      expect(step.owner === null, status).toBe(status === "completed" || status === "cancelled");
    }
  });

  it("marks the viewer's turn; the founder covers manager steps", () => {
    const review = nextStep("internal_review", "booking_paid");
    expect(isMyTurn(review, "manager")).toBe(true);
    expect(isMyTurn(review, "founder")).toBe(true);
    expect(isMyTurn(review, "developer")).toBe(false);
    expect(isMyTurn(nextStep("draft", null), "sales")).toBe(true);
    expect(isMyTurn(nextStep("completed", "fully_paid"), "manager")).toBe(false);
  });
});
