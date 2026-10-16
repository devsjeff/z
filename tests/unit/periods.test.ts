import { describe, expect, it } from "vitest";
import { inRange, istDateKey, istDayStart, perDay, periodRange, rate } from "@/lib/reports/periods";

// 16 Oct 2026, 02:00 IST (= 15 Oct 20:30 UTC): the UTC date is still the 15th.
const NOW = new Date("2026-10-15T20:30:00Z");

describe("reporting periods (India Standard Time)", () => {
  it("starts days at midnight IST, not UTC", () => {
    expect(istDateKey(NOW)).toBe("2026-10-16");
    expect(istDayStart(NOW).toISOString()).toBe("2026-10-15T18:30:00.000Z");
  });

  it("builds half-open ranges for today, yesterday, 7 and 30 days, month and lifetime", () => {
    const today = periodRange("today", NOW);
    expect([today.start?.toISOString(), today.end.toISOString()]).toEqual(["2026-10-15T18:30:00.000Z", "2026-10-16T18:30:00.000Z"]);
    const yesterday = periodRange("yesterday", NOW);
    expect(yesterday.days).toEqual(["2026-10-15"]);
    const week = periodRange("7d", NOW);
    expect(week.days).toEqual(["2026-10-10", "2026-10-11", "2026-10-12", "2026-10-13", "2026-10-14", "2026-10-15", "2026-10-16"]);
    expect(periodRange("30d", NOW).days).toHaveLength(30);
    expect(periodRange("month", NOW).days[0]).toBe("2026-10-01");
    expect(periodRange("month", NOW).start?.toISOString()).toBe("2026-09-30T18:30:00.000Z");
    expect(periodRange("lifetime", NOW)).toMatchObject({ start: null, days: [] });
  });

  it("puts events on the right side of the boundaries", () => {
    const today = periodRange("today", NOW);
    expect(inRange("2026-10-15T18:30:00Z", today)).toBe(true); // 00:00 IST today
    expect(inRange("2026-10-15T18:29:59Z", today)).toBe(false); // 23:59:59 IST yesterday
    expect(inRange("2026-10-16T18:30:00Z", today)).toBe(false); // tomorrow
    expect(inRange(null, today)).toBe(false);
    expect(inRange("2001-01-01T00:00:00Z", periodRange("lifetime", NOW))).toBe(true);
  });

  it("counts per day including empty days", () => {
    const week = periodRange("7d", NOW);
    const chart = perDay(["2026-10-15T19:00:00Z", "2026-10-16T01:00:00Z", "2026-10-09T10:00:00Z", null], week);
    expect(chart).toHaveLength(7);
    expect(chart.find((d) => d.day === "2026-10-16")?.n).toBe(2);
    expect(chart.reduce((s, d) => s + d.n, 0)).toBe(2); // the 9th is outside the range
  });

  it("returns no percentage for empty periods", () => {
    expect(rate(0, 0)).toBeNull();
    expect(rate(1, 3)).toBe(33);
  });
});
