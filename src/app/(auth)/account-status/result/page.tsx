import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { LoginHelp, SignInHint } from "../../auth-forms";
import { ACCOUNT_STATUS_COOKIE, verifyAccountStatusReceipt } from "@/lib/auth/verified-account-status";

export const metadata: Metadata = { title: "Your ZEP status", robots: { index: false, follow: false } };

export default async function AccountStatusResultPage() {
  const receipt = (await cookies()).get(ACCOUNT_STATUS_COOKIE)?.value;
  const status = verifyAccountStatusReceipt(receipt);
  return (
    <div className="grid gap-5">
      <div className="grid gap-2">
        <p className="text-sm font-bold uppercase tracking-wide text-primary">Email verified</p>
        <h1 className="text-3xl font-black tracking-tight">Your next step</h1>
      </div>
      {status ? (
        <SignInHint hint={status} />
      ) : (
        <div role="alert" className="grid gap-3 rounded-2xl border p-4">
          <p className="font-bold">This status check expired.</p>
          <p className="text-sm text-muted-foreground">For your privacy, request a new verification link and open it within 15 minutes.</p>
          <Link href="/account-status" className="inline-flex min-h-11 items-center justify-center rounded-xl bg-primary px-4 font-bold text-primary-foreground">Check again</Link>
        </div>
      )}
      <LoginHelp />
      <Link href="/login" className="text-center text-sm font-bold text-primary underline-offset-4 hover:underline">Go to sign in</Link>
    </div>
  );
}
