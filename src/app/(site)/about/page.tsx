import type { Metadata } from "next";
import { AboutSection, FactsStrip, ProcessSection, SupportSection, TeamSection, WhyUsSection } from "../sections";
import { CtaBand, Hl, PageHero } from "../ui";

export const metadata: Metadata = {
  title: "About us",
  description: "Meet ZEP Tech Solution — a team of designers and developers helping Indian businesses grow online.",
};

export default function AboutPage() {
  return (
    <>
      <PageHero
        eyebrow="About ZEP"
        title={
          <>
            We help businesses <Hl>grow online</Hl>
          </>
        }
        text="Designers, developers and digital specialists working as one team — with clear communication, fair pricing and support that lasts."
      />
      <AboutSection more={false} />
      <FactsStrip />
      <WhyUsSection />
      <ProcessSection />
      <TeamSection />
      <SupportSection />
      <CtaBand />
    </>
  );
}
