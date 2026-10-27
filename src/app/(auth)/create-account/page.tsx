import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, KeyRound, MailCheck, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Create a client account" };

export default function CreateClientAccountPage() {
  return (
    <div className="grid gap-6">
      <div className="grid gap-2">
        <h1 className="text-3xl font-black tracking-tight">Create your client account</h1>
        <p className="text-sm text-muted-foreground">Client accounts are private and invitation-only, so each account is connected to the right project.</p>
      </div>
      <ol className="grid gap-3">
        {[
          { icon: MailCheck, title: "Share your email with your ZEP sales representative", text: "They add it to your project and send a secure invitation." },
          { icon: KeyRound, title: "Set your own password", text: "Open the invitation email and choose a password. ZEP staff cannot see it." },
          { icon: ShieldCheck, title: "Sign in and follow your project", text: "Use the same email to see your project status, payment updates, previews and support." },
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
      <div className="grid gap-2">
        <Button asChild size="lg" className="w-full">
          <Link href="/login?for=client">
            Client sign in
            <ArrowRight />
          </Link>
        </Button>
        <Link href="/forgot-password" className="min-h-11 content-center text-center text-sm font-semibold text-primary underline-offset-4 hover:underline">
          Forgot or need to reset your password?
        </Link>
      </div>
    </div>
  );
}
