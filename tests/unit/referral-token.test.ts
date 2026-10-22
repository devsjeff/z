import { describe, expect, it } from "vitest";
import { referralDecision, REFERRAL_MAX_AGE_SECONDS, signReferral, verifyReferral } from "@/lib/referral-token";

const KEY = "test-secret-test-secret-test-secret-123";
const NOW = 1_800_000_000;

describe("signed referral cookie", () => {
  it("round-trips a valid code", async () => {
    const token = await signReferral("ABCD2345", NOW, KEY);
    expect(token).toMatch(/^ABCD2345\.1800000000\.[A-Za-z0-9_-]{43}$/);
    expect(await verifyReferral(token, NOW + 10, KEY)).toBe("ABCD2345");
  });

  it("rejects edited, forged, malformed and expired cookies", async () => {
    const token = (await signReferral("ABCD2345", NOW, KEY))!;
    const [, issued, sig] = token.split(".");
    expect(await verifyReferral(`WXYZ6789.${issued}.${sig}`, NOW, KEY)).toBeNull(); // swapped agent code
    expect(await verifyReferral(`ABCD2345.${NOW + 5}.${sig}`, NOW, KEY)).toBeNull(); // edited timestamp
    expect(await verifyReferral("ABCD2345", NOW, KEY)).toBeNull(); // old unsigned cookie
    expect(await verifyReferral(token, NOW, "another-secret-another-secret-12345")).toBeNull();
    expect(await verifyReferral(token, NOW + REFERRAL_MAX_AGE_SECONDS + 1, KEY)).toBeNull(); // > 30 days
    expect(await verifyReferral(await signReferral("ABCD2345", NOW + 3600, KEY), NOW, KEY)).toBeNull(); // future-dated
    expect(await signReferral("abc", NOW, KEY)).toBeNull();
  });

  it("does nothing without a signing secret (secure default)", async () => {
    expect(await signReferral("ABCD2345", NOW, null)).toBeNull();
    expect(await verifyReferral("ABCD2345.1.x", NOW, null)).toBeNull();
  });

  it("keeps the first valid referral and reports a different later link as a conflict", () => {
    expect(referralDecision(null, "ABCD2345")).toBe("set");
    expect(referralDecision("ABCD2345", "ABCD2345")).toBe("keep");
    expect(referralDecision("ABCD2345", "WXYZ6789")).toBe("conflict");
  });
});
