import type { Metadata } from "next";
import Link from "next/link";
import { ForgotPasswordForm } from "../auth-forms";

export const metadata: Metadata = { title: "Reset password" };

export default function ForgotPasswordPage() {
  return (
    <div className="grid gap-6">
      <div className="grid gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Reset your password</h1>
        <p className="text-sm text-muted-foreground">
          We will email you a secure link to choose a new password. Nobody — not even the founder — can see your current password.
        </p>
      </div>
      <ForgotPasswordForm />
      <Link href="/login" className="text-center text-sm text-primary underline-offset-4 hover:underline">
        Back to sign in
      </Link>
    </div>
  );
}
