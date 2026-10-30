import type { Metadata } from "next";
import { requireClient } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { mustChangePassword } from "@/lib/auth/first-password";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/page-header";
import { ChangePasswordForm, ProfileForm } from "@/app/(app)/settings/settings-forms";

export const metadata: Metadata = { title: "Account" };

export default async function PortalAccountPage() {
  const user = await requireClient();
  const supabase = await createClient();
  const { data: meRow } = await supabase.from("profiles").select("*").eq("id", user.id).maybeSingle();
  const me = meRow as { city?: string | null; district?: string | null } | null;
  const { data: auth } = await supabase.auth.getUser();
  const firstPassword = mustChangePassword(auth.user);
  return (
    <div className="mx-auto grid max-w-3xl gap-6">
      <PageHeader title="Account" description={`Signed in as ${user.email}`} />
      <Card>
        <CardHeader>
          <CardTitle>Your details</CardTitle>
          <CardDescription>To change your sign-in email, contact your ZEP manager.</CardDescription>
        </CardHeader>
        <CardContent>
          <ProfileForm fullName={user.fullName} phone={user.phone ?? ""} city={me?.city ?? ""} district={me?.district ?? ""} />
        </CardContent>
      </Card>
      <Card id="password" className={firstPassword ? "scroll-mt-24 border-amber-500/60 ring-4 ring-amber-500/15" : "scroll-mt-24"}>
        <CardHeader>
          <CardTitle>Password</CardTitle>
          <CardDescription>
            {firstPassword
              ? "Your first password is your phone number. You can keep using it, or choose a new one of at least 10 digits or characters (numbers only is fine). You will sign in again after changing it."
              : "Forgot it later? Use “Forgot password?” on the client sign-in page with your email."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ChangePasswordForm />
        </CardContent>
      </Card>
    </div>
  );
}
