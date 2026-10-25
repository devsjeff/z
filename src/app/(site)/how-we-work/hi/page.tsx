import type { Metadata } from "next";
import { HowWeWork } from "../how-we-work";

export const metadata: Metadata = {
  title: "हम कैसे काम करते हैं",
  description: "पहली कॉल से लाइव वेबसाइट तक: हमारी टीम क्लाइंट कैसे ढूँढती है, कौन क्या करता है, और पेमेंट कैसे सुरक्षित रहता है।",
  alternates: { canonical: "/how-we-work/hi", languages: { en: "/how-we-work" } },
};

export default function HowWeWorkHindiPage() {
  return <HowWeWork lang="hi" />;
}
