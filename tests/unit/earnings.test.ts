import { describe, expect, it } from "vitest";
import {
  normalizeProviderPayoutStatus,
  parseDeveloperCompensation,
  payoutActions,
  payoutTone,
  PAYOUT_STATUSES,
  PAYOUT_STATUS_LABELS,
  toBalance,
} from "@/lib/domain/earnings";
import { isPayoutEvent, parsePayoutWebhook } from "@/lib/payouts/parse";
import { can } from "@/lib/domain/roles";

describe("payout vocabulary", () => {
  it("labels every status and gives founder actions that match the database rules", () => {
    for (const s of PAYOUT_STATUSES) expect(PAYOUT_STATUS_LABELS[s]).toBeTruthy();
    expect(payoutTone("paid")).toBe("success");
    expect(payoutActions("pending_review", "manual")).toMatchObject({ review: true, recordManual: false, cancel: true });
    expect(payoutActions("approved", "manual")).toMatchObject({ recordManual: true, sendProvider: true, cancel: true });
    expect(payoutActions("queued", "razorpayx")).toMatchObject({ recordManual: false, checkProvider: true, cancel: false });
    expect(payoutActions("paid", "razorpayx")).toMatchObject({ dispute: false, reverse: false });
    expect(payoutActions("paid", "manual")).toMatchObject({ dispute: true, reverse: true });
  });

  it("lets managers and the founder review payouts while founder-only controls stay restricted", () => {
    expect(can("founder", "payouts.approve")).toBe(true);
    expect(can("manager", "payouts.approve")).toBe(false);
    expect(can("founder", "payouts.review")).toBe(true);
    expect(can("manager", "payouts.review")).toBe(true);
    expect(can("manager", "payouts.manage")).toBe(true);
    expect(can("sales", "payouts.manage")).toBe(false);
    expect(can("sales", "earnings.view")).toBe(true);
    expect(can("founder", "earnings.view")).toBe(true);
    expect(can("client", "earnings.view")).toBe(false);
  });

  it("reads developer compensation settings defensively (off unless valid)", () => {
    expect(parseDeveloperCompensation(undefined)).toEqual({ mode: "off" });
    expect(parseDeveloperCompensation({ mode: "fixed", amount: 0 })).toEqual({ mode: "off" });
    expect(parseDeveloperCompensation({ mode: "fixed", amount: 50000 })).toEqual({ mode: "fixed", amount: 50000 });
    expect(parseDeveloperCompensation({ mode: "percent", percent: 10 })).toEqual({ mode: "percent", percent: 10 });
  });

  it("converts balance rows from the database", () => {
    expect(toBalance({ beneficiary_id: "a", full_name: "A", role: "sales", ready: "144000", on_hold: null, in_payout: 0, paid: "5" })).toEqual({
      beneficiary_id: "a",
      full_name: "A",
      role: "sales",
      ready: 144000,
      on_hold: 0,
      in_payout: 0,
      paid: 5,
      hold_reason: null,
    });
  });
});

describe("RazorpayX payout webhooks", () => {
  const body = (entity: Record<string, unknown>) => JSON.stringify({ event: "payout."+String(entity.status), payload: { payout: { entity } } });

  it("recognises payout events only", () => {
    expect(isPayoutEvent("payout.processed")).toBe(true);
    expect(isPayoutEvent("payment_link.paid")).toBe(false);
  });

  it("keeps only reconciliation details", () => {
    const parsed = parsePayoutWebhook(
      body({
        id: "pout_ABC123456",
        reference_id: "PO-1A2B3C4D",
        status: "reversed",
        status_details: { description: "Beneficiary bank rejected" },
        fund_account: { bank_account: { account_number: "1234567890" } },
      }),
    );
    expect(parsed).toEqual({ id: "pout_ABC123456", reference: "PO-1A2B3C4D", amount:null,currency:null,fundAccountId:null,utr:null,status: "reversed", failure: "Beneficiary bank rejected" });
    expect(JSON.stringify(parsed)).not.toContain("1234567890");
  });

  it("ignores payouts that are not ours or are malformed", () => {
    expect(parsePayoutWebhook("not json")).toBeNull();
    expect(parsePayoutWebhook(body({ id: "pout_ABC123456", reference_id: "salary-march", status: "processed" }))).toBeNull();
    expect(parsePayoutWebhook(body({ id: "x", reference_id: "PO-1A2B3C4D", status: "processed" }))).toBeNull();
  });

  it("never invents a status", () => {
    expect(normalizeProviderPayoutStatus("processed")).toBe("processed");
    expect(normalizeProviderPayoutStatus("paid")).toBeNull();
    expect(normalizeProviderPayoutStatus(undefined)).toBeNull();
  });
});
