import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { bookingShareMessage, clientLoginMessage } from "@/lib/domain/sales-kit";
import { TemplateGallery } from "@/components/site-templates/template-gallery";

const login = { email: "asha@example.com", password: "9876543210", loginUrl: "https://app.example.test/login?for=client" };

describe("client login on WhatsApp", () => {
  it("says this is your email, this is your password (phone number), and where to log in to track the project", () => {
    const text = clientLoginMessage(login, "Shree Salon");
    expect(text).toContain("Email: asha@example.com");
    expect(text).toContain("Password: 9876543210 (your phone number)");
    expect(text).toContain("Login: https://app.example.test/login?for=client");
    expect(text).toMatch(/track your website status/);
    expect(text).toContain("पासवर्ड: 9876543210 (आपका फ़ोन नंबर)");
  });

  it("adds the login to the booking message only when given", () => {
    const base = { businessName: "Shree Salon", amount: "₹5,000.00", url: "https://app.example.test/pay/link/x" };
    expect(bookingShareMessage(base)).not.toContain("Password:");
    const withLogin = bookingShareMessage({ ...base, login });
    expect(withLogin).toContain(base.url);
    expect(withLogin).toContain("Password: 9876543210 (your phone number)");
    expect(withLogin.indexOf(base.url)).toBeLessThan(withLogin.indexOf("Password:"));
  });
});

describe("choosing a design in the order form", () => {
  const props = {
    mode: "pick" as const,
    category: "gym_fitness" as const,
    designMode: "" as const,
    selectedId: null,
    onSelectTier: () => {},
    onSelectTemplate: () => {},
    onSelectCustom: () => {},
    packagePrices: { "basic-html": 400000, "website-hosting": 500000, "nextjs-seo": 900000, "premium-custom": 1600000 },
  };

  it("asks for a website plan first and hides designs until one is chosen", () => {
    const html = renderToStaticMarkup(<TemplateGallery {...props} packageTier="" />);
    expect(html).toContain("Choose the website plan");
    for (const plan of ["Basic", "Standard", "Premium", "Custom"]) expect(html).toContain(`>${plan}<`);
    expect(html).toContain("₹4,000");
    expect(html).toContain("Choose the website plan above first");
    expect(html).not.toContain("Choose custom design");
    expect(html).not.toMatch(/Preview|Select this design/);
  });

  it("shows matching designs once a plan is chosen", () => {
    const html = renderToStaticMarkup(<TemplateGallery {...props} packageTier="basic" />);
    expect(html).toContain('aria-checked="true"');
    expect(html).toContain("Now choose a Basic design");
    expect(html).not.toContain("Choose the website plan above first");
  });
});

describe("login text in the booking message", () => {
  it("says the client can see status and pay, and work starts after about 30%", () => {
    const text = clientLoginMessage(login);
    expect(text).toContain("see your project status and pay");
    expect(text).toContain("around 30%");
    expect(text).toContain("लगभग 30%");
  });
});
