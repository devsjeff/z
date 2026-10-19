"use client";

import Link from "next/link";
import { useActionState } from "react";
import { AlertCircle, CheckCircle2, MessageCircle } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SubmitButton } from "@/components/forms/submit-button";
import {
  requestPasswordResetAction,
  signInAction,
  updatePasswordAction,
  type AuthFormState,
} from "./actions";

function LoginHelp() {
  const digits = (process.env.NEXT_PUBLIC_CONTACT_WHATSAPP ?? "").replace(/\D/g, "");
  if (digits.length < 10) return null;
  const message = "Hi ZEP, I’m unable to log in to my account. I tried requesting a password reset but did not receive the email. Could you help me?";
  const href = `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
  return <p className="text-center text-sm text-muted-foreground">First time signing in? Use <span className="font-medium">Forgot password?</span> to set your password. If the reset email does not arrive, <a className="inline-flex items-center gap-1 text-primary underline-offset-4 hover:underline" href={href} target="_blank" rel="noopener noreferrer"><MessageCircle className="size-4"/>message the manager on WhatsApp</a>.</p>;
}

function FormMessage({ state }: { state: AuthFormState }) {
  if (state.error) {
    return (
      <Alert variant="destructive" role="alert">
        <AlertCircle />
        <AlertDescription>{state.error}</AlertDescription>
      </Alert>
    );
  }
  if (state.message) {
    return (
      <Alert role="status">
        <CheckCircle2 />
        <AlertDescription>{state.message}</AlertDescription>
      </Alert>
    );
  }
  return null;
}

export function LoginForm({ next }: { next?: string }) {
  const [state, action] = useActionState(signInAction, {});
  return (
    <form action={action} className="grid gap-4">
      <input type="hidden" name="next" value={next ?? ""} />
      <FormMessage state={state} />
      <div className="grid gap-2">
        <Label htmlFor="email">Work email</Label>
        <Input id="email" name="email" type="email" autoComplete="email" required autoFocus />
      </div>
      <div className="grid gap-2">
        <div className="flex items-center justify-between">
          <Label htmlFor="password">Password</Label>
          <Link href="/forgot-password" className="text-sm text-primary underline-offset-4 hover:underline">
            Forgot password?
          </Link>
        </div>
        <Input id="password" name="password" type="password" autoComplete="current-password" required />
      </div>
      <SubmitButton size="lg" pendingText="Signing in…">
        Sign in
      </SubmitButton>
      <LoginHelp />
    </form>
  );
}

export function ForgotPasswordForm() {
  const [state, action] = useActionState(requestPasswordResetAction, {});
  return (
    <form action={action} className="grid gap-4">
      <FormMessage state={state} />
      <div className="grid gap-2">
        <Label htmlFor="email">Work email</Label>
        <Input id="email" name="email" type="email" autoComplete="email" required autoFocus />
      </div>
      <SubmitButton size="lg" pendingText="Sending…">
        Send reset link
      </SubmitButton>
      <LoginHelp />
    </form>
  );
}

export function UpdatePasswordForm() {
  const [state, action] = useActionState(updatePasswordAction, {});
  return (
    <form action={action} className="grid gap-4">
      <FormMessage state={state} />
      <div className="grid gap-2">
        <Label htmlFor="password">New password</Label>
        <Input id="password" name="password" type="password" autoComplete="new-password" required minLength={10} aria-describedby="password-help" />
        <p id="password-help" className="text-xs text-muted-foreground">
          At least 10 characters, including a letter and a number.
        </p>
      </div>
      <div className="grid gap-2">
        <Label htmlFor="confirm">Confirm new password</Label>
        <Input id="confirm" name="confirm" type="password" autoComplete="new-password" required />
      </div>
      <SubmitButton size="lg" pendingText="Saving…">
        Save password
      </SubmitButton>
    </form>
  );
}
