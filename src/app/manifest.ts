import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "ZEP Tech Solution",
    short_name: "ZEP",
    description: "Websites, online stores, apps and business software for growing businesses across India.",
    start_url: "/",
    display: "standalone",
    background_color: "#120a22",
    theme_color: "#120a22",
    icons: [
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml" },
      { src: "/apple-icon", sizes: "180x180", type: "image/png" },
    ],
  };
}
