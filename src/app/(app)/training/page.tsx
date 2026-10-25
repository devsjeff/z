import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, BadgeIndianRupee, CheckCircle2, GraduationCap, HeartHandshake, MessageCircle, PhoneCall, ShieldCheck, TrendingUp, XCircle } from "lucide-react";
import { cn } from "cn";
import { requireCapability } from "@/lib/auth/session";
import { COMMISSION_SPLIT } from "@/lib/domain/upi";
import { formatPackagePrice, WEBSITE_PACKAGES } from "@/lib/domain/website-packages";
import { BENEFITS, CALL_LEVELS, DO_DONT, FUNNEL, FUNNEL_NOTE, MORE_OBJECTIONS, PAYMENT_TALK, TALK_FLOW } from "@/lib/domain/sales-training";
import { OBJECTIONS } from "@/lib/domain/sales-kit";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Greeting } from "@/components/workspace/blocks";

export const metadata: Metadata = { title: "Sales training" };

const TONES = {
  red: "border-red-500/50 bg-red-500/10",
  amber: "border-amber-400/50 bg-amber-400/10",
  blue: "border-sky-500/50 bg-sky-500/10",
  green: "border-emerald-500/50 bg-emerald-500/10",
} as const;

function Both({ en, hi, className }: { en: string; hi: string; className?: string }) {
  return (
    <span className={cn("grid", className)}>
      <span>{en}</span>
      <span className="text-sm text-muted-foreground">{hi}</span>
    </span>
  );
}

