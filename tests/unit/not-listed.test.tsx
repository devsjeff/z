import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => undefined, push: () => undefined }), usePathname: () => "/register" }));
vi.mock("@/app/(app)/find-clients/actions", () => ({
  quickSaveNumberAction: async () => ({ ok: true }),
  bulkSaveNumbersAction: async () => ({ ok: true }),
}));

import { MapsLauncher, NotListedHint } from "@/components/workspace/sales-kit";

describe("when the business type is not listed", () => {
  it("tells sales what to do on each screen, in English and Hindi", () => {
    expect(renderToStaticMarkup(<NotListedHint where="find" />)).toMatch(/Type any business below/);
    expect(renderToStaticMarkup(<NotListedHint where="register" />)).toMatch(/Choose “Other”/);
    const design = renderToStaticMarkup(<NotListedHint where="design" />);
    expect(design).toMatch(/Custom design/);
    expect(design).toMatch(/कोई डिज़ाइन मेल नहीं खाता/);
  });

  it("lets Find customer search any business on Google Maps", () => {
    const html = renderToStaticMarkup(<MapsLauncher defaultCity="Rewa" />);
    expect(html).toContain("Search on Maps");
    expect(html).toMatch(/Any other business/);
    expect(html).toMatch(/Your customer(&#x27;|')s business is not in the list/);
    expect(html).toContain("https://www.google.com/maps/search/gym%20in%20Rewa");
  });
});
