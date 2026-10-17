import "server-only";
import { getPublicPackages } from "@/lib/queries/public-packages";
import { WEBSITE_PACKAGES, type WebsitePackage } from "@/lib/domain/website-packages";

/**
 * The four standard packages as shown on the public website.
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
}

export async function getDisplayPackages(): Promise<DisplayPackage[]> {
  const live = await getPublicPackages();
  return WEBSITE_PACKAGES.map((p) => {
    const db = live?.find((x) => x.slug === p.slug);
    return {
      ...p,
      displayPrice: db?.starting_total ?? p.price,
      includedPages: db?.included_pages ?? p.includedPages,
      deliveryDays: db?.delivery_days ?? p.deliveryDays,
      orderable: Boolean(db && db.mode === "instant"),
    };
  });
}

/**
 * "Choose this package" always continues to the design step. If online
 * ordering is unavailable, the checkout step offers the enquiry form instead
 * and keeps the chosen package and design.
 */
export function packageStartHref(p: Pick<DisplayPackage, "slug">): string {
  return `/designs?package=${p.slug}`;
}
