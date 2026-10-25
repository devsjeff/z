import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckCircle2, Clock, Lock, ShieldCheck, TriangleAlert } from "lucide-react";
import { createPublicClient } from "@/lib/supabase/public";
import { isSupabaseConfigured } from "@/lib/env";
import { formatMoney } from "@/lib/domain/money";
import { ZepLogo } from "@/components/brand/zep-logo";

export const metadata: Metadata = { title: "Secure payment — ZEP Tech Solution", robots: { index: false, follow: false } };

interface PublicPayment {
  reference: string;
  business: string | null;
  kind: string;
  amount: number;
  amount_paid: number;
  currency: string;
  state: "pay" | "paid" | "processing" | "preparing" | "closed";
  pay_url: string | null;
  paid_at: string | null;
}

const RULES = [
  { en: "Pay only on this ZEP page. The next screen is Razorpay and shows “ZEP Tech Solution”.", hi: "सिर्फ़ इसी ZEP पेज से पेमेंट करें। अगली स्क्रीन Razorpay की है जिस पर “ZEP Tech Solution” लिखा होगा।" },
  { en: "ZEP staff never ask you to pay to a personal UPI ID, phone number or QR code.", hi: "ZEP का कोई भी व्यक्ति निजी UPI ID, फ़ोन नंबर या QR कोड पर पेमेंट नहीं माँगेगा।" },
  { en: "Never share an OTP or PIN with anyone.", hi: "OTP या PIN किसी को न बताएँ।" },
];

/**
 * ZEP's own payment page. Sales share this link instead of a bare provider
 * link, so the client always pays on a page that names the company and
 * explains the safety rules. Status comes only from verified provider events.
 */
export default async function PayLinkPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id) || !isSupabaseConfigured()) notFound();
  const { data, error } = await createPublicClient().rpc("get_public_payment", { p_id: id });
  if (error || !data) notFound();
  const p = data as PublicPayment;
  const what = p.kind === "final" ? "Final payment" : p.kind === "advance" ? "Booking payment" : "Payment";
  const whatHi = p.kind === "final" ? "फ़ाइनल पेमेंट" : p.kind === "advance" ? "बुकिंग पेमेंट" : "पेमेंट";

  return (
    <main className="flex min-h-svh items-start justify-center bg-[#120a22] px-4 py-10 text-white">
      <div className="grid w-full max-w-md gap-5">
        <div className="flex items-center justify-between">
          <ZepLogo />
          <span className="flex items-center gap-1.5 rounded-full border border-emerald-400/40 px-3 py-1 text-xs font-bold text-emerald-300">
            <Lock className="size-3.5" /> Secure payment
          </span>
        </div>

        <section className="grid gap-4 rounded-3xl border border-white/10 bg-[#1c1331] p-6">
          <div className="grid gap-1">
            <p className="text-sm font-bold tracking-wide text-primary uppercase">
              {what} · {whatHi}
            </p>
            <h1 className="text-2xl font-black">{p.business ?? "Your website"}</h1>
            <p className="text-sm text-white/60">Website by ZEP Tech Solution · Ref {p.reference}</p>
          </div>
          <p className="text-4xl font-black tabular-nums">{formatMoney(p.amount, p.currency)}</p>

          {p.state === "pay" && p.pay_url && (
            <>
              <a
                href={p.pay_url}
                rel="noopener noreferrer"
                className="flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-primary text-lg font-black text-black hover:brightness-110"
              >
                <Lock className="size-5" /> Pay securely · सुरक्षित पेमेंट करें
              </a>
              <p className="text-xs text-white/55">UPI, cards and net banking through Razorpay. You get a receipt by SMS/email.</p>
            </>
          )}
          {p.state === "paid" && (
            <p className="flex items-start gap-2 rounded-2xl bg-emerald-500/15 p-4 text-emerald-200">
              <CheckCircle2 className="mt-0.5 size-5 shrink-0" />
              <span>
                Payment received — thank you! The ZEP team has been told and your website moves to the next step.
                <span className="block text-sm opacity-80">पेमेंट मिल गया — धन्यवाद!</span>
              </span>
            </p>
          )}
          {(p.state === "processing" || p.state === "preparing") && (
            <p className="flex items-start gap-2 rounded-2xl bg-amber-400/15 p-4 text-amber-100">
              <Clock className="mt-0.5 size-5 shrink-0" />
              <span>
                {p.state === "processing"
                  ? "Your payment is being confirmed. Please do not pay again."
                  : "Your secure payment link is being prepared. Please open this page again in a few minutes."}
                <span className="block text-sm opacity-80">{p.state === "processing" ? "पेमेंट की पुष्टि हो रही है। दोबारा पेमेंट न करें।" : "लिंक तैयार हो रहा है, कुछ मिनट बाद फिर खोलें।"}</span>
              </span>
            </p>
          )}
          {p.state === "closed" && (
            <p className="flex items-start gap-2 rounded-2xl bg-white/5 p-4 text-white/80">
              <TriangleAlert className="mt-0.5 size-5 shrink-0" />
              <span>Nothing is due on this link. Please contact ZEP for a new one.</span>
            </p>
          )}
        </section>

        <section className="grid gap-2 rounded-3xl border border-emerald-500/30 bg-emerald-500/5 p-5">
          <h2 className="flex items-center gap-2 font-extrabold">
            <ShieldCheck className="size-5 text-emerald-400" /> Stay safe · सुरक्षित रहें
          </h2>
          <ul className="grid gap-2 text-sm">
            {RULES.map((r) => (
              <li key={r.en}>
                {r.en}
                <span className="block text-white/55">{r.hi}</span>
              </li>
            ))}
          </ul>
          <Link href="/support-centre" className="text-sm font-bold text-primary hover:underline">
            Someone asked you to pay another way? Tell us →
          </Link>
        </section>
      </div>
    </main>
  );
}
