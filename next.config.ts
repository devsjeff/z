import type { NextConfig } from "next";

// Security headers applied to every response. A strict script CSP is not set
// because Next.js inline bootstrap scripts would need per-request nonces; the
// headers below still block framing, MIME sniffing and referrer leakage.
const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
  ...(process.env.NODE_ENV === "production"
    ? [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" }]
    : []),
];

const nextConfig: NextConfig = {
  // Every page in this app is per-user and session dependent, so Cache
  // Components (static shell + streaming) is intentionally left disabled.
  poweredByHeader: false,
  experimental: {
    agentUpgrade: "security",
    // Client router cache: a page you visited in the last 30 s opens instantly
    // (back/forward, sidebar hops) instead of waiting for the server again.
    // Saving anything calls router.refresh(), which clears this cache.
    staleTimes: { dynamic: 30, static: 300 },
  },
  turbopack: {
    root: process.cwd(),
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
