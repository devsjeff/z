import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Bug, CreditCard, Headset, KeyRound, LifeBuoy, MessageSquareText, PencilLine, Timer } from "lucide-react";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "Support centre — ZEP Tech Solution",
  description: "How ZEP clients get help: report bugs, ask questions, request changes or a remote support session from the client portal.",
};

const TICKET_TYPES = [
  { icon: Bug, title: "Report a website issue", text: "Something not working on your business website? Tell us what happened and which page is affected." },
  { icon: MessageSquareText, title: "Ask a question", text: "Questions about your project, website content, images or handover? Send us a message." },
  { icon: Headset, title: "Remote support", text: "Request a screen-share session and a team member will help you live." },
  { icon: PencilLine, title: "Request a change", text: "New text, photos or a page — we will confirm whether it is in scope and any cost first." },
];

const STEPS = [
  { title: "Log in to your client portal", text: "Use the exact email your Sales representative added to your project and the password you set from the secure invitation. Use this same email for payment updates and password resets." },
  { title: "Open Support → New request", text: "Choose the type, the project, and describe the problem." },
  { title: "Track the reply", text: "Our team replies in the same thread. You get a notification on every update." },
];

const HELP = [
  { icon: KeyRound, q: "I forgot my password", a: "On the client login page choose “Forgot password?” and enter the exact email on your project. Check Inbox and Spam for the setup or reset link. If your email has not been added to a project, ask your ZEP sales representative to add it first." },
  { icon: Timer, q: "How fast will you reply?", a: "We look at new requests on working days, most within one business day. Urgent website-down issues are handled first." },
  { icon: CreditCard, q: "How do I pay for a project?", a: "Use the secure payment link on your approved order or written quote. We update payment status only after the payment provider confirms it." },
  { icon: LifeBuoy, q: "I am not a client yet", a: "Fill the free quote form and our team will call you back." },
];

export default function SupportCentrePage() {
  return (
    <div className="mx-auto grid max-w-6xl gap-16 px-4 py-14">
      <div className="grid gap-4 text-center">
        <p className="text-xs font-bold tracking-[0.2em] text-primary uppercase">Support centre</p>
        <h1 className="text-4xl font-semibold tracking-[-0.025em] text-balance sm:text-5xl">We are here to help</h1>
        <p className="mx-auto max-w-2xl text-white/65">
          Every ZEP client has a private portal to raise and track support requests — so nothing gets lost in calls or chats.
        </p>
        <div className="flex flex-wrap justify-center gap-3 pt-2">
          <Button asChild size="lg" className="h-12 rounded-full px-7">
            <Link href="/login?next=/portal/support/new">
              Raise a support request <ArrowRight />
            </Link>
          </Button>
          <Button asChild size="lg" variant="outline" className="h-12 rounded-full border-white/20 bg-white/5 px-7 text-white hover:bg-white/10 hover:text-white">
            <Link href="/login?for=client">Client login</Link>
          </Button>
        </div>
      </div>

      <section aria-labelledby="types" className="grid gap-6">
        <h2 id="types" className="text-center text-2xl font-bold">What you can ask for</h2>
        <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {TICKET_TYPES.map(({ icon: Icon, title, text }) => (
            <li key={title} className="grid content-start gap-3 rounded-3xl border border-white/10 bg-[#1c1331] p-6">
              <span className="flex size-12 items-center justify-center rounded-2xl bg-[#8b5cf6]/20 text-[#c4b5fd]">
                <Icon className="size-6" />
              </span>
              <h3 className="text-lg font-bold">{title}</h3>
              <p className="text-sm text-white/65">{text}</p>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="how" className="grid gap-6 rounded-3xl border border-white/10 bg-[#0d0719]/70 p-6 sm:p-10">
        <h2 id="how" className="text-2xl font-bold">How it works</h2>
        <ol className="grid gap-6 md:grid-cols-3">
          {STEPS.map((s, i) => (
            <li key={s.title} className="flex gap-4">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary font-bold text-primary-foreground">{i + 1}</span>
              <div>
                <p className="font-semibold">{s.title}</p>
                <p className="text-sm text-white/60">{s.text}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="help" className="grid gap-6">
        <h2 id="help" className="text-center text-2xl font-bold">Quick answers</h2>
        <ul className="grid gap-4 md:grid-cols-2">
          {HELP.map(({ icon: Icon, q, a }) => (
            <li key={q} className="flex gap-4 rounded-2xl border border-white/10 bg-[#1c1331] p-5">
              <Icon className="mt-0.5 size-5 shrink-0 text-primary" />
              <div>
                <p className="font-semibold">{q}</p>
                <p className="text-sm text-white/65">{a}</p>
              </div>
            </li>
          ))}
        </ul>
        <div className="flex justify-center">
          <Button asChild className="rounded-full">
            <Link href="/#quote">Get a free quote</Link>
          </Button>
        </div>
      </section>
    </div>
  );
}
