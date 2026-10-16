import type { Metadata } from "next";
import { CheckCircle2, Clock, ShieldAlert } from "lucide-react";

export const metadata: Metadata = { title: "Payment status" };

const STATES = {
  received: {
    icon: CheckCircle2,
    title: "Thank you — payment received",
    body: "Your payment has been confirmed with the payment provider. Our team has been notified. You can close this page.",
    tone: "text-emerald-600",
  },
  pending: {
    icon: Clock,
    title: "We are confirming your payment",
    body: "Your payment is being confirmed with the payment provider. This usually takes a few minutes. You do not need to pay again.",
    tone: "text-amber-600",
  },
  unverified: {
    icon: ShieldAlert,
    title: "We could not verify this page",
    body: "This confirmation link could not be verified. If you completed a payment, it will still be confirmed directly with the payment provider. Please contact the agency if you have questions.",
    tone: "text-destructive",
  },
  unknown: {
    icon: ShieldAlert,
    title: "Payment link not recognised",
    body: "Please contact the agency that sent you this payment link.",
    tone: "text-muted-foreground",
  },
} as const;

export default async function PaymentStatusPage({ searchParams }: PageProps<"/pay/status">) {
  const { state } = await searchParams;
  const info = STATES[(typeof state === "string" && state in STATES ? state : "unknown") as keyof typeof STATES];
  const Icon = info.icon;
  return (
    <main className="flex min-h-svh items-center justify-center bg-muted/30 p-6">
      <div className="w-full max-w-md rounded-2xl border bg-card p-8 text-center shadow-sm">
        <Icon className={`mx-auto mb-4 size-10 ${info.tone}`} />
        <h1 className="text-xl font-semibold">{info.title}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{info.body}</p>
      </div>
    </main>
  );
}
