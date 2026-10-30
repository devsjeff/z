"use client";

import Link from "next/link";
import { useActionState } from "react";
import { AlertCircle, BriefcaseBusiness, CheckCircle2, KeyRound, MessageCircle, ShieldCheck } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SubmitButton } from "@/components/forms/submit-button";
import {
  requestPasswordResetAction,
  signInAction,
  updatePasswordAction,
  type AuthFormState,
  type LoginHint,
} from "./actions";

function managerWhatsApp(): string | null {
  const digits = (process.env.NEXT_PUBLIC_CONTACT_WHATSAPP ?? "").replace(/\D/g, "");
  if (digits.length < 10) return null;
  const message = "Hi ZEP, I am unable to log in. I tried Forgot password but did not get the email. Please help me.";
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

/** "Still stuck?" — WhatsApp the managing team if configured, otherwise plain words. */
export function LoginHelp() {
  const href = managerWhatsApp();
  return (
    <div className="grid gap-1 rounded-xl border bg-muted/30 p-3 text-center text-sm">
      <p className="font-semibold">Still cannot sign in? · फिर भी लॉग-इन नहीं हो रहा?</p>
      {href ? (
        <a className="mx-auto inline-flex min-h-11 items-center gap-2 rounded-full bg-[#25d366] px-5 font-bold text-[#062b14]" href={href} target="_blank" rel="noopener noreferrer">
          <MessageCircle className="size-5" /> Ask the managing team · मैनेजिंग टीम से पूछें
        </a>
      ) : (
        <p className="text-muted-foreground">Ask your manager or the ZEP team to reset it for you. · अपने मैनेजर या ZEP टीम से पासवर्ड रीसेट करवाएँ।</p>
      )}
    </div>
  );
}

const HINTS: Record<LoginHint, { title: string; hi: string; text: string; actions: ("reset" | "apply" | "wait" | "verify")[] }> = {
  active_account: {
    title: "Wrong password, or you have not set a password yet",
    hi: "पासवर्ड ग़लत है, या आपने अभी पासवर्ड नहीं बनाया।",
    text: "Tap Reset password. We will email you a link to set a new password.",
    actions: ["reset"],
  },
  inactive_account: {
    title: "Your account is switched off",
    hi: "आपका अकाउंट बंद है।",
    text: "Please ask the managing team to switch it on again.",
    actions: [],
  },
  pending_application: {
    title: "You have applied. Please wait for approval.",
    hi: "आपने अप्लाई कर दिया है। मंज़ूरी का इंतज़ार करें।",
    text: "You can sign in after a manager approves you. Then you will get an email to set your password. You do not need to apply again.",
    actions: ["wait"],
  },
  declined_application: {
    title: "Your application was not approved this time",
    hi: "इस बार आपकी अर्ज़ी मंज़ूर नहीं हुई।",
    text: "You can apply again for a role.",
    actions: ["apply"],
  },
  none: {
    title: "No team account for this email",
    hi: "इस ईमेल से कोई टीम अकाउंट नहीं है।",
    text: "Check the email address for typing mistakes. If you have not applied for a role, apply first. You can sign in after approval.",
    actions: ["apply"],
  },
  unknown: {
    title: "We could not sign you in",
    hi: "हम आपको लॉग-इन नहीं कर पाए।",
    text: "Check your email and password. To see whether you are on the team or your application is waiting, verify your email first.",
    actions: ["reset", "apply", "verify"],
  },
};

export function SignInHint({ hint }: { hint: LoginHint }) {
  const h = HINTS[hint];
  return (
    <div role="alert" className="grid gap-3 rounded-2xl border-2 border-amber-400/60 bg-amber-400/10 p-4">
      <p className="flex items-start gap-2 text-base font-extrabold">
        <AlertCircle className="mt-0.5 size-5 shrink-0 text-amber-300" /> {h.title}
      </p>
      <p className="-mt-2 pl-7 text-sm font-semibold" lang="hi">
        {h.hi}
      </p>
      <p className="pl-7 text-sm text-muted-foreground">{h.text}</p>
      <div className="grid gap-2 sm:grid-cols-2">
        {h.actions.includes("reset") && (
          <Link href="/forgot-password" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-primary px-4 text-base font-bold text-primary-foreground">
            <KeyRound className="size-5" /> Reset password · पासवर्ड रीसेट
          </Link>
        )}
        {h.actions.includes("apply") && (
          <Link href="/careers#apply" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border-2 px-4 text-base font-bold">
            <BriefcaseBusiness className="size-5" /> Apply for a job · अप्लाई करें
          </Link>
        )}
        {h.actions.includes("verify") && (
          <Link href="/account-status" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border-2 px-4 text-base font-bold">
            <ShieldCheck className="size-5" /> Verify email to check status
          </Link>
        )}
      </div>
    </div>
  );
}

function FormMessage({ state, forClient = false }: { state: AuthFormState; forClient?: boolean }) {
  if (state.signInFailed && forClient) {
    return (
      <div role="alert" className="grid gap-3 rounded-2xl border-2 border-amber-400/60 bg-amber-400/10 p-4">
        <p className="font-extrabold">We could not sign you in.</p>
        <p className="text-sm text-muted-foreground">Check that you are using the email on your ZEP project. First time? Your password is your phone number, digits only (e.g. 9876543210). Already changed it? Reset your password or ask your sales representative for help.</p>
        <Link href="/forgot-password" className="inline-flex min-h-11 items-center justify-center rounded-xl bg-primary px-4 font-bold text-primary-foreground">Reset password</Link>
      </div>
    );
  }
  if (state.signInFailed) return <SignInHint hint={state.hint ?? "unknown"} />;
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

export function LoginForm({ next, forClient = false }: { next?: string; forClient?: boolean }) {
  const [state, action] = useActionState(signInAction, {});
  return (
    <form action={action} className="grid gap-4">
      <input type="hidden" name="next" value={next ?? ""} />
      <FormMessage state={state} forClient={forClient} />
      <div className="grid gap-2">
        <Label htmlFor="email" className="text-base">Email · ईमेल</Label>
        <Input id="email" name="email" type="email" autoComplete="email" required autoFocus className="h-12 text-base" />
      </div>
      <div className="grid gap-2">
        <div className="flex items-center justify-between gap-2">
          <Label htmlFor="password" className="text-base">Password · पासवर्ड</Label>
          <Link href="/forgot-password" className="text-sm font-bold text-primary underline-offset-4 hover:underline">
            Forgot password? · भूल गए?
          </Link>
        </div>
        <Input id="password" name="password" type="password" autoComplete="current-password" required className="h-12 text-base" />
      </div>
      <SubmitButton size="lg" pendingText="Signing in…" className="h-12 text-base font-bold">
        Sign in · लॉग-इन करें
      </SubmitButton>
      <LoginHelp />
    </form>
  );
}

export function ForgotPasswordForm({ clientSetup = false }: { clientSetup?: boolean } = {}) {
  const [state, action] = useActionState(requestPasswordResetAction, {});
  return (
    <form action={action} className="grid gap-4">
      <FormMessage state={state} />
      <div className="grid gap-2">
        <Label htmlFor="email" className="text-base">{clientSetup ? "Client email · क्लाइंट ईमेल" : "Your email · आपका ईमेल"}</Label>
        <Input id="email" name="email" type="email" autoComplete="email" required autoFocus className="h-12 text-base" />
      </div>
      <SubmitButton size="lg" pendingText="Sending…" className="h-12 text-base font-bold">
        {clientSetup ? "Send setup or reset link" : "Send me the link · लिंक भेजें"}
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
          At least 10 characters, including a letter and a number. Client accounts may use numbers only.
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
