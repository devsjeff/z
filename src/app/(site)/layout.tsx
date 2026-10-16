import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "./site-chrome";
import { FloatingActions } from "./ui";

// The public website should be found on Google (the portal stays noindex).
export const metadata: Metadata = {
  title: { default: "ZEP Tech Solution", template: "%s · ZEP Tech Solution" },
  robots: { index: true, follow: true },
};

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-svh flex-col bg-[#120a22] text-white print:bg-white">
      <SiteHeader />
      <main className="flex-1">{children}</main>
      <SiteFooter />
      <div className="print:hidden">
        <FloatingActions />
      </div>
    </div>
  );
}
