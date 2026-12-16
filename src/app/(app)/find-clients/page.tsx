import type { Metadata } from "next";
import { registrationBlockedByUpi } from "@/lib/domain/payout-rules";
import { getMyUpiStatus } from "@/lib/queries/payouts";
import { UpiReminderBanner } from "@/components/earnings/upi-required";
import Link from "next/link";
import { BookOpen, ClipboardCopy, Link2, MapPinned, MessageSquareText, Search, UserPlus } from "lucide-react";
import { requireCapability } from "@/lib/auth/session";
import { getSalesKit } from "@/lib/queries/sales-kit";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Greeting } from "@/components/workspace/blocks";
import { MapsLauncher, MapsPlaybook, ScriptCard, ShareLinkCard } from "@/components/workspace/sales-kit";

export const metadata: Metadata = { title: "Find customer" };

const STEPS = [
  { icon: Search, en: "Pick a business type", hi: "बिज़नेस चुनें", hint: "Google Maps opens in your city" },
  { icon: ClipboardCopy, en: "Copy the phone number", hi: "नंबर कॉपी करें", hint: "Choose shops with no or old website" },
  { icon: UserPlus, en: "Register customer", hi: "ग्राहक रजिस्टर करें", hint: "Paste the number and tap Register" },
];

/** Find customer: pick a business type, Google Maps opens, copy a number, register it. */
export default async function FindCustomerPage() {
  const user = await requireCapability("leads.view");
  const [kit, upi] = await Promise.all([getSalesKit(user.id), getMyUpiStatus(user.id)]);
  const me = user.fullName.split(" ")[0];
  return (
    <div className="mx-auto grid w-full max-w-4xl gap-6">
      <Greeting name={me} title="Find customer" line="ग्राहक ढूँढें · Pick a business type. Google Maps opens with that search in your city." />
      {upi !== null && registrationBlockedByUpi(user.role, upi) && <UpiReminderBanner status={upi} />}

      <Card className="edge-gradient rounded-3xl">
        <CardHeader>
          <CardTitle className="flex items-center gap-3 text-xl">
            <span className="flex size-10 items-center justify-center rounded-xl bg-red-500/15 text-red-300">
              <MapPinned className="size-5" />
            </span>
            Open Google Maps
          </CardTitle>
          <CardDescription>Tap a business type below, or type any other business. Pick shops that have no website, or an old one.</CardDescription>
        </CardHeader>
        <CardContent>
          <MapsLauncher defaultCity={kit.city} />
        </CardContent>
      </Card>

      <ol className="grid gap-3 sm:grid-cols-3" aria-label="How it works">
        {STEPS.map((s, i) => {
          const Icon = s.icon;
          return (
            <li key={s.en} className="surface flex items-start gap-3 rounded-2xl border p-4">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary">
                <Icon className="size-5" aria-hidden />
              </span>
              <span className="grid min-w-0 gap-0.5">
                <span className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Step {i + 1}</span>
                <span className="leading-tight font-semibold">{s.en}</span>
                <span className="text-sm text-primary">{s.hi}</span>
                <span className="text-xs text-muted-foreground">{s.hint}</span>
              </span>
            </li>
          );
        })}
      </ol>

      <Button asChild size="lg" className="h-14 w-full rounded-2xl text-base sm:w-fit sm:px-8">
        <Link href="/register">
          <UserPlus /> Register customer · ग्राहक रजिस्टर करें
        </Link>
      </Button>

      <details className="surface group rounded-2xl border p-5">
        <summary className="flex cursor-pointer list-none items-center gap-3 font-semibold marker:hidden">
          <span className="flex size-10 items-center justify-center rounded-xl bg-muted text-muted-foreground">
            <BookOpen className="size-5" />
          </span>
          <span className="grid">
            <span>Full step-by-step guide</span>
            <span className="text-sm font-normal text-muted-foreground">पूरा तरीक़ा, एक-एक कदम</span>
          </span>
        </summary>
        <div className="mt-4">
          <MapsPlaybook />
        </div>
      </details>

      <details className="surface group rounded-2xl border p-5">
        <summary className="flex cursor-pointer list-none items-center gap-3 font-semibold marker:hidden">
          <span className="flex size-10 items-center justify-center rounded-xl bg-muted text-muted-foreground">
            <MessageSquareText className="size-5" />
          </span>
          <span className="grid">
            <span>What to say on the call</span>
            <span className="text-sm font-normal text-muted-foreground">कॉल पर क्या बोलें — script, replies and WhatsApp messages</span>
          </span>
        </summary>
        <div className="mt-4">
          <ScriptCard fromPrice={kit.fromPrice} me={me} shareLink={kit.designsLink} />
        </div>
      </details>

      {kit.designsLink && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-3 text-lg">
              <span className="flex size-9 items-center justify-center rounded-xl bg-primary/15 text-primary">
                <Link2 className="size-[1.15rem]" />
              </span>
              Your designs link · आपका लिंक
            </CardTitle>
            <CardDescription>Send it in WhatsApp groups and to shop owners. Anyone who registers through it is yours automatically.</CardDescription>
          </CardHeader>
          <CardContent>
            <ShareLinkCard link={kit.designsLink} me={me} />
          </CardContent>
        </Card>
      )}
    </div>
  );
}
