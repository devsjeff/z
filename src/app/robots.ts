import type { MetadataRoute } from "next";
import { getAppOrigin } from "@/lib/app-url";

// Built per request so the sitemap address uses the real public host.
export const dynamic = "force-dynamic";

/** Public website pages are indexable; the portal, portal APIs and payment pages are not. */
export default async function robots(): Promise<MetadataRoute.Robots> {
  // No public https address known (e.g. a local production build): leave the sitemap line out.
  const origin = await getAppOrigin().catch(() => null);
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/about", "/services", "/work", "/designs", "/contact", "/support-centre", "/privacy", "/terms", "/refund-policy"],
        disallow: ["/dashboard", "/projects", "/payments", "/portal", "/api/", "/pay/", "/auth/", "/login", "/demo/"],
      },
    ],
    ...(origin ? { sitemap: `${origin}/sitemap.xml` } : {}),
  };
}
