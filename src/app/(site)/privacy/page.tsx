import type { Metadata } from "next";
import { LegalPage } from "../legal";

export const metadata: Metadata = { title: "Privacy policy", description: "How ZEP Tech Solution collects, uses and protects your information." };

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy policy" updated="16 October 2026">
      <p>
        ZEP Tech Solution (&ldquo;ZEP&rdquo;, &ldquo;we&rdquo;) respects your privacy. This policy explains what information we collect through this website and our client
        portal, why we collect it and how we protect it, in line with India&apos;s Digital Personal Data Protection Act, 2023.
      </p>
      <h2>Information we collect</h2>
      <ul>
        <li>Details you enter in the quote form: name, phone number and email, plus any optional business name, city, the service and design you are interested in, and your message. We use the email you provide for project account setup and updates if you proceed.</li>
        <li>If you apply for a role, the contact, city and education details you provide, plus any optional age, gender, experience or portfolio link. Career applications are visible only to authorised managers and founders.</li>
        <li>Project information you or our team add in the client portal, such as requirements, files, support requests and payment records.</li>
        <li>Basic technical data needed to run the website securely, such as a one-way hashed network address used to prevent spam. We do not use advertising trackers.</li>
      </ul>
      <h2>How we use it</h2>
      <ul>
        <li>To contact you about your enquiry by phone, WhatsApp or email, as you agreed in the form.</li>
        <li>To review your job application and contact you about the role, as you agreed in the application form.</li>
        <li>To plan, build, deliver and support your project, and to send you portal notifications.</li>
        <li>To maintain project billing records where payment is agreed. Payment credentials are handled by the payment provider and are not stored by ZEP.</li>
        <li>To keep the service secure and prevent abuse.</li>
      </ul>
      <h2>Sharing</h2>
      <p>We do not sell your data. We share it only with service providers that help us run the business (cloud infrastructure, database, email and payment partners), under confidentiality, or when required by law.</p>
      <h2>Storage and security</h2>
      <p>Data is stored with reputable cloud providers using encryption in transit, access controls and private file storage. Only staff who need it for your project can see it.</p>
      <h2>Retention</h2>
      <p>Enquiries and job applications that do not proceed are deleted or anonymised after a reasonable period. Project and payment records are kept as long as needed for the service and for legal and tax requirements. You may contact us to request access, correction or deletion of an application.</p>
      <h2>Your rights</h2>
      <p>You can ask to access, correct or delete your personal data, or withdraw consent for marketing contact, at any time by contacting us.</p>
    </LegalPage>
  );
}
