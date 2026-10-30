import Link from "next/link";
import { ArrowRight, CheckCircle2, Footprints, MessageCircle, Phone } from "lucide-react";
import { cn } from "cn";
import { salesNextStep, whatsappMessage, whatsappUrl, type ClientLogin } from "@/lib/domain/sales-kit";
import { telLink } from "@/lib/domain/contact";
import { CopyTextButton } from "@/components/copy-text-button";

/**
 * Sales: the one next thing to do for this client, with the right button and
 * a ready WhatsApp message (their designs link, or the client's secure
 * payment link once it exists). English with simple Hindi under it.
 */
export function SalesNextStep({
  lead,
  projectId,
  projectStatus,
  paymentStage,
  payLink,
  designsLink,
  me,
  login = null,
}: {
  lead: { name: string; phone: string; status: string };
  projectId: string | null;
  projectStatus: string | null;
  paymentStage: string | null;
  payLink: string | null;
  designsLink: string | null;
  me: string;
  /** Portal sign-in details added to the booking message. */
  login?: ClientLogin | null;
}) {
  const step = salesNextStep({ leadStatus: lead.status, projectStatus, paymentStage, hasPayLink: Boolean(payLink) });
  const link = step.message === "payment" ? payLink : step.message === "designs" ? designsLink : null;
  const finalPayment = projectStatus === "ready_for_delivery";
  const text = step.message && (step.message !== "payment" || payLink)
    ? whatsappMessage(step.message, { name: lead.name, me, link, finalPayment, login: finalPayment ? null : login })
    : null;
  const tel = telLink(lead.phone);
  const done = step.key === "paid";
  return (
    <section
      id="sales-next-step"
      aria-label="Your next step"
      className={cn(
        "scroll-mt-24 grid gap-3 rounded-2xl border-2 p-4 sm:p-5",
        done ? "border-emerald-500/50 bg-emerald-500/5" : step.message === "payment" ? "border-primary bg-primary/10 shadow-lg shadow-primary/10" : "border-primary/50 bg-primary/5",
      )}
    >
      <p className="flex items-center gap-2 text-sm font-bold tracking-wide text-primary uppercase">
        {done ? <CheckCircle2 className="size-4" /> : <Footprints className="size-4" />} Your next step · अगला कदम
      </p>
      <div>
        <h2 className="text-xl font-black">{step.title.en}</h2>
        <p className="text-sm font-semibold text-muted-foreground">{step.title.hi}</p>
      </div>
      <p className="text-base">
        {step.text.en}
        <span className="block text-sm text-muted-foreground">{step.text.hi}</span>
      </p>
      <div className={cn("grid gap-2 sm:flex sm:flex-wrap", step.message === "payment" && payLink && "sm:items-center")}>
        {step.key === "call" && tel && (
          <a href={tel} className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-emerald-600 px-4 font-extrabold text-white hover:bg-emerald-500">
            <Phone className="size-5" /> Call {lead.phone}
          </a>
        )}
        {text && (
          <a
            href={whatsappUrl(lead.phone, text)}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={step.message === "payment" ? `Share secure payment link with ${lead.name} on WhatsApp` : `Message ${lead.name} on WhatsApp`}
            className={cn(
              "inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#25d366] px-4 font-extrabold text-[#062b14] hover:brightness-110",
              step.message === "payment" && payLink && "min-h-14 w-full text-base sm:w-auto sm:px-6 sm:text-lg",
            )}
          >
            <MessageCircle className="size-5" />
            {step.message === "payment" ? (finalPayment ? "Share final payment link" : login ? "Send payment + login on WhatsApp" : "Share payment link with customer") : step.message === "designs" ? "Send designs" : "Send on WhatsApp"}
          </a>
        )}
        {step.message === "payment" && payLink && (
          <div className="grid grid-cols-2 gap-2 sm:flex">
            {text && <CopyTextButton text={text} label="Copy full message" successMessage="Message copied" />}
            <CopyTextButton text={payLink} label="Copy payment link" successMessage="Payment link copied" />
          </div>
        )}
        {step.key === "finish_brief" && projectId && (
          <Link href={`/projects/${projectId}/edit`} className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-primary px-4 font-extrabold text-primary-foreground">
            Finish details <ArrowRight className="size-4" />
          </Link>
        )}
        {(step.key === "wait_price" || step.key === "paid" || step.key === "payment_link_help" || (step.key === "send_payment" && !payLink)) && projectId && (
          <Link href={`/projects/${projectId}`} className="inline-flex min-h-12 items-center gap-2 rounded-xl border-2 px-4 font-bold">
            {step.key === "send_payment" ? "Check payment link" : step.key === "payment_link_help" ? "Open payment status" : "Open project"} <ArrowRight className="size-4" />
          </Link>
        )}
      </div>
      {step.message === "payment" && !payLink && (
        <p className="text-sm text-muted-foreground">The secure ZEP payment link is not ready yet. Open the project to check its status; never send a personal payment link.</p>
      )}
      {step.message === "designs" && !designsLink && (
        <p className="text-xs text-muted-foreground">Your personal designs link appears once your referral code is ready. Ask your manager if it is missing.</p>
      )}
    </section>
  );
}
