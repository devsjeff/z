import { afterEach, describe, expect, it, vi } from "vitest";
import { readValidation, validateUpiDestination } from "@/lib/payouts/razorpayx";
import { parsePayoutWebhook } from "@/lib/payouts/parse";

const destination = { upi_id: "person@okbank", validation_id: null, razorpayx_fund_account_id: null };
const fund = { id: "fa_TEST001", account_type: "vpa", vpa: { address: destination.upi_id }, active: true };
const result = {
  id: "fav_TEST001",
  status: "completed",
  fund_account: fund,
  validation_results: { account_status: "active", registered_name: "Test Person" },
};

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("RazorpayX destination checks", () => {
  it("requests the exact version submitted for verification with a mocked VPA check", async () => {
    const fetch = vi.fn().mockResolvedValue(Response.json(result));
    vi.stubGlobal("fetch", fetch);
    vi.stubEnv("PAYOUTS_MODE", "razorpayx");
    vi.stubEnv("RAZORPAY_KEY_ID", "rzp_live_fixture");
    vi.stubEnv("RAZORPAY_KEY_SECRET", "fixture");
    vi.stubEnv("RAZORPAYX_ACCOUNT_NUMBER", "fixture");
    const response = await validateUpiDestination({
      version: "account-revision",
      profileId: "staff",
      name: "Test Person",
      upi: destination.upi_id,
    });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(JSON.parse(fetch.mock.calls[0][1].body)).toMatchObject({
      source_account_number: "fixture",
      validation_type: "pennydrop",
      reference_id: "account-revision",
      fund_account: { account_type: "vpa", vpa: { address: destination.upi_id }, contact: { reference_id: "staff" } },
    });
    expect(readValidation(response, destination)).toMatchObject({
      status: "active",
      name: "Test Person",
      fundAccountId: fund.id,
    });
  });
  it("refuses invalid, stale, incomplete and unrelated evidence", () => {
    expect(readValidation({ ...result, validation_results: { account_status: "invalid" } }, destination).status).toBe("invalid");
    expect(() => readValidation({ ...result, fund_account: { ...fund, vpa: { address: "other@okbank" } } }, destination)).toThrow(
      /match/,
    );
    expect(() => readValidation(result, { ...destination, validation_id: "fav_ANOTHER" })).toThrow(/match/);
    expect(() => readValidation({ ...result, validation_results: { account_status: "active" } }, destination)).toThrow(/holder/);
    expect(() => readValidation({ ...result, status: "failed", validation_results: null }, destination)).toThrow(/completed/);
    expect(readValidation({ ...result, status: "created", validation_results: null }, destination).status).toBeNull();
  });
  it("checks the event type and redacts account details from provider text", () => {
    const entity = {
      id: "pout_TEST123",
      reference_id: "PO-TEST123",
      status: "failed",
      amount: 45000,
      currency: "INR",
      fund_account_id: fund.id,
      status_details: { description: "Could not pay person@okbank" },
    };
    const raw = (event: string) => JSON.stringify({ event, payload: { payout: { entity } } });
    expect(parsePayoutWebhook(raw("payout.processed"))).toBeNull();
    expect(parsePayoutWebhook(raw("payout.failed"))).toMatchObject({
      failure: "Could not pay [redacted]",
      amount: 45000,
      fundAccountId: fund.id,
    });
  });
});
