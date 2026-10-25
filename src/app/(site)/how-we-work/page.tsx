import type { Metadata } from "next";
import { HowWeWork } from "./how-we-work";

export const metadata: Metadata = {
  title: "How we work",
  description: "How a ZEP website goes from the first call to launch, how our team finds local businesses, who does what, and how payments stay safe.",
  alternates: { canonical: "/how-we-work", languages: { hi: "/how-we-work/hi" } },
};

export default function HowWeWorkPage() {
  return <HowWeWork lang="en" />;
}
