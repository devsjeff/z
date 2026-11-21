import type { Metadata } from "next";
import Link from "next/link";
import { ForgotPasswordForm } from "../auth-forms";

export const metadata: Metadata = { title: "Reset password" };

export default function ForgotPasswordPage() {
  return (
    <div className="grid gap-6">
      <div className="grid gap-2">
        <h1 className="text-3xl font-black tracking-tight">
          Set or reset your password <span className="block text-xl font-bold text-muted-foreground">पासवर्ड बनाएँ या बदलें</span>
        </h1>
        <p className="text-base">
          Enter the email on your ZEP client or team account. Clients must use the exact email their Sales representative added to the project. If an active account matches, we will send or resend a secure setup/reset link. Set a new password from the email and you will be signed in automatically.
        </p>
        <p className="text-sm text-muted-foreground" lang="hi">
          अपने ZEP क्लाइंट या टीम अकाउंट का ईमेल लिखें। क्लाइंट वही ईमेल इस्तेमाल करें जो Sales ने प्रोजेक्ट में जोड़ा है। सक्रिय अकाउंट के लिए सुरक्षित पासवर्ड लिंक भेजा जाएगा।
        </p>
        <p className="text-sm text-muted-foreground">Check Inbox and Spam. No email after 5 minutes? Ask your manager for a login link on WhatsApp. If you are new to ZEP, request a quote and give Sales the email you want to use for your account.</p>
        <p className="text-xs text-muted-foreground">Nobody — not even the founder — can see your password. · आपका पासवर्ड कोई नहीं देख सकता।</p>
      </div>
      <ForgotPasswordForm />
      <div className="grid gap-2 text-center text-sm">
        <Link href="/login" className="font-bold text-primary underline-offset-4 hover:underline">
          Back to sign in · लॉग-इन पर वापस जाएँ
        </Link>
        <Link href="/create-account" className="font-bold text-primary underline-offset-4 hover:underline">
          Client account setup instructions
        </Link>
        <Link href="/account-status" className="font-bold text-primary underline-offset-4 hover:underline">
          Verify your email to check team or application status
        </Link>
        <p className="text-muted-foreground">
          Not approved yet? You can sign in only after approval.{" "}
          <Link href="/careers#apply" className="font-bold text-primary underline-offset-4 hover:underline">
            Apply for a job
          </Link>
        </p>
      </div>
    </div>
  );
}
