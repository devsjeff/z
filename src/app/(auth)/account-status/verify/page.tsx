import type { Metadata } from "next";
import Link from "next/link";
import { AccountStatusVerifyForm } from "../account-status-form";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Verify your email", robots: { index: false, follow: false } };

export default async function VerifyAccountStatusPage({ searchParams }: PageProps<"/account-status/verify">) {
  const params = await searchParams;
  const token = typeof params.token === "string" && /^[A-Za-z0-9_-]{43}$/.test(params.token) ? params.token : "";
  return (
    <div className="grid gap-6">
      <div className="grid gap-2">
        <p className="text-sm font-bold uppercase tracking-wide text-primary">One-time verification</p>
        <h1 className="text-3xl font-black tracking-tight">Confirm it’s your email</h1>
        <p className="text-base text-muted-foreground">Continue to check your team or application status. This link expires after 15 minutes and can only be used once.</p>
      </div>
      {token ? <AccountStatusVerifyForm token={token} /> : <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-sm">This link is invalid. Request a new verification link.</p>}
      <Link href="/account-status" className="text-center text-sm font-bold text-primary underline-offset-4 hover:underline">Request another link</Link>
    </div>
  );
}
