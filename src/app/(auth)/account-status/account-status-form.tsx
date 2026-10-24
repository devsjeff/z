"use client";

import { useActionState } from "react";
import { AlertCircle, CheckCircle2, MailCheck } from "lucide-react";
import { requestAccountStatusAction, verifyAccountStatusAction, type AuthFormState } from "../actions";
import { SubmitButton } from "@/components/forms/submit-button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

function Message({ state }: { state: AuthFormState }) {
  if (state.error) {
    return <p role="alert" className="flex gap-2 rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-sm"><AlertCircle className="size-5 shrink-0" />{state.error}</p>;
  }
  if (state.message) {
    return <p role="status" className="flex gap-2 rounded-xl border border-primary/30 bg-primary/10 p-3 text-sm"><CheckCircle2 className="size-5 shrink-0" />{state.message}</p>;
  }
  return null;
}

export function AccountStatusRequestForm() {
  const [state, action] = useActionState(requestAccountStatusAction, {});
  return (
    <form action={action} className="grid gap-4">
      <Message state={state} />
      <div className="grid gap-2">
        <Label htmlFor="account-status-email">Email address · ईमेल</Label>
        <Input id="account-status-email" name="email" type="email" autoComplete="email" required maxLength={254} autoFocus className="h-12" />
      </div>
      <SubmitButton size="lg" pendingText="Sending link…" className="h-12 font-bold">
        <MailCheck className="size-5" /> Send verification link
      </SubmitButton>
    </form>
  );
}

export function AccountStatusVerifyForm({ token }: { token: string }) {
  const [state, action] = useActionState(verifyAccountStatusAction, {});
  return (
    <form action={action} className="grid gap-4">
      <Message state={state} />
      <input type="hidden" name="token" value={token} />
      <SubmitButton size="lg" pendingText="Verifying…" className="h-12 font-bold">
        <MailCheck className="size-5" /> Verify email and continue
      </SubmitButton>
    </form>
  );
}
