import { describe, expect, it } from "vitest";
import { signVerifiedAccountStatus, verifyAccountStatusReceipt } from "@/lib/auth/verified-account-status";

describe("verified account status receipt", () => {
  const key = "a-test-signing-key-with-enough-entropy-1234567890";

  it("signs a whitelisted status and accepts it only before expiry", () => {
    const receipt = signVerifiedAccountStatus("pending_application", 1_000, key);
    expect(receipt).not.toBeNull();
    expect(verifyAccountStatusReceipt(receipt ?? undefined, 1_001, key)).toBe("pending_application");
    expect(verifyAccountStatusReceipt(receipt ?? undefined, 1_300, key)).toBeNull();
  });

  it("rejects tampered receipts and receipts signed with another key", () => {
    const receipt = signVerifiedAccountStatus("active_account", 1_000, key);
    expect(verifyAccountStatusReceipt(receipt?.replace("active_account", "none"), 1_001, key)).toBeNull();
    expect(verifyAccountStatusReceipt(receipt ?? undefined, 1_001, `${key}-other`)).toBeNull();
  });

  it("rejects malformed or unsupported status data", () => {
    expect(verifyAccountStatusReceipt(undefined, 1_000, key)).toBeNull();
    expect(verifyAccountStatusReceipt("founder.2000.not-a-signature", 1_000, key)).toBeNull();
  });
});
