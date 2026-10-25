import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Compass, MessageSquareHeart, ShieldCheck } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { entriesForRole } from "@/lib/help/match";
import { PageHeader } from "@/components/page-header";
import { can } from "@/lib/domain/roles";
import { guideFor, WORK_FLOW } from "@/lib/domain/role-guides";
import { FeedbackForm } from "./feedback-form";

export const metadata: Metadata = { title: "Help & FAQ" };

export default async function HelpPage() {
  const user = await requireUser();
  const entries = entriesForRole(user.role);
  const guide = guideFor(user.role);
  return (
    <div className="grid max-w-3xl gap-6">
      <PageHeader
        title="Help & FAQ"
        description="Answers for your role. You can also open the Help button in the bottom-right corner on any page and type a question."
      />
      {guide && (
        <section id="guide" aria-labelledby="guide-title" className="grid gap-4 rounded-2xl border-2 border-primary/40 bg-card p-4 sm:p-5">
          <h2 id="guide-title" className="flex items-center gap-2 text-xl font-black">
            <Compass className="size-6 text-primary" /> Your daily guide · आपका रोज़ का काम
          </h2>
          <ol className="grid gap-2">
            {guide.day.map((d, i) => (
              <li key={d.en} className="flex gap-3 rounded-xl bg-muted/40 p-3">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-black text-primary-foreground">{i + 1}</span>
                <span className="grid">
                  <span className="text-base font-bold">{d.en}</span>
                  <span className="text-sm text-muted-foreground">{d.hi}</span>
                </span>
              </li>
            ))}
          </ol>
          <div className="grid gap-2">
            <p className="text-base font-extrabold">Where to do what · कहाँ क्या करें</p>
            <ul className="grid gap-2 sm:grid-cols-2">
              {guide.places.map((p) => (
                <li key={p.href + p.place.en}>
                  <Link href={p.href} className="flex h-full items-start justify-between gap-2 rounded-xl border-2 p-3 transition hover:border-primary/60">
                    <span className="grid">
                      <span className="font-extrabold">{p.place.en}</span>
                      <span className="text-sm text-muted-foreground">{p.what.en}</span>
                      <span className="text-xs text-muted-foreground">{p.what.hi}</span>
                    </span>
                    <ArrowRight className="mt-1 size-4 shrink-0 text-primary" />
                  </Link>
                </li>
              ))}
            </ul>
          </div>
          <ul className="grid gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/5 p-3 text-sm">
            {guide.rules.map((r) => (
              <li key={r.en} className="flex gap-2">
                <ShieldCheck className="mt-0.5 size-4 shrink-0 text-emerald-500" />
                <span>
                  {r.en} <span className="text-muted-foreground">· {r.hi}</span>
                </span>
              </li>
            ))}
          </ul>
          <details className="group">
            <summary className="cursor-pointer list-none text-sm font-bold text-primary marker:hidden">How a website moves through ZEP (8 steps) →</summary>
            <ol className="mt-3 grid gap-2 text-sm">
              {WORK_FLOW.map((s, i) => (
                <li key={s.title.en}>
                  <span className="font-bold">
                    {i + 1}. {s.title.en}
                  </span>{" "}
                  <span className="text-xs font-bold text-primary uppercase">{s.who.en}</span>
                  <br />
                  <span className="text-muted-foreground">{s.text.en}</span>
                </li>
              ))}
            </ol>
            <Link href="/how-we-work" className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">
              Public guide you can share (English / हिंदी) <ArrowRight className="size-3.5" />
            </Link>
          </details>
        </section>
      )}
      <details id="feedback" className="group rounded-2xl border-2 border-primary/40 bg-primary/5 p-4">
        <summary className="cursor-pointer list-none text-lg font-extrabold marker:hidden">
          <span className="flex items-center gap-2">
            <MessageSquareHeart className="size-6 text-primary" /> Dashboard feedback · डैशबोर्ड पर अपनी राय
          </span>
        </summary>
        <p className="mt-2 text-sm text-muted-foreground">Tell us what is confusing or missing. It takes one minute. · क्या उलझन वाला है या क्या कम है, बताइए।</p>
        <div className="mt-4">
          <FeedbackForm />
        </div>
        {can(user.role, "team.activity") && (
          <Link href="/help/feedback" className="mt-4 inline-flex items-center gap-1 text-sm font-bold text-primary hover:underline">
            Read the team&apos;s feedback <ArrowRight className="size-3.5" />
          </Link>
        )}
      </details>
      <div className="grid gap-2">
        {entries.map((e) => (
          <details key={e.id} className="group rounded-xl border bg-card p-4 open:shadow-sm">
            <summary className="cursor-pointer list-none font-medium marker:hidden">
              <span className="flex items-center justify-between gap-2">
                {e.question}
                <ArrowRight className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-90" />
              </span>
            </summary>
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{e.answer}</p>
            {e.link && (
              <Link href={e.link.href} className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">
                {e.link.label}
                <ArrowRight className="size-3.5" />
              </Link>
            )}
          </details>
        ))}
      </div>
    </div>
  );
}
