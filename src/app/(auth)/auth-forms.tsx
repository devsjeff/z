"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { cleanLoginEmail, isLoginIssue, loginIssues, type LoginIssue } from "@/lib/auth/login";
import { AlertCircle, BriefcaseBusiness, CheckCircle2, KeyRound, MessageCircle, ShieldCheck } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SubmitButton } from "@/components/forms/submit-button";
import { requestPasswordResetAction, updatePasswordAction, type AuthFormState, type LoginHint } from "./actions";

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
    <div className="bg-muted/30 grid gap-1 rounded-xl border p-3 text-center text-sm">
      <p className="font-semibold">Still cannot sign in? · फिर भी लॉग-इन नहीं हो रहा?</p>
      {href ? (
        <a
          className="mx-auto inline-flex min-h-11 items-center gap-2 rounded-full bg-[#25d366] px-5 font-bold text-[#062b14]"
          href={href}
          target="_blank"
          rel="noopener noreferrer"
        >
          <MessageCircle className="size-5" /> Ask the managing team · मैनेजिंग टीम से पूछें
        </a>
      ) : (
        <p className="text-muted-foreground">
          Ask your manager or the ZEP team to reset it for you. · अपने मैनेजर या ZEP टीम से पासवर्ड रीसेट करवाएँ।
        </p>
      )}
    </div>
  );
}

const HINTS: Record<LoginHint, { title: string; hi: string; text: string; actions: ("reset" | "apply" | "wait" | "verify")[] }> =
  {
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
      <p className="text-muted-foreground pl-7 text-sm">{h.text}</p>
      <div className="grid gap-2 sm:grid-cols-2">
        {h.actions.includes("reset") && (
          <Link
            href="/forgot-password"
            className="bg-primary text-primary-foreground inline-flex min-h-12 items-center justify-center gap-2 rounded-xl px-4 text-base font-bold"
          >
            <KeyRound className="size-5" /> Reset password · पासवर्ड रीसेट
          </Link>
        )}
        {h.actions.includes("apply") && (
          <Link
            href="/careers#apply"
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border-2 px-4 text-base font-bold"
          >
            <BriefcaseBusiness className="size-5" /> Apply for a job · अप्लाई करें
          </Link>
        )}
        {h.actions.includes("verify") && (
          <Link
            href="/account-status"
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border-2 px-4 text-base font-bold"
          >
            <ShieldCheck className="size-5" /> Verify email to check status
          </Link>
        )}
      </div>
    </div>
  );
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

