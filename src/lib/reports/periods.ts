/**
 * Reporting periods in the agency's time zone (India Standard Time, UTC+05:30,
 * no daylight saving). Every period is a half-open range [start, end) in UTC,
 * so an event exactly at midnight IST belongs to the new day.
 *
 * "Last 7 days" = today plus the 6 previous calendar days (7 full IST days).
 */
export const REPORT_TIMEZONE = "Asia/Kolkata";
const IST_OFFSET_MS = 330 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export const PERIODS = ["today", "yesterday", "7d", "30d", "month", "lifetime"] as const;
export type Period = (typeof PERIODS)[number];

export const PERIOD_LABELS: Record<Period, string> = {
  today: "Today",
  yesterday: "Yesterday",
  "7d": "Last 7 days",
  "30d": "Last 30 days",
  month: "This month",
  lifetime: "Lifetime",
};

export function isPeriod(value: unknown): value is Period {
  return typeof value === "string" && (PERIODS as readonly string[]).includes(value);
}

/** Midnight IST of the calendar day containing `at`, as a UTC Date. */
export function istDayStart(at: Date): Date {
  const shifted = at.getTime() + IST_OFFSET_MS;
  return new Date(shifted - (((shifted % DAY_MS) + DAY_MS) % DAY_MS) - IST_OFFSET_MS);
}

/** YYYY-MM-DD of `at` in IST. */
export function istDateKey(at: Date | string): string {
  const d = typeof at === "string" ? new Date(at) : at;
  return new Date(d.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
}

export interface PeriodRange {
  period: Period;
  /** Inclusive UTC start; null for lifetime. */
  start: Date | null;
  /** Exclusive UTC end. */
  end: Date;
  /** IST calendar days in the range (empty for lifetime). */
  days: string[];
  label: string;
}

export function periodRange(period: Period, now: Date = new Date()): PeriodRange {
  const today = istDayStart(now);
  const tomorrow = new Date(today.getTime() + DAY_MS);
  let start: Date | null;
  let end = tomorrow;
  switch (period) {
    case "today":
      start = today;
      break;
    case "yesterday":
      start = new Date(today.getTime() - DAY_MS);
      end = today;
      break;
    case "7d":
      start = new Date(today.getTime() - 6 * DAY_MS);
      break;
    case "30d":
      start = new Date(today.getTime() - 29 * DAY_MS);
      break;
    case "month": {
      const key = istDateKey(now); // YYYY-MM-DD
      start = new Date(Date.parse(`${key.slice(0, 8)}01T00:00:00Z`) - IST_OFFSET_MS);
      break;
    }
    default:
      start = null;
  }
  const days: string[] = [];
  if (start) for (let t = start.getTime(); t < end.getTime(); t += DAY_MS) days.push(istDateKey(new Date(t)));
  return { period, start, end, days, label: PERIOD_LABELS[period] };
}

export function inRange(value: string | null | undefined, range: PeriodRange): boolean {
  if (!value) return false;
  const t = new Date(value).getTime();
  return (range.start === null || t >= range.start.getTime()) && t < range.end.getTime();
}

/** Count events per IST day for a chart; days without events are 0. */
export function perDay(values: (string | null | undefined)[], range: PeriodRange): { day: string; n: number }[] {
  const counts = new Map(range.days.map((d) => [d, 0]));
  for (const v of values) {
    if (!v || !inRange(v, range)) continue;
    const key = istDateKey(v);
    if (counts.has(key)) counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return [...counts].map(([day, n]) => ({ day, n }));
}

/** Percentage with a safe zero denominator (null = not enough data). */
export function rate(part: number, whole: number): number | null {
  return whole > 0 ? Math.round((part / whole) * 100) : null;
}
