import type { Metadata } from "next";
import Link from "next/link";
import { AccountStatusRequestForm } from "./account-status-form";

export const metadata: Metadata = { title: "Check team or application status", robots: { index: false, follow: false } };

export default function AccountStatusPage() {
  return (
    <div className="grid gap-6">
      <div className="grid gap-2">
        <p className="text-sm font-bold uppercase tracking-wide text-primary">Secure email check</p>
        <h1 className="text-3xl font-black tracking-tight">Check your ZEP status</h1>
        <p className="text-base text-muted-foreground">Enter the email you used to apply or the email on your team account. We will send a one-time link before showing any account or application details.</p>
      </div>
      <AccountStatusRequestForm />
      <p className="text-xs text-muted-foreground">The link expires after 15 minutes and works once. For privacy, the confirmation message is the same for every email address.</p>
      <div className="grid gap-2 text-center text-sm">
        <Link href="/login" className="font-bold text-primary underline-offset-4 hover:underline">Back to sign in</Link>
        <Link href="/careers#apply" className="font-bold underline-offset-4 hover:underline">Apply for an open role</Link>
      </div>
    </div>
  );
}
