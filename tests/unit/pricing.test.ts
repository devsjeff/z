import { describe, expect, it } from "vitest";
import { addonCode, calculatePrice, formatGstRate, PricingError, type PricedPackage } from "@/lib/domain/pricing";

const pkg: PricedPackage = {
  name: "Starter",
  base_price: 1_000_000,
  extra_page_price: 150_000,
  max_extra_pages: 5,
  addons: [
    { code: "seo", name: "SEO setup", price: 400_000 },
    { code: "logo", name: "Logo design", price: 250_000 },
  ],
  gst_mode: "exclusive",
  gst_rate_bp: 1800,
};

describe("calculatePrice", () => {
  it("adds 18% GST on top of the base price", () => {
    const p = calculatePrice(pkg);
    expect(p).toMatchObject({ subtotal: 1_000_000, taxable_amount: 1_000_000, tax_amount: 180_000, total: 1_180_000, gst_rate_bp: 1800 });
    expect(p.lines).toEqual([{ kind: "base", code: null, description: "Starter", quantity: 1, unit_price: 1_000_000, amount: 1_000_000 }]);
  });

  it("prices extra pages and add-ons in package order, ignoring duplicates", () => {
    const p = calculatePrice(pkg, { extraPages: 2, addons: ["logo", "seo", "logo", ""] });
    expect(p.lines.map((l) => [l.kind, l.code, l.amount])).toEqual([
      ["base", null, 1_000_000],
      ["extra_pages", null, 300_000],
      ["addon", "seo", 400_000],
      ["addon", "logo", 250_000],
    ]);
    expect(p.addon_codes).toEqual(["logo", "seo"]);
    expect(p.subtotal).toBe(1_950_000);
    expect(p.total).toBe(1_950_000 + 351_000);
  });

  it("rounds GST half up to the nearest paisa", () => {
    const tiny = (base: number) => calculatePrice({ ...pkg, base_price: base, addons: [] });
    expect(tiny(1).tax_amount).toBe(0); // 0.18 paise
    expect(tiny(3).tax_amount).toBe(1); // 0.54 paise
    expect(tiny(25).tax_amount).toBe(5); // exactly 4.5 paise → 5
    expect(tiny(24).tax_amount).toBe(4); // 4.32 paise
  });

  it("splits a GST-inclusive price into taxable value and tax", () => {
    const p = calculatePrice({ ...pkg, base_price: 1_180_000, gst_mode: "inclusive" });
    expect(p).toMatchObject({ total: 1_180_000, taxable_amount: 1_000_000, tax_amount: 180_000 });
    const odd = calculatePrice({ ...pkg, base_price: 999_999, gst_mode: "inclusive" });
    expect(odd.taxable_amount + odd.tax_amount).toBe(999_999);
    expect(odd.taxable_amount).toBe(847_457); // 999999 / 1.18 = 847456.78 → 847457
  });

  it("charges no tax when GST does not apply", () => {
    const p = calculatePrice({ ...pkg, gst_mode: "none" });
    expect(p).toMatchObject({ gst_rate_bp: 0, tax_amount: 0, total: 1_000_000 });
  });

  it("applies a staff discount before tax and never goes below zero", () => {
    const p = calculatePrice(pkg, { adjustment: -100_000 });
    expect(p.lines.at(-1)).toMatchObject({ kind: "adjustment", description: "Discount", amount: -100_000 });
    expect(p.total).toBe(900_000 + 162_000);
    expect(calculatePrice(pkg, { adjustment: 50_000 }).lines.at(-1)?.description).toBe("Additional charge");
    expect(() => calculatePrice(pkg, { adjustment: -1_000_001 })).toThrow(/larger than the price/);
  });

  it("refuses anything the package does not offer", () => {
    expect(() => calculatePrice(pkg, { extraPages: 6 })).toThrow(PricingError);
    expect(() => calculatePrice(pkg, { extraPages: -1 })).toThrow(/up to 5 extra pages/);
    expect(() => calculatePrice(pkg, { extraPages: 1.5 })).toThrow(PricingError);
    expect(() => calculatePrice({ ...pkg, max_extra_pages: 0 }, { extraPages: 1 })).toThrow(/does not offer extra pages/);
    expect(() => calculatePrice(pkg, { addons: ["hosting"] })).toThrow(/not available/);
  });

  it("refuses totals above the payment limit", () => {
    expect(() => calculatePrice({ ...pkg, base_price: 9_000_000_000, addons: [] })).toThrow(/too large/);
  });
});

describe("helpers", () => {
  it("formats GST rates", () => {
    expect(formatGstRate(1800)).toBe("18%");
    expect(formatGstRate(250)).toBe("2.5%");
  });

  it("derives unique add-on codes the database accepts", () => {
    expect(addonCode("SEO Setup!")).toBe("seo-setup");
    expect(addonCode("SEO Setup", ["seo-setup"])).toBe("seo-setup-2");
    expect(addonCode("✨")).toBe("addon");
    expect(addonCode("A")).toBe("a-x");
    for (const code of [addonCode("SEO Setup!"), addonCode("✨"), addonCode("A"), addonCode("x".repeat(80))]) {
      expect(code).toMatch(/^[a-z0-9][a-z0-9-]{1,39}$/);
    }
  });
});
