import type { Metadata } from "next";
import { FaqSection, QuoteSection } from "../sections";
import { Hl, PageHero } from "../ui";

export const metadata: Metadata = {
  title: "Contact & free quote",
  description: "Get a free quote from ZEP Tech Solution. Share your name, phone number and email — no login needed.",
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
        text="Send a free enquiry with your name, phone number and email. No account is needed; our team will review your request and contact you. If you proceed, use this same email for your client account."
      />
      <QuoteSection id="form" />
      <FaqSection />
    </>
  );
}
