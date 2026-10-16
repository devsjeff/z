import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/env";
import { UpdatePasswordForm } from "../auth-forms";

export const metadata: Metadata = { title: "Choose a password" };

export default async function UpdatePasswordPage() {
  await connection();
  if (!isSupabaseConfigured()) redirect("/login");
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims?.sub) redirect("/login?reason=expired");

  return (
    <div className="grid gap-6">
      <div className="grid gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Choose a password</h1>
        <p className="text-sm text-muted-foreground">Set a new password for {String(data.claims.email ?? "your account")}.</p>
      </div>
      <UpdatePasswordForm />
    </div>
  );
}
