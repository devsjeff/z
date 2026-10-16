import type { Metadata } from "next";
import { FaqSection, QuoteSection } from "../sections";
import { Hl, PageHero } from "../ui";

export const metadata: Metadata = {
  title: "Contact & free quote",
  description: "Get a free quote from ZEP Tech Solution. Share your name and phone number — no login needed.",
};

export default function ContactPage() {
  return (
    <>
      <PageHero
        eyebrow="Contact us"
        title={
          <>
            Let&apos;s build something <Hl>great together</Hl>
          </>
        }
        text="Apply directly with your name and phone number. No account, no login — our team will call you back."
      />
      <QuoteSection id="form" />
      <FaqSection />
    </>
  );
}
