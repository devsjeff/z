import type { Metadata } from "next";
import { AboutSection, FactsStrip, ProcessSection, SupportSection, TeamSection, WhyUsSection } from "../sections";
import { CtaBand, Hl, PageHero } from "../ui";

export const metadata: Metadata = {
  title: "About us",
  description: "Meet ZEP Tech Solution, a team designing and developing informational websites for businesses.",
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
        text="Designers and developers work with you on clear business websites, with written scope, straightforward communication and project updates."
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
