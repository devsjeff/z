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
  return <p className="text-center text-sm text-muted-foreground">After your team invitation is created, use <span className="font-medium">Forgot password?</span> to set or reset your password. If the reset email does not arrive, <a className="inline-flex items-center gap-1 text-primary underline-offset-4 hover:underline" href={href} target="_blank" rel="noopener noreferrer"><MessageCircle className="size-4"/>message the manager on WhatsApp</a>.</p>;
}

function FormMessage({ state }: { state: AuthFormState }) {
  if (state.error) {
    return (
      <div className="grid gap-3">
        <Alert variant="destructive" role="alert">
          <AlertCircle />
          <AlertDescription>{state.error}</AlertDescription>
        </Alert>
        {state.signInFailed && (
          <div className="grid gap-3 rounded-xl border bg-muted/40 p-4">
            <p className="text-sm text-muted-foreground">
              Applying does not create a login. A manager or founder must approve your application and create your team account first. If you have already applied, you do not need to apply again; wait for the team to contact you. After your invitation arrives, use password reset to set your password. If you already have an account, reset it here if you have forgotten your password.
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="grid content-start gap-2 rounded-lg border bg-background/50 p-3">
                <p className="text-sm font-semibold">Already approved or invited?</p>
                <p className="text-xs text-muted-foreground">Your team account must already exist before you can set or reset its password.</p>
                <Link href="/forgot-password" className="inline-flex min-h-10 items-center justify-center rounded-md border px-4 text-sm font-medium hover:bg-accent">
                  Reset password
                </Link>
              </div>
              <div className="grid content-start gap-2 rounded-lg border bg-background/50 p-3">
                <p className="text-sm font-semibold">Not approved or not on the team yet?</p>
                <p className="text-xs text-muted-foreground">Apply for a role. If you have already applied, wait for the team to contact you.</p>
                <Link href="/careers#open-roles" className="inline-flex min-h-10 items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90">
                  View roles and apply
                </Link>
              </div>
            </div>
          </div>
        )}
      </div>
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
