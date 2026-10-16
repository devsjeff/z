import { ImageResponse } from "next/og";
import { ZEP_MARK_SVG } from "@/components/brand/zep-logo";

export const alt = "ZEP Tech Solution — Websites, apps & software for growing businesses";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** Share image used when a ZEP link is posted on WhatsApp, LinkedIn, X, etc. */
export default function OpenGraphImage() {
  const mark = `data:image/svg+xml;base64,${Buffer.from(ZEP_MARK_SVG).toString("base64")}`;
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: 72,
          color: "white",
          background: "radial-gradient(circle at 20% 0%, #5b21b6 0%, #2a1650 35%, #120a22 75%)",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 24 }}>
          {/* eslint-disable-next-line @next/next/no-img-element -- ImageResponse renders plain img */}
          <img src={mark} width={96} height={96} alt="" />
          <div style={{ display: "flex", flexDirection: "column" }}>
            <span style={{ fontSize: 56, fontWeight: 900, letterSpacing: -1 }}>ZEP</span>
            <span style={{ fontSize: 22, letterSpacing: 6, color: "#c6f432" }}>TECH SOLUTION</span>
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <span style={{ fontSize: 72, fontWeight: 800, lineHeight: 1.05, maxWidth: 950 }}>Websites that bring you more customers.</span>
          <span style={{ fontSize: 30, color: "#d4cce6" }}>Websites · Online stores · Apps · SEO · Support — built for Indian businesses</span>
        </div>
        <div style={{ display: "flex", gap: 16 }}>
          {["42+ ready designs", "Free quote", "Live progress portal"].map((t) => (
            <span key={t} style={{ fontSize: 24, padding: "10px 22px", borderRadius: 999, background: "rgba(198,244,50,0.15)", color: "#c6f432" }}>
              {t}
            </span>
          ))}
        </div>
      </div>
    ),
    size,
  );
}
