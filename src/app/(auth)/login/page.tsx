import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle, KeyRound } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { isSupabaseConfigured } from "@/lib/env";
import { LoginForm } from "../auth-forms";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const params = await searchParams;
  const next = typeof params.next === "string" ? params.next : undefined;
  const forClient = params.for === "client";
  const reason = typeof params.reason === "string" ? params.reason : undefined;
  const passwordChanged = params.passwordChanged === "1";
  return (
    <div className="grid gap-6">
      <div className="grid gap-3">
        <h1 className="text-3xl font-black tracking-tight">
          {forClient ? "Client sign in" : "Sign in"} <span className="text-xl font-bold text-muted-foreground">· लॉग-इन</span>
        </h1>
        {forClient ? (
          <div className="grid gap-2 rounded-2xl border bg-muted/30 p-3 text-sm">
            <p>Use the exact email your ZEP Sales representative added to your project.</p>
            <p className="flex items-start gap-2 rounded-xl border border-primary/30 bg-primary/5 p-2.5 font-medium">
              <KeyRound className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
              <span>
                First time? Your password is your phone number, digits only (e.g. 9876543210, without +91 or 0). Change it after you sign in.
                <span lang="hi" className="mt-0.5 block font-normal text-muted-foreground">पहली बार? पासवर्ड आपका फ़ोन नंबर है (सिर्फ़ अंक, जैसे 9876543210)। लॉग-इन के बाद इसे बदलें।</span>
              </span>
            </p>
            <p className="text-muted-foreground">Forgot your password, or already changed it? Use &ldquo;Forgot password?&rdquo; below with the same email, then check Inbox and Spam.</p>
            <Link href="/create-account" className="font-bold text-primary underline-offset-4 hover:underline">Create or set up a client account</Link>
          </div>
        ) : (
          <>
            <ol className="grid gap-2 rounded-2xl border bg-muted/30 p-3 text-sm" aria-label="How to get access">
              {[
                ["Apply for a job", "जॉब के लिए अप्लाई करें"],
                ["Wait for approval", "मंज़ूरी का इंतज़ार करें"],
                ["Set your password from the email, then sign in", "ईमेल से पासवर्ड बनाएँ, फिर लॉग-इन करें"],
              ].map(([en, hi], i) => (
                <li key={en} className="flex items-start gap-3">
                  <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-black text-primary-foreground">{i + 1}</span>
                  <span>
                    <span className="block font-bold">{en}</span>
                    <span className="block text-muted-foreground" lang="hi">{hi}</span>
                  </span>
                </li>
              ))}
            </ol>
            <p className="text-sm">
              Not applied yet?{" "}
              <Link href="/careers#apply" className="font-bold text-primary underline-offset-4 hover:underline">Apply here · यहाँ अप्लाई करें</Link>
            </p>
          </>
        )}
      </div>
      {!isSupabaseConfigured() && (
        <Alert>
          <AlertTriangle />
          <AlertTitle>Setup required</AlertTitle>
          <AlertDescription>
            Supabase environment variables are missing, so sign-in is disabled. Follow the README setup steps.
          </AlertDescription>
        </Alert>
      )}
      {reason === "expired" && (
        <Alert>
          <AlertTriangle />
          <AlertDescription>
            That link has expired or was already used. Links work once and for 1 hour. Use &ldquo;Forgot password?&rdquo; to get a new one, or ask your manager to resend
            your invitation.
          </AlertDescription>
        </Alert>
      )}
      {reason === "invalid" && (
        <Alert>
          <AlertTriangle />
          <AlertDescription>That link is not valid. Open the newest email we sent you, or use &ldquo;Forgot password?&rdquo; to get a fresh link.</AlertDescription>
        </Alert>
      )}
      {passwordChanged && <Alert><AlertDescription>Your password was changed and you were signed out on all devices. Sign in again with your new password.</AlertDescription></Alert>}
      <LoginForm next={next ?? (forClient ? "/portal" : undefined)} forClient={forClient} />
    </div>
  );
}
