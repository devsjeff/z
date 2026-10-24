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
          Enter the email you used to apply. Active team members can request a password link. If you are waiting for approval, wait for the team to contact you; if you have not applied, choose an open role below.
        </p>
        <p className="text-sm text-muted-foreground" lang="hi">
          आवेदन वाला ईमेल लिखें। सक्रिय टीम सदस्य पासवर्ड लिंक माँग सकते हैं। मंज़ूरी का इंतज़ार है तो टीम के संपर्क का इंतज़ार करें; आवेदन नहीं किया है तो नीचे खुले पद चुनें।
        </p>
        <p className="text-xs text-muted-foreground">Nobody — not even the founder — can see your password. · आपका पासवर्ड कोई नहीं देख सकता।</p>
      </div>
      <ForgotPasswordForm />
      <div className="grid gap-2 text-center text-sm">
        <Link href="/login" className="font-bold text-primary underline-offset-4 hover:underline">
          Back to sign in · लॉग-इन पर वापस जाएँ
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
