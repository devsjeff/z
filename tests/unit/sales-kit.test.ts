import { describe, expect, it } from "vitest";
import { BUSINESS_CATEGORIES } from "@/lib/domain/page-templates";
import { CALL_SCRIPT, FIND_STEPS, mapsSearchUrl, parseNumberList, PROSPECT_TYPES, suggestedMessage, whatsappMessage, whatsappUrl } from "@/lib/domain/sales-kit";
import { dailyCheckSteps, salesWithoutCalls, type DailyNumbers } from "@/lib/domain/daily-check";

describe("sales kit", () => {
  it("opens Google Maps for a business type in a city", () => {
    expect(mapsSearchUrl("gym", "Indore")).toBe("https://www.google.com/maps/search/gym%20in%20Indore");
    expect(mapsSearchUrl("salon", "  ")).toBe("https://www.google.com/maps/search/salon%20near%20me");
    for (const p of PROSPECT_TYPES) expect(BUSINESS_CATEGORIES).toContain(p.category);
  });

  it("has the same steps in English and Hindi", () => {
    expect(FIND_STEPS.hi).toHaveLength(FIND_STEPS.en.length);
    expect(CALL_SCRIPT.hi).toHaveLength(CALL_SCRIPT.en.length);
    expect(CALL_SCRIPT.en.map((s) => s.say).join(" ")).toContain("{from}");
  });

  it("reads pasted numbers in common shapes and skips junk and repeats", () => {
    const rows = parseNumberList(
      ["Power Gym - 98765 43210", "+91 91234-56789 Shree Salon", "Cafe Mocha, 080 2345 6789", "", "Again Gym 9876543210", "Ok Dhaba\t7000012345"].join("\n"),
    );
    expect(rows).toEqual([
      { name: "Power Gym", phone: "9876543210" },
      { name: "Shree Salon", phone: "9123456789" },
      { name: "Ok Dhaba", phone: "7000012345" },
    ]);
    expect(parseNumberList("9876500001\n9876500002\n9876500003", 2)).toHaveLength(2);
    expect(parseNumberList("Gym 9876500001")[0].name).toBe("Gym");
    expect(parseNumberList("9876500001")[0].name).toBe("Business owner");
  });

  it("writes WhatsApp messages that send payments only to the ZEP link", () => {
    const pay = whatsappMessage("payment", { name: "Ravi" });
    expect(pay).toContain("Namaste Ravi ji");
    expect(pay).toMatch(/secure payment page/);
    expect(pay).toMatch(/Never pay a person or a personal account/);
    const designs = whatsappMessage("designs", { link: "https://example.test/designs?ref=ABCD1234" });
    expect(designs).toContain("https://example.test/designs?ref=ABCD1234");
    // No commission or discount wording ever goes to a customer.
    for (const kind of ["intro", "designs", "followup", "payment"] as const) {
      expect(whatsappMessage(kind, { name: "A", me: "B", link: "x" })).not.toMatch(/commission|discount/i);
    }
  });

  it("suggests the right message for the client's stage", () => {
    expect(suggestedMessage("new", null)).toBe("intro");
    expect(suggestedMessage("qualified")).toBe("designs");
    expect(suggestedMessage("quote_sent")).toBe("payment");
    expect(suggestedMessage("contacted", "no_answer")).toBe("followup");
  });

  it("adds India's code to 10-digit WhatsApp numbers", () => {
    expect(whatsappUrl("+91 98765 43210", "Hi there")).toBe("https://wa.me/919876543210?text=Hi%20there");
    expect(whatsappUrl("98765 43210", "Hi")).toBe("https://wa.me/919876543210?text=Hi");
  });

  it("writes a booking share message with rounded amount and exact remaining balance", async () => {
    const { bookingShareMessage, bookingWhatsAppUrl } = await import("@/lib/domain/sales-kit");
    const url = "https://app.example.test/pay/link/pay-1";
    const text = bookingShareMessage({
      businessName: "Shree Salon",
      amount: "₹5,000.00",
      total: "₹16,000.00",
      remaining: "₹11,000.00",
      url,
      bookingRule: 3,
    });
    expect(text).toContain("Shree Salon");
    expect(text).toContain("₹5,000.00");
    expect(text).toContain("about 30%, rounded to the nearest ₹500");
    expect(text).toContain("₹16,000.00");
    expect(text).toContain("exact remaining balance: ₹11,000.00 (not rounded)");
    expect(text).toContain(url);
    expect(text).toMatch(/नमस्ते/);
    expect(text).not.toMatch(/commission|discount/i);
    expect(bookingShareMessage({ businessName: "Salon", amount: "₹11,000.00", url, kind: "final" })).toContain("Final balance (exact remaining amount)");
    expect(bookingWhatsAppUrl("98765 43210", text)).toMatch(/^https:\/\/wa\.me\/919876543210\?text=/);
    expect(bookingWhatsAppUrl(null, "Hi")).toBe("https://wa.me/?text=Hi");
  });
});

