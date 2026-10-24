import type { Metadata } from "next";
import { LegalPage } from "../legal";

export const metadata: Metadata = { title: "Refund & cancellation policy", description: "Refund and cancellation terms for ZEP Tech Solution projects." };

export default function RefundPolicyPage() {
  return (
    <LegalPage title="Refund & cancellation policy" updated="16 October 2026">
      <p>We want you to be happy with your project. This policy explains how cancellations and refunds work. Your written quote may add project-specific terms. Pay only through the secure payment link attached to your approved order or payment request. Requesting a quote does not require payment.</p>
      <h2>Cancelling a project</h2>
      <ul>
        <li>You can cancel at any time by raising a request in your client portal or contacting us.</li>
        <li>Work already completed up to the cancellation date is chargeable.</li>
      </ul>
      <h2>Refunds</h2>
      <ul>
        <li>If you cancel before work starts, the advance is refunded in full minus any payment-gateway charges.</li>
        <li>If you cancel after work starts, we refund the unused part of your payment after deducting completed milestones.</li>
        <li>Purchases you make directly from third-party providers are governed by their terms and refund policies.</li>
        <li>Approved refunds are processed to the original payment method within 7–10 working days.</li>
      </ul>
      <h2>Project-specific terms</h2>
      <p>If a written quote includes agreed payment milestones or cancellation terms, those terms apply to that project. Contact us using the details on the website if you need help with a cancellation or refund request.</p>
    </LegalPage>
  );
}