/** Everything a new sales person needs: targets, honest numbers, what to say and the payment rule. */
export default async function TrainingPage() {
  const user = await requireCapability("leads.view");
  const me = user.fullName.split(" ")[0];
  const fixed = WEBSITE_PACKAGES.filter((p) => p.mode !== "quote");
  const from = formatPackagePrice(Math.min(...fixed.map((p) => p.price)));
  const fill = (s: string) => s.replaceAll("{me}", me).replaceAll("{from}", from);

  return (
    <div className="grid gap-8">
      <Greeting name={me} title="Sales training · सेल्स ट्रेनिंग" line="Read this once a week. Calls + honest talk + the right numbers = sales.">
        <Link href="/find-clients" className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-primary px-5 text-base font-extrabold text-primary-foreground">
          Start finding clients <ArrowRight className="size-5" />
        </Link>
      </Greeting>

      <Card className="border-2">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-xl font-black">
            <PhoneCall className="size-6 text-primary" /> How many calls a day? · रोज़ कितनी कॉल?
          </CardTitle>
          <CardDescription>The call counter on your Calls page turns green at 80.</CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {CALL_LEVELS.map((l) => (
              <li key={l.level} className={cn("grid gap-1 rounded-2xl border-2 p-4", TONES[l.tone])}>
                <span className="text-2xl font-black tabular-nums">{l.range}</span>
                <span className="text-sm font-bold">calls a day</span>
                <Both en={l.label.en} hi={l.label.hi} className="text-sm font-semibold" />
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="border-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-xl font-black">
              <TrendingUp className="size-6 text-primary" /> What 100 calls bring · 100 कॉल का नतीजा
            </CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3">
            <ol className="grid gap-2">
              {FUNNEL.map((f) => (
                <li key={f.count} className="flex items-center gap-3">
                  <span className="h-9 rounded-lg bg-primary/80" style={{ width: `${Math.max(f.count, 8)}%` }} aria-hidden />
                  <span className="shrink-0 text-lg font-black tabular-nums">{f.count}</span>
                  <Both en={f.label.en} hi={f.label.hi} className="min-w-0 text-sm font-semibold" />
                </li>
              ))}
            </ol>
            <p className="rounded-xl bg-muted/40 p-3 text-sm">
              {FUNNEL_NOTE.en}
              <span className="mt-1 block text-muted-foreground">{FUNNEL_NOTE.hi}</span>
            </p>
          </CardContent>
        </Card>

        <Card className="border-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-xl font-black">
              <BadgeIndianRupee className="size-6 text-primary" /> What you earn · आपकी कमाई
            </CardTitle>
            <CardDescription>Your share is {COMMISSION_SPLIT.sales}% of what the client pays ZEP. Internal — never tell the client.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-2">
            {fixed.map((p) => (
              <div key={p.slug} className="flex items-center justify-between gap-3 rounded-xl border-2 p-3">
                <span className="min-w-0 text-sm font-bold">
                  {p.name} <span className="font-normal text-muted-foreground">· {formatPackagePrice(p.price)}</span>
                </span>
                <span className="shrink-0 text-lg font-black text-emerald-500">{formatPackagePrice(Math.round((p.price * COMMISSION_SPLIT.sales) / 100))}</span>
              </div>
            ))}
            <p className="text-sm text-muted-foreground">
              80 calls a day × 25 days ≈ 2,000 calls a month ≈ 40–60 websites at 2–3%. Credited to My earnings when the client&apos;s payment is confirmed.
              <span className="block">रोज़ 80 कॉल × 25 दिन ≈ महीने में 2,000 कॉल ≈ 40–60 वेबसाइट।</span>
            </p>
          </CardContent>
        </Card>
      </div>

      <Card className="border-2">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-xl font-black">
            <HeartHandshake className="size-6 text-primary" /> What the business owner gets · मालिक को क्या फ़ायदा
          </CardTitle>
          <CardDescription>Pick 2–3 of these on each call. Say them in simple words.</CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="grid gap-2 sm:grid-cols-2">
            {BENEFITS.map((b) => (
              <li key={b.title.en} className="grid gap-1 rounded-xl border-2 p-3">
                <Both en={b.title.en} hi={b.title.hi} className="font-extrabold" />
                <Both en={b.say.en} hi={b.say.hi} className="text-sm" />
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>

      <Card className="border-2">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-xl font-black">
            <MessageCircle className="size-6 text-primary" /> How to talk, step by step · कैसे बात करें
          </CardTitle>
          <CardDescription>Show an honest worry (what they lose today) and a real hope (what they gain). Never lie or promise what ZEP does not sell.</CardDescription>
        </CardHeader>
        <CardContent>
          <ol className="grid gap-2">
            {TALK_FLOW.map((t) => (
              <li key={t.step.en} className="grid gap-2 rounded-xl border-2 p-3 lg:grid-cols-[16rem_1fr]">
                <span className="grid">
                  <Both en={t.step.en} hi={t.step.hi} className="font-extrabold" />
                  <span className="mt-1 text-xs text-muted-foreground">{t.goal.en}</span>
                </span>
                <span className="rounded-lg bg-muted/40 p-2 text-sm">
                  “{fill(t.say.en)}”
                  <span className="mt-1 block text-muted-foreground">“{fill(t.say.hi)}”</span>
                </span>
              </li>
            ))}
          </ol>
        </CardContent>
      </Card>

      <Card className="border-2">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-xl font-black">
            <GraduationCap className="size-6 text-primary" /> When they say… · जब वो कहें…
          </CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="grid gap-2 sm:grid-cols-2">
            {[...OBJECTIONS.en.map((o, i) => ({ they: { en: o.they, hi: OBJECTIONS.hi[i].they }, you: { en: o.you, hi: OBJECTIONS.hi[i].you } })), ...MORE_OBJECTIONS].map((o) => (
              <li key={o.they.en} className="grid gap-1 rounded-xl border-2 p-3">
                <Both en={o.they.en} hi={o.they.hi} className="font-extrabold" />
                <Both en={`You: ${o.you.en}`} hi={`आप: ${o.you.hi}`} className="text-sm" />
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>

      <Card className="border-2 border-emerald-500/50 bg-emerald-500/5">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-xl font-black">
            <ShieldCheck className="size-6 text-emerald-500" /> Payment — say this to every client · पेमेंट का नियम
          </CardTitle>
          <CardDescription>Share the ZEP payment page from the client&apos;s card (“Send payment link”). It shows ZEP&apos;s name and the safety rules.</CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="grid gap-2">
            {PAYMENT_TALK.map((p) => (
              <li key={p.en} className="flex gap-2 rounded-xl bg-card p-3">
                <ShieldCheck className="mt-0.5 size-5 shrink-0 text-emerald-500" />
                <Both en={p.en} hi={p.hi} className="text-sm font-semibold" />
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="border-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-xl font-black">
              <CheckCircle2 className="size-6 text-emerald-500" /> Always · हमेशा
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="grid gap-2">
              {DO_DONT.do.map((d) => (
                <li key={d.en}>
                  <Both en={d.en} hi={d.hi} className="text-sm font-semibold" />
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
        <Card className="border-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-xl font-black">
              <XCircle className="size-6 text-red-500" /> Never · कभी नहीं
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="grid gap-2">
              {DO_DONT.dont.map((d) => (
                <li key={d.en}>
                  <Both en={d.en} hi={d.hi} className="text-sm font-semibold" />
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
