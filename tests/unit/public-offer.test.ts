import { describe, expect, it } from "vitest";
import { submitEnquiryAction } from "@/app/(site)/actions";
import { placeOrderAction, previewCheckoutAction } from "@/app/(site)/checkout/actions";
import { PUBLIC_ENQUIRY_SERVICES, PUBLIC_ONLINE_CHECKOUT_ENABLED } from "@/app/(site)/public-offer";

describe("public offer restrictions", () => {
  it("keeps online checkout disabled while payment review is pending", () => {
    expect(PUBLIC_ONLINE_CHECKOUT_ENABLED).toBe(false);
  });

  it("rejects attempts to price or place an order while checkout is paused", async () => {
    await expect(previewCheckoutAction({})).resolves.toEqual({
      ok: false,
      error: "Online checkout is temporarily unavailable. Please request a written quote instead.",
    });
    await expect(placeOrderAction({})).resolves.toEqual({
      ok: false,
      error: "Online ordering is temporarily unavailable. Please request a written quote instead.",
    });
  });

  it("only accepts informational website and redesign enquiries on the server", async () => {
    expect(PUBLIC_ENQUIRY_SERVICES).toEqual(["website", "redesign"]);

    const formData = new FormData();
    formData.set("startedAt", String(Date.now() - 3_000));
    formData.set("service", "ecommerce");

    const result = await submitEnquiryAction({}, formData);
    expect(result.fieldErrors?.service).toBe("Choose an available website service.");
  });
});
