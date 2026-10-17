import { describe, expect, it } from "vitest";
import { followUpState, salesNotebookCounts } from "@/lib/domain/leads";

describe("sales notebook", () => {
  const today = "2026-10-17";

  it("separates pending, future follow-ups and completed enquiries", () => {
    const counts = salesNotebookCounts(
      [
        { status: "new", follow_up_on: null },
        { status: "contacted", follow_up_on: today },
        { status: "qualified", follow_up_on: "2026-10-20" },
        { status: "won", follow_up_on: null },
        { status: "lost", follow_up_on: null },
      ],
      today,
    );

    expect(counts).toEqual({ pending: 2, contactLater: 1, completed: 1 });
  });

  it("only shows a future contact date for an open enquiry", () => {
    expect(followUpState("2026-10-20", "contacted", today)).toBe("upcoming");
    expect(followUpState("2026-10-20", "won", today)).toBeNull();
  });
});
