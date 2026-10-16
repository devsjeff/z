/** Amounts are always stored as integer currency subunits (e.g. paise for INR). */

export const MAX_AMOUNT_SUBUNITS = 10_000_000_000; // 10 crore rupees in paise

export function formatMoney(subunits: number | null | undefined, currency = "INR"): string {
  if (subunits === null || subunits === undefined) return "—";
  return new Intl.NumberFormat("en-IN", { style: "currency", currency, minimumFractionDigits: 2 }).format(
    subunits / 100,
  );
}

/**
 * Parse a user-entered major-unit amount ("12,500.50") into subunits without
 * floating point rounding. Returns null for anything that is not a positive
 * amount with at most two decimal places.
 */
export function parseMajorToSubunits(input: string): number | null {
  const cleaned = input.replace(/[,\s₹]/g, "");
  const match = /^(\d{1,9})(?:\.(\d{1,2}))?$/.exec(cleaned);
  if (!match) return null;
  const whole = Number(match[1]);
  const fraction = Number((match[2] ?? "").padEnd(2, "0"));
  const value = whole * 100 + fraction;
  if (value <= 0 || value > MAX_AMOUNT_SUBUNITS) return null;
  return value;
}

export function subunitsToMajorString(subunits: number): string {
  const whole = Math.floor(subunits / 100);
  const fraction = String(subunits % 100).padStart(2, "0");
  return `${whole}.${fraction}`;
}
