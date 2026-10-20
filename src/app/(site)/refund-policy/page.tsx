import type { Metadata } from "next";
import { LegalPage } from "../legal";

export const metadata: Metadata = { title: "Refund & cancellation policy", description: "Refund and cancellation terms for ZEP Tech Solution projects." };

export default function RefundPolicyPage() {
  return (
    <LegalPage title="Refund & cancellation policy" updated="16 October 2026">
      <p>We want you to be happy with your project. This policy explains how cancellations and refunds work. Your written quote may add project-specific terms.</p>
      <h2>Cancelling a project</h2>
      <ul>
        <li>You can cancel at any time by raising a request in your client portal or contacting us.</li>
        <li>Work already completed up to the cancellation date is chargeable.</li>
      </ul>
      <h2>Refunds</h2>
      <ul>
        <li>If you cancel before work starts, the advance is refunded in full minus any payment-gateway charges.</li>
        <li>If you cancel after work starts, we refund the unused part of your payment after deducting completed milestones.</li>
        <li>Third-party purchases made for you (web address registrations, platform services, paid plugins, stock images) are not refundable once bought.</li>
        <li>Approved refunds are processed to the original payment method within 7–10 working days.</li>
      </ul>
      <h2>Support and maintenance plans</h2>
      <p>Monthly plans can be cancelled before the next billing date. The current month is not refunded.</p>
    </LegalPage>
  );
}
