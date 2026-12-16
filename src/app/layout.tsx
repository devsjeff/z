import type { Metadata } from "next";
import { Geist, Noto_Sans_Devanagari } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import "./globals.css";

// Self-hosted at build time: no layout shift, no request to Google from visitors.
// Devanagari only loads when a page actually contains Hindi text.
const geist = Geist({ subsets: ["latin"], variable: "--font-geist", display: "swap" });
const devanagari = Noto_Sans_Devanagari({ subsets: ["devanagari"], variable: "--font-deva", display: "swap" });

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
    <html lang="en" className={`dark h-full antialiased ${geist.variable} ${devanagari.variable}`}>
      <body className="flex min-h-full flex-col">
        {children}
        <Toaster richColors position="top-right" />
      </body>
    </html>
  );
}
