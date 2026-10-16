import type { Metadata } from "next";
import { requireClient } from "@/lib/auth/session";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/page-header";
import { ChangePasswordForm, ProfileForm } from "@/app/(app)/settings/settings-forms";

export const metadata: Metadata = { title: "Account" };

export default async function PortalAccountPage() {
  const user = await requireClient();
  return (
    <div className="mx-auto grid max-w-3xl gap-6">
      <PageHeader title="Account" description={`Signed in as ${user.email}`} />
      <Card>
        <CardHeader>
          <CardTitle>Your details</CardTitle>
          <CardDescription>To change your sign-in email, contact your ZEP manager.</CardDescription>
        </CardHeader>
        <CardContent>
          <ProfileForm fullName={user.fullName} phone={user.phone ?? ""} />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Password</CardTitle>
        </CardHeader>
        <CardContent>
          <ChangePasswordForm />
        </CardContent>
      </Card>
    </div>
  );
}