const numbers = (over: Partial<DailyNumbers> = {}): DailyNumbers => ({
  day: "2026-10-26",
  calls: 0,
  interested: 0,
  new_leads: 0,
  money_in: 0,
  payments_paid: 0,
  payments_to_approve: 0,
  payouts_to_review: 0,
  refunds_to_decide: 0,
  payment_problems: 0,
  to_assign: 0,
  to_check: 0,
  late_projects: 0,
  unowned_leads: 0,
  quiet_staff: 0,
  sales: [],
  ...over,
});

describe("founder daily check", () => {
  it("is all clear when nothing waits", () => {
    const steps = dailyCheckSteps(numbers(), true);
    expect(steps.map((s) => s.key)).toEqual(["money", "projects", "problems", "team"]);
    expect(steps.every((s) => s.count === 0)).toBe(true);
  });

  it("links each row to what is waiting, most urgent first", () => {
    const steps = dailyCheckSteps(numbers({ payments_to_approve: 0, payouts_to_review: 2, to_check: 1, payment_problems: 3, unowned_leads: 4 }), true);
    const by = Object.fromEntries(steps.map((s) => [s.key, s]));
    expect(by.money).toMatchObject({ count: 2, href: "/payouts?status=pending_review", detail: "2 staff payouts to review" });
    expect(by.projects).toMatchObject({ count: 1, href: "/projects?stage=request" });
    expect(by.problems).toMatchObject({ count: 3, href: "/issues" });
    expect(by.team).toMatchObject({ count: 4, href: "/leads?status=new" });
  });

  it("has no money row for managers", () => {
    expect(dailyCheckSteps(numbers(), false).map((s) => s.key)).not.toContain("money");
  });

  it("finds sales people with no calls today", () => {
    const n = numbers({
      sales: [
        { id: "a", name: "A", calls: 3, interested: 1, new_leads: 2, active_at: null },
        { id: "b", name: "B", calls: 0, interested: 0, new_leads: 0, active_at: null },
      ],
    });
    expect(salesWithoutCalls(n).map((s) => s.id)).toEqual(["b"]);
  });
});

describe("role guides", () => {
  it("cover every role and link only inside the app", async () => {
    const { ROLE_GUIDES, guideFor } = await import("@/lib/domain/role-guides");
    for (const role of ["sales", "manager", "developer", "founder", "client"] as const) expect(guideFor(role)).toBeDefined();
    for (const g of ROLE_GUIDES) for (const p of g.places) expect(p.href.startsWith("/")).toBe(true);
  });

  it("never mention commission or discounts (they are shown on the public website)", async () => {
    const guides = await import("@/lib/domain/role-guides");
    const text = JSON.stringify([guides.WORK_FLOW, guides.PAYMENT_PROMISES, guides.ROLE_GUIDES, guides.CALL_TIPS, FIND_STEPS, CALL_SCRIPT]);
    expect(text).not.toMatch(/commission|discount|कमीशन|डिस्काउंट|छूट(?!े)/i);
  });
});

