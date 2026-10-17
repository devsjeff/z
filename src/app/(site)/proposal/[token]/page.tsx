import type { Metadata } from "next";
import Link from "next/link";
import { CheckCircle2, Clock, CreditCard, FlaskConical, Hourglass, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatMoney } from "@/lib/domain/money";
import type { PublicQuote } from "@/lib/domain/quotes";
import { formatDate, formatDateTime } from "@/lib/format";
import { getPublicQuote } from "@/lib/queries/public-packages";
import { PriceSummary } from "../../price-summary";
import { QuoteResponse } from "./quote-response";

// The token in the URL is the customer's key: never index or cache this page.
export const metadata: Metadata = { title: "Your quote", robots: { index: false, follow: false } };

const STATUS_TEXT: Record<PublicQuote["status"], string> = {
  draft: "Being prepared",
  approved: "Ready",
  sent: "Waiting for your answer",
  accepted: "Accepted",
  declined: "Declined",
  withdrawn: "Withdrawn",
  expired: "Expired",
};

function PaymentPanel({ quote }: { quote: PublicQuote }) {
  const p = quote.payment;
  if (!p) {
    return (
      <div className="flex gap-3 rounded-2xl border border-white/10 bg-[#120a22] p-5 text-sm text-white/75">
        <Hourglass className="size-5 shrink-0 text-primary" />
        <p>Thank you! Our team will send you a secure payment link for this quote. It will also appear on this page.</p>
      </div>
    );
  }
  if (p.paid) {
    return (
      <div className="flex gap-3 rounded-2xl border border-emerald-400/40 bg-emerald-950/40 p-5 text-sm" role="status">
        <CheckCircle2 className="size-5 shrink-0 text-emerald-300" />
        <p>
          <strong>Payment received</strong> — {formatMoney(p.amount, p.currency)} ({p.reference}). Our team will contact you to start the work.
        </p>
      </div>
    );
  }
  if (p.pay_url) {
    return (
      <div className="grid gap-3 rounded-2xl border border-primary/40 bg-[#120a22] p-5">
        {p.mode === "simulated" && (
          <p className="flex items-center gap-2 text-xs font-bold tracking-widest text-amber-300 uppercase">
            <FlaskConical className="size-4" /> Test mode — no real money
          </p>
        )}
        <Button asChild size="lg" className="h-13 rounded-full text-base tracking-wide uppercase">
          <a href={p.pay_url} rel="noopener noreferrer">
            <CreditCard /> Pay {formatMoney(p.amount, p.currency)} securely
          </a>
        </Button>
        <p className="text-xs text-white/50">
          {p.status === "failed" ? "Your last attempt did not go through. You can try again. " : ""}
          Payments are processed by Razorpay. Your order is confirmed only after the payment succeeds.
        </p>
      </div>
    );
  }
  if (p.status === "expired") {
    return (
      <div className="rounded-2xl border border-white/10 bg-[#120a22] p-5 text-sm text-white/75">
        The payment link expired. Please contact us and we will send you a new one.
      </div>
    );
  }
  return (
    <div className="flex gap-3 rounded-2xl border border-white/10 bg-[#120a22] p-5 text-sm text-white/75" role="status">
      <Clock className="size-5 shrink-0 text-primary" />
      <p>
        <strong>We are confirming your order.</strong> Your secure payment link for {formatMoney(p.amount, p.currency)} will appear on this page shortly,
        and we will also send it by SMS or email. Nothing has been charged yet.
      </p>
    </div>
  );
}

export default async function ProposalPage({ params }: PageProps<"/proposal/[token]">) {
  const { token } = await params;
  const result = await getPublicQuote(token);

  if (!result.ok) {
    return (
      <section className="mx-auto grid max-w-xl justify-items-center gap-4 px-4 py-24 text-center">
        <h1 className="text-3xl font-extrabold">{result.reason === "invalid" ? "This link is invalid or has expired" : "We could not open this page"}</h1>
        <p className="text-white/65">
          {result.reason === "invalid"
            ? "Quote links are personal and work for a limited time. Please contact us and we will send you a new one."
            : "Please try again in a few minutes."}
        </p>
        <Button asChild className="rounded-full">
          <Link href="/contact">Contact us</Link>
        </Button>
      </section>
    );
  }

  const q = result.quote;
  const isOrder = q.source === "instant";
  return (
    <div className="mx-auto grid max-w-5xl gap-8 px-4 py-14">
      <header className="grid gap-2">
        <p className="text-xs font-bold tracking-[0.22em] text-primary uppercase">
          {isOrder ? "Your order" : "Your quote"} · {q.reference}
          {q.version > 1 && ` · version ${q.version}`}
        </p>
        <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
          {q.package.name} for {q.customer_business || q.customer_name}
        </h1>
        <p className="text-white/65">
          Status: <strong className="text-white">{STATUS_TEXT[q.status]}</strong>
          {q.status === "sent" && ` · valid until ${formatDate(q.valid_until)}`}
          {q.accepted_at && ` · accepted by ${q.accepted_by_name} on ${formatDateTime(q.accepted_at)}`}
        </p>
      </header>

      <div className="grid gap-8 lg:grid-cols-[1.1fr_0.9fr]">
        <section className="grid content-start gap-5 rounded-3xl border border-white/10 bg-[#1c1331] p-6 sm:p-8">
          {q.package.description && <p className="text-white/70">{q.package.description}</p>}
          <ul className="grid gap-2 text-sm text-white/80">
            <li className="flex items-center gap-2.5">
              <CheckCircle2 className="size-4 text-primary" /> {q.package.included_pages} pages included
            </li>
            {q.package.features.map((f) => (
              <li key={f} className="flex items-center gap-2.5">
                <CheckCircle2 className="size-4 text-primary" /> {f}
              </li>
            ))}
            <li className="flex items-center gap-2.5">
              <Clock className="size-4 text-primary" /> Ready in about {q.package.delivery_days} days after payment
            </li>
          </ul>
          <PriceSummary price={q} />
          {q.terms && (
            <div className="grid gap-1 border-t border-white/10 pt-4">
              <p className="text-sm font-semibold">Terms</p>
              <p className="text-sm whitespace-pre-wrap text-white/60">{q.terms}</p>
            </div>
          )}
        </section>

        <aside className="grid content-start gap-5">
          {q.status === "sent" && <QuoteResponse token={token} version={q.version} customerName={q.customer_name} />}
          {q.status === "accepted" && <PaymentPanel quote={q} />}
          {q.status === "declined" && (
            <p className="rounded-2xl border border-white/10 bg-[#120a22] p-5 text-sm text-white/75">
              You declined this quote. Changed your mind or need a different scope?{" "}
              <Link href="/contact" className="text-primary underline">
                Contact us
              </Link>
              .
            </p>
          )}
          {q.status === "expired" && (
            <p className="rounded-2xl border border-white/10 bg-[#120a22] p-5 text-sm text-white/75">
              This quote has expired. Please{" "}
              <Link href="/contact" className="text-primary underline">
                contact us
              </Link>{" "}
              for an updated quote.
            </p>
          )}
          <p className="flex items-start gap-2 text-xs text-white/55">
            <ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" />
            ZEP Tech Solution only takes payment through the secure payment button on this page. Never pay anyone to a personal UPI ID or bank
            account — if someone asks you to, please tell us.
          </p>
        </aside>
      </div>
    </div>
  );
}
