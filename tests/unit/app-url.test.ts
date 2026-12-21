import { describe, expect, it } from "vitest";
import { resolveAppOrigin } from "@/lib/app-url";

const PROD = "https://z-sigma-three.vercel.app";

describe("public app origin for email and payment links", () => {
  it("uses the configured NEXT_PUBLIC_APP_URL (path and trailing slash removed)", () => {
    expect(resolveAppOrigin({ appUrl: `${PROD}/`, vercelEnv: "production" })).toBe(PROD);
    expect(resolveAppOrigin({ appUrl: `${PROD}/some/path` })).toBe(PROD);
  });

  it("never produces a localhost or http link on a Vercel deployment", () => {
    // Misconfigured env var copied from .env.local: ignored, Vercel's own URL wins.
    expect(resolveAppOrigin({ appUrl: "http://localhost:3000", vercelEnv: "production", vercelProductionUrl: "z-sigma-three.vercel.app" })).toBe(PROD);
    expect(resolveAppOrigin({ appUrl: "http://example.com", vercelEnv: "production", vercelProductionUrl: "z-sigma-three.vercel.app" })).toBe(PROD);
    expect(resolveAppOrigin({ vercelEnv: "production", requestOrigin: "http://127.0.0.1:3000", vercelProductionUrl: "z-sigma-three.vercel.app" })).toBe(PROD);
    expect(() => resolveAppOrigin({ vercelEnv: "production", appUrl: "http://localhost:3000" })).toThrow(/NEXT_PUBLIC_APP_URL/);
  });

  it("uses the deployment URL for previews and ignores untrusted request hosts in production", () => {
    expect(resolveAppOrigin({ vercelEnv: "preview", vercelProductionUrl: "z-sigma-three.vercel.app", vercelUrl: "z-abc123.vercel.app" })).toBe("https://z-abc123.vercel.app");
    expect(() => resolveAppOrigin({ vercelEnv: "production", requestOrigin: "https://www.zep.example" })).toThrow(/NEXT_PUBLIC_APP_URL/);
  });

  it("keeps local development on its own origin", () => {
    expect(resolveAppOrigin({ appUrl: "http://localhost:3000" })).toBe("http://localhost:3000");
    expect(resolveAppOrigin({ requestOrigin: "http://localhost:3005" })).toBe("http://localhost:3005");
    expect(resolveAppOrigin({})).toBe("http://localhost:3000");
  });

  it("rejects malformed values and credentials in URLs", () => {
    expect(resolveAppOrigin({ appUrl: "javascript:alert(1)", requestOrigin: "http://localhost:3000" })).toBe("http://localhost:3000");
    expect(resolveAppOrigin({ appUrl: "https://user:pass@evil.example", vercelEnv: "production", vercelProductionUrl: "z-sigma-three.vercel.app" })).toBe(PROD);
  });
});