describe("sales next step", () => {
  it("walks a client from first call to payment", async () => {
    const { salesNextStep } = await import("@/lib/domain/sales-kit");
    expect(salesNextStep({ leadStatus: "new" })).toMatchObject({ key: "call", message: "intro" });
    expect(salesNextStep({ leadStatus: "contacted" })).toMatchObject({ key: "send_designs", message: "designs" });
    expect(salesNextStep({ leadStatus: "qualified" })).toMatchObject({ key: "fill_request", message: "designs" });
    expect(salesNextStep({ leadStatus: "won", projectStatus: "draft" }).key).toBe("finish_brief");
    expect(salesNextStep({ leadStatus: "won", projectStatus: "manager_review", paymentStage: "no_total" }).key).toBe("wait_price");
    expect(salesNextStep({ leadStatus: "won", projectStatus: "awaiting_assignment", hasPayLink: true })).toMatchObject({ key: "send_payment", message: "payment" });
    expect(salesNextStep({ leadStatus: "won", projectStatus: "assigned", paymentStage: "booking_paid" }).key).toBe("paid");
    expect(salesNextStep({ leadStatus: "lost" }).key).toBe("closed");
  });

  it("puts the secure link into the payment message", () => {
    expect(whatsappMessage("payment", { name: "Ravi", link: "https://rzp.io/i/abc" })).toContain("Secure ZEP link: https://rzp.io/i/abc");
  });

  it("explains the Google Maps routine word by word in both languages", async () => {
    const { MAPS_PLAYBOOK, DAILY_PLAN } = await import("@/lib/domain/sales-kit");
    expect(MAPS_PLAYBOOK.hi).toHaveLength(MAPS_PLAYBOOK.en.length);
    expect(DAILY_PLAN.hi).toHaveLength(DAILY_PLAN.en.length);
    expect(MAPS_PLAYBOOK.en.map((s) => s.text).join(" ")).toMatch(/Website/);
    expect(MAPS_PLAYBOOK.en.some((s) => s.say?.includes(" in "))).toBe(true);
  });
});

describe("tier-2/3 business categories", () => {
  it("each have a simple, a standard and a premium design and a Maps search", async () => {
    const { templatesForCategory } = await import("@/lib/site-templates/catalog");
    for (const c of ["jewellery_shop", "sweets_bakery", "boutique_tailor", "agri_store", "banquet_hall"] as const) {
      expect(BUSINESS_CATEGORIES).toContain(c);
      const designs = templatesForCategory(c);
      expect(designs.map((t) => t.tier).sort(), c).toEqual(["basic", "premium", "standard"]);
      expect(PROSPECT_TYPES.some((p) => p.category === c), c).toBe(true);
    }
  });
});

describe("sales training and tracking", () => {
  it("rates a day of calls", async () => {
    const { callLevel } = await import("@/lib/domain/sales-training");
    expect([0, 29, 30, 59, 60, 79, 80, 120].map(callLevel)).toEqual(["low", "low", "average", "average", "good", "good", "best", "best"]);
  });

  it("places each client on the six-step track", async () => {
    const { clientTrackStep } = await import("@/lib/domain/sales-kit");
    expect(clientTrackStep("submitted", "no_total")).toBe(0);
    expect(clientTrackStep("manager_review", "link_sent")).toBe(1);
    expect(clientTrackStep("awaiting_assignment", "booking_paid")).toBe(2);
    expect(clientTrackStep("in_progress", "booking_paid")).toBe(3);
    expect(clientTrackStep("ready_for_delivery", "booking_paid")).toBe(4);
    expect(clientTrackStep("completed", "fully_paid")).toBe(5);
  });

  it("shows where the money is and never marks payouts done by itself", async () => {
    const { moneyJourney } = await import("@/lib/domain/payments");
    const steps = moneyJourney({ agreed: true, payments: [{ kind: "advance", status: "paid" }], projectStatus: "ready_for_delivery", viewer: "staff" });
    const done = Object.fromEntries(steps.map((s) => [s.key, s.done]));
    expect(done).toEqual({ price: true, link: true, booking_paid: true, sales_share: true, team_share: true, final_paid: false, payout: false });
    const sales = moneyJourney({ agreed: true, payments: [], projectStatus: "submitted", viewer: "sales" });
    expect(sales.map((s) => s.title).join(" ")).not.toMatch(/founder|developer 25|manager 15/i);
  });

  it("keeps the training honest about payments", async () => {
    const { PAYMENT_TALK, MORE_OBJECTIONS } = await import("@/lib/domain/sales-training");
    expect(PAYMENT_TALK.map((p) => p.en).join(" ")).toMatch(/never ask you to pay me, my UPI ID or any QR code/);
    expect(MORE_OBJECTIONS.some((o) => /Nobody can promise the top spot/.test(o.you.en))).toBe(true);
  });
});
