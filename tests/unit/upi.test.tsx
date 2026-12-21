import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { COMMISSION_SPLIT, isValidUpiFormat, maskUpi, normalizeUpi, splitPayment, WRONG_UPI_WARNING } from "@/lib/domain/upi";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => undefined }) }));
vi.mock("@/app/(app)/settings/actions", () => ({ setMyUpiAction: async () => ({ ok: true }) }));

describe("commission split", () => {
  it("is exactly 30 / 30 / 15 / 25", () => {
    expect(COMMISSION_SPLIT).toEqual({ sales: 30, developer: 25, manager: 15, founder: 30, company: 0 });
    expect(Object.values(COMMISSION_SPLIT).reduce<number>((a, b) => a + b, 0)).toBe(100);
  });

  it.each([
    [400000, { sales: 120000, developer: 100000, manager: 60000, founder: 120000, company: 0 }],
    [500000, { sales: 150000, developer: 125000, manager: 75000, founder: 150000, company: 0 }],
    [900000, { sales: 270000, developer: 225000, manager: 135000, founder: 270000, company: 0 }],
    [1600000, { sales: 480000, developer: 400000, manager: 240000, founder: 480000, company: 0 }],
  ])("splits %i paise like the examples", (amount, expected) => {
    expect(splitPayment(amount)).toEqual(expected);
  });

  it("keeps a direct client's unassigned sales share with the company", () => {
    expect(splitPayment(400000, COMMISSION_SPLIT, false)).toEqual({ sales: 0, developer: 100000, manager: 60000, founder: 120000, company: 120000 });
  });

  it("always adds up exactly; the company keeps the rounding remainder", () => {
    for (const amount of [1, 3, 99, 12345, 480001, 999999]) {
      const s = splitPayment(amount);
      expect(s.sales + s.developer + s.manager + s.founder + s.company).toBe(amount);
    }
    // Booking + final never double counts: shares of the parts equal shares of the whole (up to 1 paisa rounding each).
    const whole = splitPayment(1600000);
    const booking = splitPayment(480000);
    const final = splitPayment(1120000);
    expect(booking.sales + final.sales).toBe(whole.sales);
    expect(booking.developer + final.developer).toBe(whole.developer);
    expect(booking.founder + final.founder).toBe(whole.founder);
  });
});

describe("UPI IDs", () => {
  it("validates the format only (and says so)", () => {
    expect(isValidUpiFormat("asha.rao@okhdfc")).toBe(true);
    expect(isValidUpiFormat(" Asha.Rao@OKHDFC ")).toBe(true);
    expect(normalizeUpi(" Asha.Rao@OKHDFC ")).toBe("asha.rao@okhdfc");
    for (const bad of ["asha", "@okhdfc", "asha@", "as ha@okhdfc", "asha@1bank", "a@okhdfc", "asha@@okhdfc","..@okbank","asha@bank."]) {
      expect(isValidUpiFormat(bad), bad).toBe(false);
    }
  });

  it("masks UPI IDs like the database does", () => {
    expect(maskUpi("new.handle@okaxis")).toBe("ne********@okaxis");
    expect(maskUpi(null)).toBeNull();
  });

  it("shows the full wrong-UPI warning and the entered UPI ID before saving, with confirmation unchecked", async () => {
    const { UpiConfirmBody } = await import("@/components/earnings/upi-form");
    const html = renderToStaticMarkup(<UpiConfirmBody upi="asha.rao@okhdfc" name="Asha Rao" confirmed={false} onConfirmedChange={() => undefined} />);
    expect(WRONG_UPI_WARNING).toContain("An incorrect UPI ID may send money to the wrong recipient");
    expect(WRONG_UPI_WARNING).toContain("We cannot promise to recover a mistaken payment");
    expect(html).toContain(WRONG_UPI_WARNING);
    expect(html).toContain("asha.rao@okhdfc");
    expect(html).toContain('aria-checked="false"');
    expect(html).not.toMatch(/verified/i);
  });
});