export function LoginForm({
  next,
  forClient = false,
  initialIssue,
}: {
  next?: string;
  forClient?: boolean;
  initialIssue?: LoginIssue;
}) {
  const [issue, setIssue] = useState(initialIssue);
  const [pending, setPending] = useState(false);
  const [show, setShow] = useState(false);
  const [extraSpace, setExtraSpace] = useState(false);
  const sending = useRef(false);
  const passwordField = useRef<HTMLInputElement>(null);
  const message = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (issue) message.current?.focus();
  }, [issue]);

  useEffect(() => {
    function restore() {
      sending.current = false;
      setPending(false);
      setShow(false);
    }
    window.addEventListener("pageshow", restore);
    return () => window.removeEventListener("pageshow", restore);
  }, []);

  function checkSpacing(value: string) {
    setExtraSpace(/^[\s\u200b]|[\s\u200b]$/u.test(value));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending.current) return;
    // Read the real fields at submit time, including password-manager autofill.
    const form = event.currentTarget;
    const fields = new FormData(form);
    const email = cleanLoginEmail(String(fields.get("email") ?? ""));
    const password = String(fields.get("password") ?? "");
    checkSpacing(password);
    if (!email || !password) {
      setIssue(!email ? "email" : "password");
      return;
    }
    sending.current = true;
    setPending(true);
    setIssue(undefined);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 25000);
    try {
      const response = await fetch(form.action, {
        method: "POST",
        body: new URLSearchParams({ email, password, next: next ?? "", for: forClient ? "client" : "team" }),
        credentials: "same-origin",
        headers: { Accept: "application/json" },
        redirect: "error",
        signal: controller.signal,
      });
      if (response.status === 403) setIssue("expired");
      else if (response.status === 429) setIssue("limited");
      else {
        const result = await response.json();
        if (
          response.ok &&
          typeof result.path === "string" &&
          (result.path.startsWith("/auth/sign-in?") || result.path === "/forgot-password")
        ) {
          setShow(false);
          if (passwordField.current) passwordField.current.value = "";
          window.location.replace(result.path);
          return;
        }
        setIssue(isLoginIssue(result.issue) ? result.issue : "unavailable");
      }
    } catch {
      setIssue("unavailable");
    } finally {
      clearTimeout(timeout);
    }
    sending.current = false;
    setPending(false);
  }

  return (
    <form action="/auth/sign-in" method="post" autoComplete="on" noValidate onSubmit={submit} className="grid gap-4">
      <input type="hidden" name="next" value={next ?? ""} />
      <input type="hidden" name="for" value={forClient ? "client" : "team"} />
      <div className="grid gap-2">
        <Label htmlFor="email" className="text-base">
          Email · ईमेल
        </Label>
        <Input
          id="email"
          name="email"
          type="email"
          inputMode="email"
          autoComplete="username"
          autoCorrect="off"
          autoCapitalize="none"
          spellCheck={false}
          enterKeyHint="next"
          required
          className="h-12 text-base"
          onBlur={(e) => {
            e.currentTarget.value = cleanLoginEmail(e.currentTarget.value);
          }}
        />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="password" className="text-base">
          Password · पासवर्ड
        </Label>
        <div className="relative">
          <Input
            ref={passwordField}
            id="password"
            name="password"
            type={show ? "text" : "password"}
            autoComplete="current-password"
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            required
            enterKeyHint="go"
            className="h-12 pr-16 text-base"
            onInput={(e) => checkSpacing(e.currentTarget.value)}
          />
          <button
            type="button"
            className="text-primary absolute inset-y-0 right-0 min-w-14 rounded-lg px-3 text-sm font-semibold"
            aria-controls="password"
            aria-pressed={show}
            onClick={() => setShow(!show)}
          >
            {show ? "Hide" : "Show"}
          </button>
        </div>
        {extraSpace && (
          <div className="text-sm" role="status">
            Your password starts or ends with a space. Keep it if it belongs there.{" "}
            <button
              type="button"
              className="font-bold underline"
              onClick={() => {
                const field = passwordField.current;
                if (field) {
                  field.value = field.value.replace(/^[\s\u200b]+|[\s\u200b]+$/gu, "");
                  checkSpacing(field.value);
                  field.focus();
                }
              }}
            >
              Remove extra spaces
            </button>
          </div>
        )}
      </div>
      {issue && (
        <div
          ref={message}
          tabIndex={-1}
          role="alert"
          className="border-destructive/50 bg-destructive/5 rounded-xl border p-3 text-sm"
        >
          {loginIssues[issue]}
          {issue === "credentials" && (
            <p className="mt-1" lang="hi">
              अपना ईमेल और पासवर्ड जाँचें।
            </p>
          )}
        </div>
      )}
      <Button type="submit" size="lg" disabled={pending} aria-busy={pending} className="h-12 text-base font-bold">
        {pending ? "Signing in…" : "Sign in · लॉग-इन करें"}
      </Button>
      <a
        href="/forgot-password"
        className="text-primary inline-flex min-h-11 items-center justify-center text-center text-sm font-bold hover:underline"
      >
        Forgot password? · Set up or reset
      </a>
      {issue === "credentials" && (
        <a href="/account-status" className="text-center text-sm font-medium underline">
          Verify email to check account status
        </a>
      )}
      <LoginHelp />
    </form>
  );
}

export function ForgotPasswordForm({ clientSetup = false }: { clientSetup?: boolean } = {}) {
  const [state, action] = useActionState(requestPasswordResetAction, {});
  return (
    <form action={action} noValidate className="grid gap-4">
      <FormMessage state={state} />
      <div className="grid gap-2">
        <Label htmlFor="email" className="text-base">
          {clientSetup ? "Client email · क्लाइंट ईमेल" : "Your email · आपका ईमेल"}
        </Label>
        <Input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          required
          className="h-12 text-base"
        />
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
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="new-password"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          required
          minLength={10}
          aria-describedby="password-help"
        />
        <p id="password-help" className="text-muted-foreground text-xs">
          At least 10 characters, including a letter and a number.
        </p>
      </div>
      <div className="grid gap-2">
        <Label htmlFor="confirm">Confirm new password</Label>
        <Input
          id="confirm"
          name="confirm"
          type="password"
          autoComplete="new-password"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          required
        />
      </div>
      <SubmitButton size="lg" pendingText="Saving…">
        Save password
      </SubmitButton>
    </form>
  );
}
