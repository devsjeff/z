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
          Type the email you applied with. If you are approved, we will email you a link to set a new password.
        </p>
        <p className="text-sm text-muted-foreground" lang="hi">
          वही ईमेल लिखें जिससे आपने अप्लाई किया था। अगर आपको मंज़ूरी मिल चुकी है, तो हम नया पासवर्ड बनाने का लिंक ईमेल करेंगे।
        </p>
        <p className="text-xs text-muted-foreground">Nobody — not even the founder — can see your password. · आपका पासवर्ड कोई नहीं देख सकता।</p>
      </div>
      <ForgotPasswordForm />
      <div className="grid gap-2 text-center text-sm">
        <Link href="/login" className="font-bold text-primary underline-offset-4 hover:underline">
          Back to sign in · लॉग-इन पर वापस जाएँ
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
