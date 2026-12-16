import type { Metadata } from "next";
import { DEFAULT_PAYOUT_SETTINGS, settingNumber } from "@/lib/domain/payout-rules";
import { PayoutRulesList } from "@/components/earnings/upi-required";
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
import { UpiForm } from "@/components/earnings/upi-form";
import { isMissingSchema } from "@/components/db-update-notice";
import { DESTINATION_STATUS_LABELS, destinationTone, type DestinationStatus } from "@/lib/domain/upi";
import { formatDateTime } from "@/lib/format";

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
  // Already loaded above: the payout rules shown next to the UPI form use the founder's real settings.
  const payoutSettings = {
    holdDays: settingNumber(map.payout_hold_days, DEFAULT_PAYOUT_SETTINGS.holdDays),
    minAmount: settingNumber(map.payout_min_amount, DEFAULT_PAYOUT_SETTINGS.minAmount),
    coolingHours: settingNumber(map.payout_upi_cooling_hours, DEFAULT_PAYOUT_SETTINGS.coolingHours),
  };
  // Own payout destination (RLS: only the owner and the founder can read it).
  const { data: payoutRow, error: payoutError } = await supabase
    .from("payout_accounts")
    .select("upi_id, account_name, status, status_note, updated_at, cooling_off_until, verified_at")
    .eq("profile_id", user.id)
    .maybeSingle();
  const payout = payoutRow as {
    upi_id: string | null;
    account_name: string | null;
    status: Exclude<DestinationStatus, "missing">;
    status_note: string | null;
    updated_at: string;
    cooling_off_until: string | null;
    verified_at: string | null;
  } | null;
  const destStatus: DestinationStatus = payout?.upi_id ? payout.status : "missing";
  const cooling = payout?.cooling_off_until && new Date(payout.cooling_off_until) > new Date() ? payout.cooling_off_until : null;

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
      {!isMissingSchema(payoutError) && (
        <Card id="payout-details">
          <CardHeader>
            <CardTitle className="flex flex-wrap items-center gap-2">
              Payout details (UPI)
              <ToneBadge tone={destinationTone(destStatus)}>{DESTINATION_STATUS_LABELS[destStatus]}</ToneBadge>
            </CardTitle>
            <CardDescription>
              Your commission and project shares are sent to this UPI ID. Only you and the founder can see it. Until it is added and
              verified, your earnings stay safely recorded as owed to you in the company account.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4">
            {payout?.upi_id && (
              <dl className="grid gap-2">
                <DetailRow label="Current UPI ID">
                  <span className="font-mono">{payout.upi_id}</span>
                </DetailRow>
                <DetailRow label="Last updated">{formatDateTime(payout.updated_at)}</DetailRow>
                <DetailRow label="Payout eligibility">
                  {destStatus === "verified" && !cooling
                    ? "Eligible"
                    : cooling
                      ? `Held — recently changed, eligible after ${formatDateTime(cooling)} if verified`
                      : "Held — waiting for verification by the founder"}
                </DetailRow>
                {payout.status_note && destStatus === "rejected" && <DetailRow label="Reason">{payout.status_note}</DetailRow>}
              </dl>
            )}
            <UpiForm current={payout?.upi_id ? { upi: payout.upi_id, name: payout.account_name ?? "" } : null} />
            <details className="group rounded-xl border p-4" open={!payout?.upi_id}>
              <summary className="cursor-pointer list-none text-sm font-semibold marker:hidden">How you get paid · आपको पैसा कैसे मिलता है</summary>
              <div className="mt-3">
                <PayoutRulesList role={user.role} settings={payoutSettings} />
              </div>
            </details>
          </CardContent>
        </Card>
      )}
      {isFounder && (
        <>
          <Card>
            <CardHeader>
              <CardTitle>Business settings</CardTitle>
              <CardDescription>Business defaults, direct-customer discounts and legacy Sales commission settings. New projects use the fixed role split shown in Staff payouts.</CardDescription>
            </CardHeader>
            <CardContent>
              <BusinessSettingsForm
                agencyName={typeof map.agency_name === "string" ? map.agency_name : "Our Agency"}
                defaultDeadlineDays={typeof map.default_deadline_days === "number" ? map.default_deadline_days : 21}
                defaultPriority={(PRIORITIES as readonly string[]).includes(map.default_priority) ? (map.default_priority as Priority) : "normal"}
                commissionPercent={Number(map.agent_commission_percent ?? 30) || 0}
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
