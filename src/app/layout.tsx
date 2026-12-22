import type { Metadata } from "next";
import {
  Barlow_Condensed, Bodoni_Moda, Bricolage_Grotesque, Cormorant_Garamond, DM_Mono, DM_Sans, DM_Serif_Display, Fraunces, Geist,
  Instrument_Serif, Manrope, Noto_Sans_Devanagari, Nunito, Space_Grotesk,
} from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import "./globals.css";

// Self-hosted at build time: no layout shift, no request to Google from visitors.
// Devanagari only loads when a page actually contains Hindi text.
const geist = Geist({ subsets: ["latin"], variable: "--font-geist", display: "swap" });
const devanagari = Noto_Sans_Devanagari({ subsets: ["devanagari"], variable: "--font-deva", display: "swap" });

// Website-design sample typefaces (open licences). They are declared here so the public
// /demo pages and every preview share them, but nothing downloads until a design uses one.
const fraunces = Fraunces({ subsets: ["latin"], display: "swap", preload: false, variable: "--tf-fraunces", style: ["normal", "italic"] });
const instrument = Instrument_Serif({ subsets: ["latin"], display: "swap", preload: false, variable: "--tf-instrument", weight: "400", style: ["normal", "italic"] });
const bodoni = Bodoni_Moda({ subsets: ["latin"], display: "swap", preload: false, variable: "--tf-bodoni" });
const cormorant = Cormorant_Garamond({ subsets: ["latin"], display: "swap", preload: false, variable: "--tf-cormorant", weight: ["400", "500", "600", "700"], style: ["normal", "italic"] });
const dmserif = DM_Serif_Display({ subsets: ["latin"], display: "swap", preload: false, variable: "--tf-dmserif", weight: "400" });
const bricolage = Bricolage_Grotesque({ subsets: ["latin"], display: "swap", preload: false, variable: "--tf-bricolage" });
const manrope = Manrope({ subsets: ["latin"], display: "swap", preload: false, variable: "--tf-manrope" });
const dmsans = DM_Sans({ subsets: ["latin"], display: "swap", preload: false, variable: "--tf-dmsans" });
const space = Space_Grotesk({ subsets: ["latin"], display: "swap", preload: false, variable: "--tf-space" });
const barlow = Barlow_Condensed({ subsets: ["latin"], display: "swap", preload: false, variable: "--tf-barlow", weight: ["500", "600", "700", "800"] });
const nunito = Nunito({ subsets: ["latin"], display: "swap", preload: false, variable: "--tf-nunito" });
const mono = DM_Mono({ subsets: ["latin"], display: "swap", preload: false, variable: "--tf-mono", weight: ["400", "500"] });
const templateFonts = [fraunces, instrument, bodoni, cormorant, dmserif, bricolage, manrope, dmsans, space, barlow, nunito, mono]
  .map((f) => f.variable)
  .join(" ");

export const metadata: Metadata = {
  // Absolute URLs for share images (NEXT_PUBLIC_APP_URL, else the Vercel production URL).
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_APP_URL && !process.env.NEXT_PUBLIC_APP_URL.includes("localhost")
      ? process.env.NEXT_PUBLIC_APP_URL
      : process.env.VERCEL_PROJECT_PRODUCTION_URL
        ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
        : "http://localhost:3000",
  ),
  title: { default: "ZEP", template: "%s · ZEP" },
  description: "ZEP Tech Solution — operations portal for client requests, website delivery, support and payments.",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`dark h-full antialiased ${geist.variable} ${devanagari.variable} ${templateFonts}`}>
      <body className="flex min-h-full flex-col">
        {children}
        <Toaster richColors position="top-right" />
      </body>
    </html>
  );
}
