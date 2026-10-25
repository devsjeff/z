import type { Metadata } from "next";
import Link from "next/link";
import { BookOpen, ClipboardPaste, Link2, MapPinned, MessageSquareText, PhoneCall, Save } from "lucide-react";
import { requireCapability } from "@/lib/auth/session";
import { getSalesKit } from "@/lib/queries/sales-kit";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Greeting } from "@/components/workspace/blocks";
import { FindSteps, MapsLauncher, MapsPlaybook, PasteListCard, QuickSaveCard, ScriptCard, ShareLinkCard } from "@/components/workspace/sales-kit";

export const metadata: Metadata = { title: "Find clients" };

/** The sales toolkit: find numbers on Google Maps, save them fast, know what to say. */
export default async function FindClientsPage() {
  const user = await requireCapability("leads.view");
  const kit = await getSalesKit(user.id);
  const me = user.fullName.split(" ")[0];
  return (
    <div className="grid gap-8">
      <Greeting
        name={me}
        title="Find clients · क्लाइंट ढूँढें"
        line="Search Google Maps, save numbers here, call with the script, then tap what happened."
      >
        <Link href="/calls" className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-primary px-5 text-base font-extrabold text-primary-foreground">
          <PhoneCall className="size-5" /> Today&apos;s calls
        </Link>
      </Greeting>

      <FindSteps lang="hi" />

      <details className="group rounded-2xl border-2 border-primary/40 bg-primary/5 p-4">
        <summary className="cursor-pointer list-none text-lg font-extrabold marker:hidden">
          <BookOpen className="mr-2 inline size-5 text-primary" />
          Full step-by-step guide · पूरा तरीक़ा, एक-एक कदम <span className="text-sm font-bold text-primary group-open:hidden">(open)</span>
        </summary>
        <div className="mt-4">
          <MapsPlaybook />
        </div>
      </details>

      <Card className="border-2">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-xl font-black">
            <MapPinned className="size-6 text-red-400" /> 1. Open Google Maps · Google Maps खोलें
          </CardTitle>
          <CardDescription>Tap a business type. Maps opens with that search in your city. Pick businesses with no or old website.</CardDescription>
        </CardHeader>
        <CardContent>
          <MapsLauncher defaultCity={kit.city} />
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="border-2 border-primary/40">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-xl font-black">
              <Save className="size-6 text-primary" /> 2. Save a number · नंबर सेव करें
            </CardTitle>
            <CardDescription>Only business name and phone are needed. It goes straight to your call list and is credited to you.</CardDescription>
          </CardHeader>
          <CardContent>
            <QuickSaveCard defaultCity={kit.city} me={me} shareLink={kit.designsLink} />
          </CardContent>
        </Card>
        <Card className="border-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-xl font-black">
              <ClipboardPaste className="size-6 text-primary" /> Or paste a list · लिस्ट पेस्ट करें
            </CardTitle>
            <CardDescription>One business per line, like “Power Gym - 98765 43210”. Numbers already with ZEP are skipped.</CardDescription>
          </CardHeader>
          <CardContent>
            <PasteListCard defaultCity={kit.city} />
          </CardContent>
        </Card>
      </div>

      {kit.designsLink && (
        <Card className="border-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-xl font-black">
              <Link2 className="size-6 text-primary" /> Your designs link · आपका लिंक
            </CardTitle>
            <CardDescription>Send it in WhatsApp groups, to shop owners and to friends. No need to type the client in.</CardDescription>
          </CardHeader>
          <CardContent>
            <ShareLinkCard link={kit.designsLink} me={me} />
          </CardContent>
        </Card>
      )}

      <Card className="border-2">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-xl font-black">
            <MessageSquareText className="size-6 text-primary" /> 3. What to say · क्या बोलें
          </CardTitle>
          <CardDescription>A short, polite call script, answers to common replies, and WhatsApp messages you can copy.</CardDescription>
        </CardHeader>
        <CardContent>
          <ScriptCard fromPrice={kit.fromPrice} me={me} shareLink={kit.designsLink} />
        </CardContent>
      </Card>
    </div>
  );
}
