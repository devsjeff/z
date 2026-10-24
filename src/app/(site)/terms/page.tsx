import type { Metadata } from "next";
import { LegalPage } from "../legal";

export const metadata: Metadata = { title: "Terms & conditions", description: "Terms for using the ZEP Tech Solution website and services." };

export default function TermsPage() {
  return (
    <LegalPage title="Terms & conditions" updated="16 October 2026">
      <p>By using this website or engaging ZEP Tech Solution (&ldquo;ZEP&rdquo;) for a project you agree to these terms. Project-specific terms in your written quote take priority.</p>
      <h2>Quotes and scope</h2>
      <ul>
        <li>Every project starts with a written quote describing the scope, timeline and price in Indian rupees.</li>
        <li>Work outside the agreed scope is quoted separately before it starts.</li>
        <li>Timelines depend on receiving content, approvals and payments on time.</li>
      </ul>
      <h2>Sample designs</h2>
      <p>Designs shown on this website are visual samples and use fictional content. They do not promise working shop, booking, customer-account or payment features. The written quote defines the pages and functionality included in a project. You confirm that you have the right to use any business details, text and images you provide.</p>
      <h2>Payments</h2>
      <p>For eligible projects, secure payment links are provided with the order or written quote after any required review. Work starts after the booking payment is confirmed. Final payment is due after preview approval and before handover. Payment status changes only after confirmation from the payment provider. Sending a free enquiry does not create an order or charge you. Work may pause if an agreed payment is overdue.</p>
      <h2>Ownership</h2>
      <p>Once paid in full, you own your website content and design. Third-party software, plugins, fonts and services remain subject to their own licences.</p>
      <h2>Client portal</h2>
      <p>Keep your login private. You are responsible for activity under your account. We may suspend access that is misused.</p>
      <h2>Liability</h2>
      <p>We build with care and fix defects reported within any support period stated in the written quote. We are not liable for indirect losses or outages of third-party services used by the client.</p>
      <h2>Governing law</h2>
      <p>These terms are governed by the laws of India.</p>
    </LegalPage>
  );
}
