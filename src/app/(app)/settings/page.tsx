import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { can, ROLE_LABELS } from "@/lib/domain/roles";
import { getServerEnv } from "@/lib/env";
import { PRIORITIES, type Priority } from "@/lib/validation/intake";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { DetailRow, PageHeader } from "@/components/page-header";
import { ToneBadge } from "@/components/status-badges";
import { Button } from "@/components/ui/button";
import { BusinessSettingsForm, ChangePasswordForm, PasswordLinkButton, ProfileForm } from "./settings-forms";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const user = await requireUser();
  const isFounder = can(user.role, "settings.manage");
  const supabase = await createClient();
  const { data: settings } = await supabase.from("app_settings").select("key, value");
  // select("*") keeps working before the city/district migration is applied.
  const { data: meRow } = await supabase.from("profiles").select("*").eq("id", user.id).maybeSingle();
  const me = meRow as { city?: string | null; district?: string | null } | null;
  const map = Object.fromEntries((settings ?? []).map((s) => [s.key, s.value]));
  const env = getServerEnv();

  return (
    <div className="grid max-w-3xl gap-6">
      <PageHeader title="Settings" description="Your profile and account security." />
      <Card>
        <CardHeader>
          <CardTitle>Your profile</CardTitle>
          <CardDescription>
            Signed in as {user.email} · {ROLE_LABELS[user.role]}. Your role can only be changed by the founder.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ProfileForm
            fullName={user.fullName}
            phone={user.phone ?? ""}
            city={me?.city ?? ""}
            district={me?.district ?? ""}
            needsArea={user.role === "developer" || user.role === "sales"}
            phoneRequired={user.role !== "founder"}
          />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Password</CardTitle>
          <CardDescription>Change it here, or get a secure link by email if you prefer.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          <ChangePasswordForm />
          <PasswordLinkButton />
        </CardContent>
      </Card>
      {isFounder && (
        <>
          <Card>
            <CardHeader>
              <CardTitle>Business settings</CardTitle>
              <CardDescription>Defaults for new requests, plus internal commission and discount rates.</CardDescription>
            </CardHeader>
            <CardContent>
              <BusinessSettingsForm
                agencyName={typeof map.agency_name === "string" ? map.agency_name : "Our Agency"}
                defaultDeadlineDays={typeof map.default_deadline_days === "number" ? map.default_deadline_days : 21}
                defaultPriority={(PRIORITIES as readonly string[]).includes(map.default_priority) ? (map.default_priority as Priority) : "normal"}
                commissionPercent={Number(map.agent_commission_percent ?? 10) || 0}
                discountPercent={Number(map.direct_discount_percent ?? 10) || 0}
                developerCapacity={Number(map.developer_capacity ?? 2) || 2}
              />
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Packages</CardTitle>
              <CardDescription>Service packages, add-on prices, GST and which packages customers can buy online.</CardDescription>
            </CardHeader>
            <CardContent>
              <Button asChild variant="outline">
                <Link href="/settings/packages">Manage packages</Link>
              </Button>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Integration status</CardTitle>
              <CardDescription>Read-only. Secrets are configured as server environment variables and are never shown here.</CardDescription>
            </CardHeader>
            <CardContent>
              <dl className="grid gap-3">
                <DetailRow label="Payments mode">
                  {env.paymentsMode === "simulated" ? (
                    <ToneBadge tone="warning">Simulated — no real money</ToneBadge>
                  ) : (
                    <ToneBadge tone={env.razorpayEnvironment === "live" ? "success" : "info"}>Razorpay {env.razorpayEnvironment} mode</ToneBadge>
                  )}
                </DetailRow>
                <DetailRow label="Razorpay API keys">{env.razorpayKeyId && env.razorpayKeySecret ? "Configured" : "Not configured"}</DetailRow>
                <DetailRow label="Webhook secret">{env.razorpayWebhookSecret ? "Configured" : "Not configured — webhooks are rejected"}</DetailRow>
                <DetailRow label="Scheduled cleanup">
                  {env.cronSecret ? (env.cleanupAllowDestructive ? "Enabled (deletes eligible drafts)" : "Dry-run only") : "Not configured (CRON_SECRET missing)"}
                </DetailRow>
              </dl>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
