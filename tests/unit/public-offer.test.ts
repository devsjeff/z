import { describe, expect, it } from "vitest";
import { submitEnquiryAction } from "@/app/(site)/actions";
import { placeOrderAction, previewCheckoutAction } from "@/app/(site)/checkout/actions";
import { PUBLIC_ENQUIRY_SERVICES, PUBLIC_ONLINE_CHECKOUT_ENABLED } from "@/app/(site)/public-offer";

describe("public offer restrictions", () => {
  it("enables online checkout after the merchant approval was confirmed", () => {
    expect(PUBLIC_ONLINE_CHECKOUT_ENABLED).toBe(true);
  });

  it("rejects malformed inputs before a quote or order can be created", async () => {
    await expect(previewCheckoutAction({})).resolves.toEqual({
      ok: false,
      error: "Please check your choices.",
    });
    await expect(placeOrderAction({})).resolves.toMatchObject({
      ok: false,
      error: "Please check the highlighted fields.",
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

  it("requires a client email for public quote requests", async () => {
    const formData = new FormData();
    formData.set("startedAt", String(Date.now() - 3_000));
    formData.set("name", "Taylor Customer");
    formData.set("phone", "9876543210");
    formData.set("service", "website");
    formData.set("consent", "on");

    const result = await submitEnquiryAction({}, formData);
    expect(result.fieldErrors?.email).toBe("Client email is required for account setup and project updates.");
  });

  it("requires a client email before a public order can be placed", async () => {
    const result = await placeOrderAction({
      slug: "basic-html",
      extraPages: 0,
      addons: [],
      name: "Taylor Customer",
      phone: "9876543210",
      email: "",
      businessName: "",
      category: "",
      city: "",
      message: "",
      consent: "on",
      templateId: "cafe-casual",
      expectedTotal: 100_000,
      website: "",
      startedAt: Date.now() - 4_000,
    });

    expect(result).toMatchObject({
      ok: false,
      fieldErrors: { email: "Client email is required for account setup and project updates." },
    });
  });
});
