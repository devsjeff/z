import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, BriefcaseBusiness, CheckCircle2, Code2, Globe2, GraduationCap, IndianRupee, Laptop, PhoneCall } from "lucide-react";
import { CareerApplicationForm } from "./application-form";

export const metadata: Metadata = {
  title: "Careers",
  description: "Explore remote opportunities with ZEP Tech Solution in web development and business development.",
};

const developerSkills = ["HTML and CSS", "JavaScript or TypeScript", "React", "Next.js", "Node.js", "Supabase basics", "Git and GitHub", "Responsive design"];
const developerWork = [
  { icon: Laptop, text: "Work with the team on responsive websites" },
  { icon: CheckCircle2, text: "Turn approved designs into working pages" },
  { icon: Globe2, text: "Connect forms and content to services such as Supabase" },
  { icon: GraduationCap, text: "Share progress, ask questions and keep learning" },
];

export default function CareersPage() {
  return <div className="mx-auto grid max-w-6xl gap-16 px-4 py-14 sm:py-20">
    <section className="relative overflow-hidden rounded-[2rem] border border-white/10 bg-gradient-to-br from-violet-950 via-[#1c1331] to-[#120a22] p-7 sm:p-12 lg:p-16">
      <div aria-hidden className="absolute -right-24 -top-28 size-96 rounded-full bg-violet-500/20 blur-3xl"/>
      <div className="relative max-w-3xl"><p className="mb-4 text-sm font-semibold uppercase tracking-[.2em] text-violet-300">Careers at ZEP</p><h1 className="text-4xl font-black tracking-tight sm:text-6xl">Do good work.<br/><span className="text-violet-300">Grow with us.</span></h1><p className="mt-6 max-w-2xl text-lg text-white/70">We’re building websites and helping businesses get online. Explore our current remote opportunities and apply using the form below.</p><a href="#open-roles" className="mt-8 inline-flex items-center gap-2 rounded-full bg-primary px-6 py-3 font-bold text-black">See open roles <ArrowRight className="size-4"/></a></div>
    </section>

    <section id="open-roles" className="grid gap-6">
      <div><p className="text-sm font-semibold uppercase tracking-widest text-violet-300">Open opportunities</p><h2 className="mt-2 text-3xl font-bold sm:text-4xl">Find the role that fits you</h2></div>
      <article className="grid gap-6 rounded-3xl border border-white/10 bg-white/[.035] p-6 sm:p-8 lg:grid-cols-[1fr_auto]">
        <div className="grid content-start gap-5"><div className="flex items-center gap-3"><span className="grid size-12 place-items-center rounded-2xl bg-violet-400/15 text-violet-300"><Code2/></span><div><h3 className="text-2xl font-bold">Web Developer</h3><p className="text-sm text-white/55">Remote · Project-based opportunity</p></div></div><p className="max-w-3xl text-white/70">Help build and improve websites for businesses. This role suits someone with a practical foundation in front-end development and an interest in learning through real project work.</p><div className="grid gap-2 sm:grid-cols-2">{developerWork.map(({icon: Icon, text}) => <p key={text} className="flex items-start gap-2 text-sm text-white/70"><Icon className="mt-0.5 size-4 shrink-0 text-primary"/>{text}</p>)}</div><div><p className="mb-2 text-sm font-semibold">Useful skills</p><div className="flex flex-wrap gap-2">{developerSkills.map((skill)=><span key={skill} className="rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-xs text-white/70">{skill}</span>)}</div></div><p className="text-sm text-white/55">We’re looking for standard, working knowledge of these tools—not advanced expertise in every item. Show us what you’ve built or what you’re learning.</p></div>
        <aside className="h-fit rounded-2xl border border-white/10 bg-[#120a22]/70 p-5 lg:w-64"><p className="flex items-center gap-2 font-semibold"><BriefcaseBusiness className="size-4 text-primary"/>Role details</p><ul className="mt-4 grid gap-3 text-sm text-white/65"><li>Remote collaboration</li><li>Project-based work</li><li>Compensation and availability discussed during selection</li><li>Include a portfolio or GitHub link if available</li></ul></aside>
      </article>

      <article className="grid gap-6 rounded-3xl border border-white/10 bg-white/[.035] p-6 sm:p-8 lg:grid-cols-[1fr_auto]">
        <div className="grid content-start gap-5"><div className="flex items-center gap-3"><span className="grid size-12 place-items-center rounded-2xl bg-primary/15 text-primary"><PhoneCall/></span><div><h3 className="text-2xl font-bold">Business Development Associate</h3><p className="text-sm text-white/55">Remote · Part-time · Commission-based</p></div></div><p className="max-w-3xl text-white/70">Research businesses that may need a website, start respectful conversations with business owners, understand their needs and introduce ZEP’s website services. You’ll receive onboarding and sales training.</p><div className="grid gap-3 sm:grid-cols-2"><p className="flex gap-2 text-sm text-white/70"><CheckCircle2 className="mt-0.5 size-4 shrink-0 text-primary"/>Find potential clients using public business listings and other appropriate sources.</p><p className="flex gap-2 text-sm text-white/70"><CheckCircle2 className="mt-0.5 size-4 shrink-0 text-primary"/>Contact interested businesses by phone and record follow-ups clearly.</p><p className="flex gap-2 text-sm text-white/70"><CheckCircle2 className="mt-0.5 size-4 shrink-0 text-primary"/>Work remotely from India or another location with suitable calling access.</p><p className="flex gap-2 text-sm text-white/70"><CheckCircle2 className="mt-0.5 size-4 shrink-0 text-primary"/>Training is provided; prior sales experience is helpful but not required.</p></div></div>
        <aside className="h-fit rounded-2xl border border-amber-300/20 bg-amber-300/[.06] p-5 lg:w-72"><p className="flex items-center gap-2 font-semibold"><IndianRupee className="size-4 text-amber-200"/>How compensation works</p><p className="mt-3 text-sm leading-6 text-white/75">This is a commission-only role. There is no fixed monthly or basic salary and no guaranteed earnings. The stated commission is 30% of client payments received for a referred project, including advance and final installments, subject to ZEP confirming the referral and cleared payment.</p><p className="mt-3 text-xs text-white/50">Commission terms will be confirmed in writing before you begin. No client payment means no commission for that payment.</p></aside>
      </article>
    </section>

    <section className="grid gap-8 lg:grid-cols-[.75fr_1.25fr]" id="apply">
      <div className="grid content-start gap-5"><p className="text-sm font-semibold uppercase tracking-widest text-violet-300">Apply</p><h2 className="text-3xl font-bold sm:text-4xl">Start with a few details</h2><p className="text-white/65">Tell us which role you’re interested in and how we can reach you. Our team will review your application and contact you about next steps.</p><p className="text-sm text-white/45">Required: name, email, phone, city and education. Age and gender are optional. Please don’t include passwords, identity documents or sensitive personal information.</p><Link href="/privacy" className="text-sm text-violet-300 underline">Read our privacy policy</Link></div>
      <CareerApplicationForm/>
    </section>
  </div>;
}
