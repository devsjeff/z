import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { isSupabaseConfigured } from "@/lib/env";
import { LoginForm } from "../auth-forms";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const params = await searchParams;
  const next = typeof params.next === "string" ? params.next : undefined;
  const reason = typeof params.reason === "string" ? params.reason : undefined;
  const passwordChanged = params.passwordChanged === "1";
  return (
    <div className="grid gap-6">
      <div className="grid gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Sign in</h1>
        <p className="text-sm text-muted-foreground">
          Use the email address from your team invitation. Account access is created after a manager or founder approves an application. Already applied? Wait for the team to contact you; you do not need to apply again. New to ZEP?{" "}
          <Link href="/careers#open-roles" className="text-primary underline-offset-4 hover:underline">
            Apply for a role
          </Link>
          .
        </p>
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
      <LoginForm next={next} />
    </div>
  );
}
