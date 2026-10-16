import type { MetadataRoute } from "next";
import { getAppOrigin } from "@/lib/app-url";

/** Public website pages are indexable; the portal, portal APIs and payment pages are not. */
export default async function robots(): Promise<MetadataRoute.Robots> {
  const origin = await getAppOrigin();
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/about", "/services", "/work", "/designs", "/contact", "/support-centre", "/privacy", "/terms", "/refund-policy"],
        disallow: ["/dashboard", "/projects", "/payments", "/portal", "/api/", "/pay/", "/auth/", "/login", "/demo/"],
      },
    ],
    sitemap: `${origin}/sitemap.xml`,
  };
}
