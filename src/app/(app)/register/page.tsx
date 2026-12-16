import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, ClipboardPaste, MapPinned, MessageCircle, Rocket, UserPlus } from "lucide-react";
import { requireCapability } from "@/lib/auth/session";
import { getSalesKit } from "@/lib/queries/sales-kit";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Greeting } from "@/components/workspace/blocks";
import { NotListedHint, PasteListCard, QuickSaveCard } from "@/components/workspace/sales-kit";
import { UpiRequiredCard } from "@/components/earnings/upi-required";
import { getMyUpiStatus, getPayoutSettings } from "@/lib/queries/payouts";
import { registrationBlockedByUpi } from "@/lib/domain/payout-rules";

export const metadata: Metadata = { title: "Register customer" };

/**
 * One short form for the thing sales do all day. Name and phone are enough;
 * the customer lands on the call list and is credited to the person who
 * registered them. Bigger steps (a website order, a call from management)
 * are two plain choices underneath.
 */
export default async function RegisterCustomerPage() {
  const user = await requireCapability("leads.view");
  const [kit, upi, payoutSettings] = await Promise.all([getSalesKit(user.id), getMyUpiStatus(user.id), getPayoutSettings()]);
  const blocked = upi !== null && registrationBlockedByUpi(user.role, upi);
  const me = user.fullName.split(" ")[0];
  return (
    <div className="mx-auto grid w-full max-w-3xl gap-6">
      <Greeting
        name={me}
        title="Register customer"
        line="ग्राहक रजिस्टर करें · Only the business name and phone number are needed. The customer goes to your call list and is credited to you."
      />

      {blocked && upi ? (
        <UpiRequiredCard role={user.role} status={upi} settings={payoutSettings} />
      ) : (
      <>
      <Card className="edge-gradient rounded-3xl">
        <CardHeader>
          <CardTitle className="flex items-center gap-3 text-xl">
            <span className="flex size-10 items-center justify-center rounded-xl bg-primary/15 text-primary">
              <UserPlus className="size-5" />
            </span>
            New customer
          </CardTitle>
          <CardDescription>Found them on Google Maps, met them, or they called you? Register them here.</CardDescription>
        </CardHeader>
        <CardContent>
          <QuickSaveCard defaultCity={kit.city} />
        </CardContent>
      </Card>

      <section aria-labelledby="next-title" className="grid gap-3">
        <h2 id="next-title" className="text-lg font-semibold tracking-tight">
          Customer is ready? <span className="text-muted-foreground">· तैयार है तो</span>
        </h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <Link href="/templates?startProject=1" className="surface group grid gap-2 rounded-2xl border p-5 transition hover:-translate-y-0.5 hover:border-primary/50">
            <span className="flex items-center justify-between">
              <span className="flex size-10 items-center justify-center rounded-xl bg-primary/15 text-primary">
                <Rocket className="size-5" />
              </span>
              <ArrowRight className="size-5 text-muted-foreground transition group-hover:translate-x-1 group-hover:text-primary" />
            </span>
            <span className="text-lg font-semibold">Start website order</span>
            <span className="text-sm text-muted-foreground">
              They agreed to a design and price. Pick the design first; ZEP creates the secure payment link after you submit the details.
            </span>
          </Link>
          <Link href="/leads/new?intent=discussion" className="surface group grid gap-2 rounded-2xl border p-5 transition hover:-translate-y-0.5 hover:border-primary/50">
            <span className="flex items-center justify-between">
              <span className="flex size-10 items-center justify-center rounded-xl bg-sky-500/15 text-sky-300">
                <MessageCircle className="size-5" />
              </span>
              <ArrowRight className="size-5 text-muted-foreground transition group-hover:translate-x-1 group-hover:text-primary" />
            </span>
            <span className="text-lg font-semibold">They want to talk to a manager</span>
            <span className="text-sm text-muted-foreground">Save their name and number. A manager calls them; your name stays on the customer.</span>
          </Link>
        </div>
      </section>

      <NotListedHint where="design" />

      <details className="surface group rounded-2xl border p-5">
        <summary className="flex cursor-pointer list-none items-center gap-3 text-base font-semibold marker:hidden">
          <span className="flex size-10 items-center justify-center rounded-xl bg-muted text-muted-foreground">
            <ClipboardPaste className="size-5" />
          </span>
          <span className="grid">
            <span>Register many customers at once</span>
            <span className="text-sm font-normal text-muted-foreground">एक साथ कई ग्राहक — paste a list, one business per line</span>
          </span>
        </summary>
        <div className="mt-4">
          <PasteListCard defaultCity={kit.city} />
        </div>
      </details>

      <Link href="/find-clients" className="flex items-center justify-center gap-2 rounded-2xl border border-dashed p-4 text-sm font-semibold text-muted-foreground transition hover:border-primary/50 hover:text-primary">
        <MapPinned className="size-4" /> Need more customers? Find customer on Google Maps
      </Link>
      </>
      )}
    </div>
  );
}
