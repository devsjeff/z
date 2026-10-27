import Link from "next/link";
import { cn } from "cn";
import { CLIENT_TRACK, clientTrackStep } from "@/lib/domain/sales-kit";
import { STATUS_LABELS, type ProjectStatus } from "@/lib/domain/project-status";
import type { PaymentStage } from "@/lib/domain/project-flow";
import { formatPackagePrice } from "@/lib/domain/website-packages";

export interface TrackedClient {
  id: string;
  href: string;
  reference: string;
  business: string;
  status: ProjectStatus;
  paymentStage: PaymentStage | null;
  packageName: string | null;
  price: number | null;
  developer: string | null;
}

function nextUpdate(client: TrackedClient): { title: string; detail: string; tone: string } {
  if (client.paymentStage === "under_review") return { title: "Payment needs review", detail: "Ask a Manager or Founder for an update.", tone: "text-red-600" };
  if (client.paymentStage === "awaiting_approval") return { title: "Payment link needs approval", detail: "The team must approve the payment request.", tone: "text-amber-600" };
  if (client.paymentStage === "link_pending") return { title: "Payment link not ready", detail: "Do not ask the client to pay yet. Ask the Manager or Founder to check the payment issue.", tone: "text-red-600" };
  if (client.paymentStage === "link_sent") return { title: "Booking payment due", detail: "The client needs to pay the secure booking link before work can start.", tone: "text-amber-600" };
  if (client.status === "draft") return { title: "Request is being prepared", detail: "Finish the client details and create the fixed-price booking link.", tone: "text-sky-600" };
  if (client.status === "submitted" || client.status === "manager_review") return { title: "Booking received · team checking details", detail: "The project is with management for its next step.", tone: "text-sky-600" };
  if (client.status === "awaiting_assignment") return { title: "Booking paid · developer assignment next", detail: "The team is preparing to assign the website.", tone: "text-emerald-600" };
  if (client.status === "assigned" || client.status === "in_progress") return { title: "Website being built", detail: client.developer ? `Developer: ${client.developer}` : "A developer is working on the website.", tone: "text-sky-600" };
  if (client.status === "internal_review") return { title: "Preview is being checked", detail: "Management reviews the website before the client sees it.", tone: "text-violet-600" };
  if (client.status === "revision_requested") return { title: "Changes are being made", detail: client.developer ? `Developer: ${client.developer}` : "The requested changes are in progress.", tone: "text-sky-600" };
  if (client.status === "ready_for_delivery" && client.paymentStage !== "fully_paid" && client.paymentStage !== "paid") return { title: "Preview ready · final payment due", detail: "The client pays the remaining balance before handover.", tone: "text-amber-600" };
  if (client.status === "ready_for_delivery") return { title: "Paid · handover next", detail: "The team can hand over the approved website.", tone: "text-emerald-600" };
  if (client.status === "delivered" || client.status === "completed") return { title: "Website handed over", detail: "This client project is complete.", tone: "text-emerald-600" };
  if (client.status === "on_hold") return { title: "Project on hold", detail: "Open the project to see the latest note.", tone: "text-amber-600" };
  return { title: STATUS_LABELS[client.status], detail: "Open the project for the latest update.", tone: "text-muted-foreground" };
}

/** Sales: readable price, provider-confirmed payment stage and delivery progress per customer. */
export function ClientTracker({ clients }: { clients: TrackedClient[] }) {
  if (clients.length === 0) {
    return (
      <p className="rounded-2xl border-2 border-dashed p-4 text-sm text-muted-foreground">
        No website leads yet. Create a client lead, choose a design with its fixed price, then send the booking link.
      </p>
    );
  }
  return (
    <ul className="grid gap-2">
      {clients.map((c) => {
        const step = clientTrackStep(c.status, c.paymentStage);
        const update = nextUpdate(c);
        return (
          <li key={c.id}>
            <article className="grid gap-3 rounded-2xl border-2 bg-card p-4 transition hover:border-primary/50">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-base font-extrabold">{c.business}</p>
                  <p className="text-xs text-muted-foreground">{c.reference} · {c.packageName || "Website package"}</p>
                </div>
                <div className="text-right">
                  {c.price != null && <p className="text-lg font-black">{formatPackagePrice(c.price)}</p>}
                  <p className="text-xs text-muted-foreground">Fixed package price</p>
                </div>
              </div>
              <div className="grid gap-1.5">
                <p className={cn("font-extrabold", update.tone)}>{update.title}</p>
                <p className="text-sm text-muted-foreground">{update.detail}</p>
              </div>
              <div className="grid gap-2">
                <div className="grid grid-cols-6 gap-1" aria-label={`Step ${step + 1} of 6`}>
                  {CLIENT_TRACK.map((s, i) => (
                    <span key={s.en} className={cn("h-2 rounded-full", i < step ? "bg-emerald-500" : i === step ? "bg-primary" : "bg-muted")} />
                  ))}
                </div>
                <p className="text-xs text-muted-foreground">{CLIENT_TRACK[step].en}: {STATUS_LABELS[c.status]}</p>
              </div>
              <Link href={c.href} className="inline-flex min-h-11 w-fit items-center rounded-lg px-3 font-bold text-primary hover:bg-primary/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
                Open client and payment status
              </Link>
            </article>
          </li>
        );
      })}
    </ul>
  );
}
