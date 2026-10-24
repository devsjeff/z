import "server-only";
import type { PackageMode } from "@/lib/domain/pricing";
import { getPublicPackages } from "@/lib/queries/public-packages";
import { WEBSITE_PACKAGES, type WebsitePackage } from "@/lib/domain/website-packages";

/**
 * Configured packages as shown on the public website.
 *
 * Wording comes from src/lib/domain/website-packages.ts. The PRICE and whether
 * the package can be ordered online come from the database when it is
 * reachable, so the card always shows what checkout will actually charge
 * (the database re-prices every order). Without the database the cards still
 * show the standard prices, and ordering falls back to the enquiry form.
 */
export interface DisplayPackage extends WebsitePackage {
  /** Price shown (paise) — database value when available. */
  displayPrice: number;
  /** True when the package is active for online ordering in the database. */
  orderable: boolean;
  mode: PackageMode;
}

const PUBLIC_PACKAGE_COPY: Record<string, Partial<WebsitePackage>> = {
  "basic-html": {
    notIncluded: ["Third-party account or provider fees", "Customer accounts or online order collection"],
  },
  "website-hosting": {
    positioning: "A mobile-friendly business website with a practical handover checklist for publication arranged by you.",
    idealFor: "Business owners who want a clear website handover checklist.",
    build: "Static business website with a handover checklist. Any third-party account or provider fees are arranged and paid for by the client.",
    features: [
      "Everything in Basic HTML Website",
      "Website handover checklist",
      "Guidance for preparing your content and files",
    ],
    notIncluded: ["Third-party account or provider fees", "Customer accounts or online order collection"],
    publicationGuidance: true,
  },
  "nextjs-seo": {
    notIncluded: ["Guaranteed search placement", "Paid advertising or external provider fees"],
  },
  "premium-custom": {
    build: "Bespoke informational website design and implementation, up to 10 pages. Work beyond the written scope is not included.",
    notIncluded: ["Third-party software subscriptions", "Features outside the written scope"],
  },
};

export async function getDisplayPackages(): Promise<DisplayPackage[]> {
  const live = await getPublicPackages();
  return WEBSITE_PACKAGES.map((p) => {
    const db = live?.find((x) => x.slug === p.slug);
    return {
      ...p,
      ...PUBLIC_PACKAGE_COPY[p.slug],
      mode: db?.mode ?? p.mode ?? "instant",
      displayPrice: db?.starting_total ?? p.price,
      includedPages: db?.included_pages ?? p.includedPages,
      deliveryDays: db?.delivery_days ?? p.deliveryDays,
      orderable: Boolean(db && db.mode === "instant"),
    };
  });
}

/**
 * The public site uses an enquiry flow while online ordering is paused.
 */
export function packageStartHref(p: Pick<DisplayPackage, "slug">): string {
  return `/contact?service=website&package=${p.slug}#form`;
}
