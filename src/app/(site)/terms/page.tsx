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
      <p>Designs shown on this website use fictional sample content. Final websites use your own business details, text and images, which you confirm you have the right to use.</p>
      <h2>Payments</h2>
      <p>Payments are made through secure payment links. Milestones and due dates are listed in your quote and client portal. Work may pause if a payment is overdue.</p>
      <h2>Ownership</h2>
      <p>Once paid in full, you own your website content and design. Third-party software, plugins, fonts and services remain subject to their own licences.</p>
      <h2>Client portal</h2>
      <p>Keep your login private. You are responsible for activity under your account. We may suspend access that is misused.</p>
      <h2>Liability</h2>
      <p>We build with care and fix defects reported within the support period. We are not liable for indirect losses or for outages of third-party services such as hosting providers or payment gateways.</p>
      <h2>Governing law</h2>
      <p>These terms are governed by the laws of India.</p>
    </LegalPage>
  );
}
