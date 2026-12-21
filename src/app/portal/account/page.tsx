import type { Metadata } from "next";
import { requireClient } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/page-header";
import { ChangePasswordForm, ProfileForm } from "@/app/(app)/settings/settings-forms";

export const metadata: Metadata = { title: "Account" };

export default async function PortalAccountPage() {
  const user = await requireClient();
  const supabase = await createClient();
  const { data: meRow } = await supabase.from("profiles").select("*").eq("id", user.id).maybeSingle();
  const me = meRow as { city?: string | null; district?: string | null } | null;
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
      <Card id="password" className="scroll-mt-24">
        <CardHeader>
          <CardTitle>Password</CardTitle>
          <CardDescription>
            Use Forgot password on the sign-in page to request a new link by email.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ChangePasswordForm />
        </CardContent>
      </Card>
    </div>
  );
}
