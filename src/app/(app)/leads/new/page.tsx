import type { Metadata } from "next";
import { registrationBlockedByUpi } from "@/lib/domain/payout-rules";
import { getMyUpiStatus } from "@/lib/queries/payouts";
import Link from "next/link";
import { redirect } from "next/navigation";
import { requireCapability } from "@/lib/auth/session";
import { can } from "@/lib/domain/roles";
import { createClient } from "@/lib/supabase/server";
import { todayIso } from "@/lib/format";
import { ArrowRight, Rocket } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/page-header";
import { NewLeadForm } from "./new-lead-form";
import { getTemplate } from "@/lib/site-templates/catalog";
import { getDisplayPackages } from "@/lib/queries/display-packages";
import { formatPackagePrice, getTemplatePackage } from "@/lib/domain/website-packages";
import { templateTier } from "@/lib/site-templates/tiers";

export const metadata: Metadata = { title: "Start a website order" };

export default async function NewLeadPage({ searchParams }: PageProps<"/leads/new">) {
  const params = await searchParams;
  const templateParam = params.template;
  const selectedTemplate = getTemplate(typeof templateParam === "string" ? templateParam : null);
  const user = await requireCapability("leads.view");
  const projectIntent = can(user.role, "project.create") && (params.intent === "project" || (user.role === "sales" && Boolean(selectedTemplate)));
  const discussionIntent = params.intent === "discussion" && user.role === "sales";
  const showSalesChoices = user.role === "sales" && !projectIntent && !discussionIntent && !selectedTemplate;
  // Sales register customers on one short page; this form only handles the bigger steps.
  if (showSalesChoices) redirect("/register");
  const needsDesignFirst = user.role === "sales" && projectIntent && !selectedTemplate;
  const manager = can(user.role, "leads.manage");
  // No UPI ID, no registering: the Register page explains what to do.
  if (user.role === "sales") {
    const upi = await getMyUpiStatus(user.id);
    if (upi !== null && registrationBlockedByUpi(user.role, upi)) redirect("/register");
  }
  const templatePackage = selectedTemplate ? getTemplatePackage(templateTier(selectedTemplate)) : null;
  const displayPackages = templatePackage ? await getDisplayPackages() : [];
  const displayPackage = templatePackage ? displayPackages.find((item) => item.slug === templatePackage.slug) : null;
  const initialTemplatePrice = displayPackage?.displayPrice == null ? null : formatPackagePrice(displayPackage.displayPrice);
  const supabase = await createClient();
  const { data: owners } = manager
    ? await supabase.from("profiles").select("id, full_name").eq("is_active", true).in("role", ["sales", "manager", "founder"]).neq("id", user.id).order("full_name")
    : { data: [] };

  return (
    <div className="grid max-w-3xl gap-6">
      <PageHeader
        back={{ href: "/leads", label: user.role === "sales" ? "My customers" : "Customers" }}
        title={needsDesignFirst ? "Choose a website design" : projectIntent ? "Start a website order" : discussionIntent ? "Client wants to discuss" : user.role === "sales" ? "Register customer" : "Add customer"}
        description={
          needsDesignFirst
            ? "Choose the design and fixed price the customer agreed to. You will enter their details after selecting it."
            : projectIntent
            ? "The design is selected. Add the customer’s details, then complete the website brief and attach optional photos or files. The official payment link is created after the brief is submitted."
            : discussionIntent
            ? "Save just their name and number. The manager or founder will contact them; your referral remains linked if they later start a project."
            : user.role === "sales"
            ? "Save someone you are speaking with. Only their name and phone are needed; add the rest later. People you add are credited to you."
            : "For customers who called, messaged or walked in. You are recorded as the person who added it; choose who should follow it up."
        }
      />
      {needsDesignFirst ? (
        <Card className="border-2 border-primary/40 bg-primary/5">
          <CardHeader>
            <Rocket className="size-6 text-primary" />
            <CardTitle>Choose the design before adding the customer</CardTitle>
            <CardDescription>Only start an order after the customer agrees to the fixed package price. No money is collected here; the customer pays through ZEP’s secure payment page.</CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild className="w-full sm:w-auto">
              <Link href="/templates?startProject=1">Browse and choose a design <ArrowRight /></Link>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="pt-6">
            <NewLeadForm
              today={todayIso()}
              owners={(owners ?? []) as { id: string; full_name: string }[]}
              canChooseOwner={manager}
              isSales={user.role === "sales"}
              initialTemplate={selectedTemplate ?? null}
              initialTemplatePackageName={displayPackage?.name ?? templatePackage?.name ?? null}
              initialTemplatePrice={initialTemplatePrice}
              startProjectAfterCreate={projectIntent}
              discussionOnly={discussionIntent}
            />
          </CardContent>
        </Card>
      )}
    </div>
  );
}
