import type { Metadata } from "next";
import { AlertTriangle } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { isSupabaseConfigured } from "@/lib/env";
import { LoginForm } from "../auth-forms";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const params = await searchParams;
  const next = typeof params.next === "string" ? params.next : undefined;
  const reason = typeof params.reason === "string" ? params.reason : undefined;
  return (
    <div className="grid gap-6">
      <div className="grid gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Sign in</h1>
        <p className="text-sm text-muted-foreground">Use the email address your founder invited.</p>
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
          <AlertDescription>That link is invalid or has expired. Sign in, or request a new password reset link.</AlertDescription>
        </Alert>
      )}
      <LoginForm next={next} />
    </div>
  );
}
