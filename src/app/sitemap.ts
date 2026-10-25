import type { MetadataRoute } from "next";
import { getAppOrigin } from "@/lib/app-url";
import { TEMPLATE_CATEGORIES } from "@/lib/site-templates/catalog";

const PAGES: { path: string; priority: number; changeFrequency: "weekly" | "monthly" | "yearly" }[] = [
  { path: "/", priority: 1, changeFrequency: "weekly" },
  { path: "/services", priority: 0.9, changeFrequency: "monthly" },
  { path: "/designs", priority: 0.9, changeFrequency: "weekly" },
  { path: "/pricing", priority: 0.9, changeFrequency: "weekly" },
  { path: "/work", priority: 0.8, changeFrequency: "monthly" },
  { path: "/about", priority: 0.7, changeFrequency: "monthly" },
  { path: "/contact", priority: 0.8, changeFrequency: "yearly" },
  { path: "/support-centre", priority: 0.5, changeFrequency: "monthly" },
  { path: "/how-we-work", priority: 0.5, changeFrequency: "monthly" },
  { path: "/how-we-work/hi", priority: 0.4, changeFrequency: "monthly" },
  { path: "/services-overview", priority: 0.4, changeFrequency: "monthly" },
  { path: "/privacy", priority: 0.2, changeFrequency: "yearly" },
  { path: "/terms", priority: 0.2, changeFrequency: "yearly" },
  { path: "/refund-policy", priority: 0.2, changeFrequency: "yearly" },
];

// Built per request so URLs use the real public host.
export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const origin = await getAppOrigin().catch(() => null);
  if (!origin) return [];
  return [
    ...PAGES.map((p) => ({ url: `${origin}${p.path}`, changeFrequency: p.changeFrequency, priority: p.priority })),
    ...TEMPLATE_CATEGORIES.map((c) => ({ url: `${origin}/designs?category=${c}`, changeFrequency: "monthly" as const, priority: 0.6 })),
  ];
}
