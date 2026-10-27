import { describe, expect, it } from "vitest";
import {
  clientSchema,
  detailsSchema,
  fieldErrors,
  intakeDraftSchema,
  intakeSubmitSchema,
  pagesSchema,
  projectClientSchema,
  toRpcPayload,
} from "@/lib/validation/intake";
import { defaultPagesFor, slugify, withUniqueSlugs, DEFAULT_PAGES, BUSINESS_CATEGORIES } from "@/lib/domain/page-templates";

const futureDate = new Date(Date.now() + 10 * 86400_000).toISOString().slice(0, 10);

const validSubmission = {
  contactName: "Asha Rao",
  phone: "+91 98765 43210",
  email: "asha@example.com",
  businessName: "Iron Temple Gym",
  category: "gym_fitness",
  city: "",
  referenceUrl: "",
  pageMode: "default",
  pages: defaultPagesFor("gym_fitness"),
  deadline: futureDate,
  priority: "normal",
  packageName: "Premium",
  budgetEstimate: null,
  quoteAmount: null,
  referenceUrls: [],
  requirements: "",
  confirmed: true,
  designMode: "template",
  templateId: "gym-dark-studio",
  keepTemplateSnapshot: false,
};

describe("client details validation", () => {
  it("requires name, phone, business name and category with readable messages", () => {
    const result = clientSchema.safeParse({ contactName: "", phone: "", businessName: "", category: "" });
    expect(result.success).toBe(false);
    const errors = fieldErrors(result.error!);
    expect(errors.contactName).toMatch(/required/);
    expect(errors.phone).toMatch(/required/);
    expect(errors.businessName).toMatch(/required/);
    expect(errors.category).toMatch(/category/);
  });

  it("rejects invalid phone, email and non-https reference links", () => {
    const result = clientSchema.safeParse({
      ...validSubmission,
      phone: "call me",
      email: "not-an-email",
      referenceUrl: "http://insecure.example.com",
    });
    const errors = fieldErrors(result.error!);
    expect(errors.phone).toBeDefined();
    expect(errors.email).toBeDefined();
    expect(errors.referenceUrl).toMatch(/https/);
  });

  it("accepts optional fields when empty", () => {
    expect(clientSchema.safeParse(validSubmission).success).toBe(true);
  });

  it("requires a valid email before creating or submitting a project", () => {
    expect(projectClientSchema.safeParse({ ...validSubmission, email: "" }).success).toBe(false);
    expect(projectClientSchema.safeParse({ ...validSubmission, email: "not-an-email" }).success).toBe(false);
    expect(projectClientSchema.safeParse(validSubmission).success).toBe(true);
  });
});

describe("pages validation", () => {
  it("requires at least one page and caps the count", () => {
    expect(pagesSchema.safeParse({ pageMode: "custom", pages: [] }).success).toBe(false);
    const many = Array.from({ length: 41 }, (_, i) => ({ name: `Page ${i}`, isDefault: false }));
    expect(pagesSchema.safeParse({ pageMode: "custom", pages: many }).success).toBe(false);
  });

  it("rejects blank page names", () => {
    const r = pagesSchema.safeParse({ pageMode: "custom", pages: [{ name: "  ", isDefault: false }] });
    expect(r.success).toBe(false);
  });

  it("provides editable defaults for every category", () => {
    for (const c of BUSINESS_CATEGORIES) {
      const pages = defaultPagesFor(c);
      expect(pages.length).toBe(DEFAULT_PAGES[c].length);
      expect(pages.every((p) => p.isDefault)).toBe(true);
      expect(pages[0].name).toBe("Home");
    }
    // Defaults are copies, not shared references.
    const a = defaultPagesFor("restaurant");
    a[0].name = "Changed";
    expect(defaultPagesFor("restaurant")[0].name).toBe("Home");
  });

  it("creates stable unique slugs", () => {
    expect(slugify("Membership / Pricing")).toBe("membership-pricing");
    expect(slugify("  !!! ")).toBe("page");
    expect(withUniqueSlugs([{ name: "Gallery" }, { name: "gallery" }, { name: "Gallery!" }]).map((p) => p.slug)).toEqual([
      "gallery",
      "gallery-2",
      "gallery-3",
    ]);
  });
});

describe("project details validation", () => {
  it("rejects past deadlines and unsafe reference links", () => {
    const r = detailsSchema.safeParse({
      ...validSubmission,
      deadline: "2000-01-01",
      referenceUrls: ["javascript:alert(1)"],
    });
    const errors = fieldErrors(r.error!);
    expect(errors.deadline).toMatch(/past/);
    expect(errors["referenceUrls.0"]).toMatch(/https/);
  });
});

describe("full submission", () => {
  it("accepts a complete request", () => {
    expect(intakeSubmitSchema.safeParse(validSubmission).success).toBe(true);
  });

  it("requires the confirmation checkbox", () => {
    const r = intakeSubmitSchema.safeParse({ ...validSubmission, confirmed: false });
    expect(fieldErrors(r.error!).confirmed).toMatch(/confirm/);
  });

  it("lets drafts be incomplete but still requires a business name", () => {
    expect(intakeDraftSchema.safeParse({ businessName: "Spice Route", category: "restaurant" }).success).toBe(true);
    expect(intakeDraftSchema.safeParse({ businessName: "", category: "restaurant" }).success).toBe(false);
  });

  it("maps to the database payload without trusting a sales-agent field", () => {
    const payload = toRpcPayload(intakeDraftSchema.parse({ ...validSubmission, salesAgentId: "attacker" }));
    expect(payload.client.business_name).toBe("Iron Temple Gym");
    expect(JSON.stringify(payload)).not.toContain("attacker");
    expect(payload.pages[0]).toEqual({ name: "Home", is_default: true });
  });
});
