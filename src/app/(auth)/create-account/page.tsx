import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, KeyRound, MailCheck, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ForgotPasswordForm } from "../auth-forms";

export const metadata: Metadata = { title: "Create or access a client account" };

export default function CreateClientAccountPage() {
  return (
    <div className="grid gap-6">
      <div className="grid gap-2">
        <h1 className="text-3xl font-black tracking-tight">Create or access your client account</h1>
        <p className="text-sm text-muted-foreground">Client accounts are securely linked to a ZEP project. Use the same email your Sales representative added to your project.</p>
      </div>
      <ol className="grid gap-3">
        {[
          { icon: MailCheck, title: "Use your project email", text: "Your Sales representative adds this exact email to your project, which creates your login. New customers can share it in a free quote request." },
          { icon: KeyRound, title: "First password: your phone number", text: "Sign in with your phone number, digits only (e.g. 9876543210). Then choose your own password in Account; ZEP staff cannot see it." },
          { icon: ShieldCheck, title: "Sign in and follow your project", text: "Use this same email for your login, project status, payment updates, password reset and support." },
        ].map(({ icon: Icon, title, text }, index) => (
          <li key={title} className="flex gap-3 rounded-xl border bg-muted/20 p-3">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-bold text-primary-foreground">{index + 1}</span>
            <Icon className="mt-1 size-5 shrink-0 text-primary" />
            <span className="grid gap-1">
              <span className="font-semibold">{title}</span>
              <span className="text-sm text-muted-foreground">{text}</span>
            </span>
          </li>
        ))}
      </ol>
      <div className="grid gap-2 rounded-xl border bg-muted/30 p-4 text-sm">
        <p className="font-semibold">Already on a ZEP project but missing your setup email?</p>
        <p className="text-muted-foreground">Enter the same client email below. We will send or resend a secure invitation/password link when an active account is set up. Check Inbox and Spam.</p>
      </div>
      <ForgotPasswordForm clientSetup />
      <div className="grid gap-2">
        <Button asChild size="lg" className="w-full">
          <Link href="/login?for=client">
            Client login
            <ArrowRight />
          </Link>
        </Button>
        <Link href="/contact" className="min-h-11 content-center text-center text-sm font-semibold text-primary underline-offset-4 hover:underline">
          Not yet added to a project? Request a free quote and provide the email you want to use.
        </Link>
      </div>
    </div>
  );
}
