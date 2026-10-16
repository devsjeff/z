import { ImageResponse } from "next/og";
import { ZEP_MARK_SVG } from "@/components/brand/zep-logo";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

/** Home-screen icon for iPhone / iPad. */
export default function AppleIcon() {
  const src = `data:image/svg+xml;base64,${Buffer.from(ZEP_MARK_SVG).toString("base64")}`;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "#0a1033" }}>
        {/* eslint-disable-next-line @next/next/no-img-element -- ImageResponse renders plain img */}
        <img src={src} width={180} height={180} alt="" />
      </div>
    ),
    size,
  );
}
