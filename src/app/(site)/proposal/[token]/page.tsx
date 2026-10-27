import type { Metadata } from "next";
import Link from "next/link";
import { CheckCircle2, Clock, CreditCard, FlaskConical, Hourglass, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatMoney } from "@/lib/domain/money";
import { bookingAmount, bookingRuleDescription, bookingRuleOf } from "@/lib/domain/payments";
import type { PublicQuote } from "@/lib/domain/quotes";
import { formatDate, formatDateTime } from "@/lib/format";
import { getPublicQuote } from "@/lib/queries/public-packages";
import { PriceSummary } from "../../price-summary";
import { QuoteResponse } from "./quote-response";
import { PUBLIC_ONLINE_CHECKOUT_ENABLED } from "../../public-offer";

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
  if (!PUBLIC_ONLINE_CHECKOUT_ENABLED && !p?.paid) {
    return (
      <div className="flex gap-3 rounded-2xl border border-amber-300/25 bg-amber-300/[.06] p-5 text-sm text-amber-50/90" role="status">
        <Hourglass className="size-5 shrink-0" />
        <p>Online payment is not enabled for this request yet. Accepting a quote does not charge you. Please contact ZEP for next steps.</p>
      </div>
    );
  }
  if (!p) {
    return (
      <div className="flex gap-3 rounded-2xl border border-white/10 bg-[#120a22] p-5 text-sm text-white/75">
        <Hourglass className="text-primary size-5 shrink-0" />
        <p>Your booking payment link will appear here after approval. Nothing has been charged yet.</p>
      </div>
    );
  }
  if (p.paid && (p.kind === "final" || p.amount >= quote.total)) {
    return (
      <div className="flex gap-3 rounded-2xl border border-emerald-400/40 bg-emerald-950/40 p-5 text-sm" role="status">
        <CheckCircle2 className="size-5 shrink-0 text-emerald-300" />
        <p>
          <strong>Full payment received</strong> — {formatMoney(p.amount, p.currency)} ({p.reference}). ZEP will prepare the live
          website handover.
        </p>
      </div>
    );
  }
  if (p.paid) {
    return (
      <div className="flex gap-3 rounded-2xl border border-emerald-400/40 bg-emerald-950/40 p-5 text-sm" role="status">
        <CheckCircle2 className="size-5 shrink-0 text-emerald-300" />
        <p>
          <strong>Booking payment received</strong> — {formatMoney(p.amount, p.currency)}. The team can now start your website.
        </p>
      </div>
    );
  }
  if (p.status === "awaiting_approval") {
    return (
      <div className="flex gap-3 rounded-2xl border border-white/10 bg-[#120a22] p-5 text-sm text-white/75" role="status">
        <Hourglass className="text-primary size-5 shrink-0" />
        <p>
          Your payment request is waiting for ZEP approval. Nothing has been charged; the secure link will appear here when it is
          ready.
        </p>
      </div>
    );
  }
  if (p.status === "rejected" || p.status === "cancelled") {
    return (
      <div className="flex gap-3 rounded-2xl border border-white/10 bg-[#120a22] p-5 text-sm text-white/75" role="status">
        <Clock className="text-primary size-5 shrink-0" />
        <p>
          This payment request is no longer active. Nothing is due through this link; ZEP will update the request or share a new
          secure link.
        </p>
      </div>
    );
  }
  if (p.pay_url) {
    return (
      <div className="border-primary/40 grid gap-3 rounded-2xl border bg-[#120a22] p-5">
        {p.mode === "simulated" && (
          <p className="flex items-center gap-2 text-xs font-bold tracking-widest text-amber-300 uppercase">
            <FlaskConical className="size-4" /> Test mode — no real money
          </p>
        )}
        <Button asChild size="lg" className="h-13 rounded-full text-base tracking-wide uppercase">
          <a href={p.pay_url} rel="noopener noreferrer">
            <CreditCard /> Pay {p.kind === "final" ? "final balance" : "booking amount"} · {formatMoney(p.amount, p.currency)}
          </a>
        </Button>
        <p className="text-xs text-white/50">
          {p.status === "failed" ? "Your last attempt did not go through. You can try again. " : ""}
          Payments are processed securely. Your booking or handover step moves forward only after the payment provider confirms
          it.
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
      <Clock className="text-primary size-5 shrink-0" />
      <p>
        <strong>Your payment link is being prepared.</strong> The secure link for {formatMoney(p.amount, p.currency)} will appear
        here shortly. Nothing has been charged yet.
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
        <h1 className="text-3xl font-extrabold">
          {result.reason === "invalid" ? "This link is invalid or has expired" : "We could not open this page"}
        </h1>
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
  const bookingRule = bookingRuleOf({ booking_rule: q.booking_rule });
  const booking = bookingAmount(q.total, bookingRule);
  const isOrder = q.source === "instant";
  return (
    <div className="mx-auto grid max-w-5xl gap-8 px-4 py-14">
      <header className="grid gap-2">
        <p className="text-primary text-xs font-bold tracking-[0.22em] uppercase">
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
              <CheckCircle2 className="text-primary size-4" /> {q.package.included_pages} pages included
            </li>
            {q.package.features.map((f) => (
              <li key={f} className="flex items-center gap-2.5">
                <CheckCircle2 className="text-primary size-4" /> {f}
              </li>
            ))}
            <li className="flex items-center gap-2.5">
              <Clock className="text-primary size-4" /> Build timeline starts after booking payment is confirmed (
              {q.package.delivery_days} days estimated)
            </li>
          </ul>
          <PriceSummary price={q} />
          {q.status === "accepted" && (
            <div className="grid gap-2 rounded-xl border border-white/10 bg-[#120a22] p-4 text-sm">
              <p className="font-semibold">Two clear payment steps</p>
              <p className="flex justify-between gap-3 text-white/70">
                <span>Booking payment before work starts</span>
                <strong className="text-white">{formatMoney(booking, q.currency)}</strong>
              </p>
              <p className="flex justify-between gap-3 text-white/70">
                <span>Remaining after preview approval</span>
                <strong className="text-white">{formatMoney(q.total - booking, q.currency)}</strong>
              </p>
              <p className="text-xs leading-5 text-white/50">
                The booking amount is {bookingRuleDescription(bookingRule)}. The final payment is the exact remaining balance and is due
                before we hand over the live website.
              </p>
              {!PUBLIC_ONLINE_CHECKOUT_ENABLED && (
                <p className="text-xs leading-5 text-amber-100/80">A secure payment link will appear here after the request is approved. Accepting this quote does not charge you.</p>
              )}
            </div>
          )}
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
            <ShieldCheck className="text-primary mt-0.5 size-4 shrink-0" />
            {PUBLIC_ONLINE_CHECKOUT_ENABLED
              ? "Use only the payment options shown on this quote page. Contact ZEP if anything looks different."
              : "A secure payment link will appear here after approval. Contact ZEP if you need help with this quote."}
          </p>
        </aside>
      </div>
    </div>
  );
}
