import type { Metadata } from "next";
import { requireCapability } from "@/lib/auth/session";
import { can } from "@/lib/domain/roles";
import { createClient } from "@/lib/supabase/server";
import { todayIso } from "@/lib/format";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/page-header";
import { NewLeadForm } from "./new-lead-form";
import { getTemplate } from "@/lib/site-templates/catalog";

export const metadata: Metadata = { title: "Add client" };

export default async function NewLeadPage({ searchParams }: PageProps<"/leads/new">) {
  const params = await searchParams;
  const templateParam = params.template;
  const selectedTemplate = getTemplate(typeof templateParam === "string" ? templateParam : null);
  const user = await requireCapability("leads.view");
  const projectIntent = params.intent === "project" && can(user.role, "project.create");
  const manager = can(user.role, "leads.manage");
  const supabase = await createClient();
  const { data: owners } = manager
    ? await supabase.from("profiles").select("id, full_name").eq("is_active", true).in("role", ["sales", "manager", "founder"]).neq("id", user.id).order("full_name")
    : { data: [] };

  return (
    <div className="grid max-w-3xl gap-6">
      <PageHeader
        back={{ href: "/leads", label: user.role === "sales" ? "Client book" : "Enquiries" }}
        title={projectIntent ? "Create a project lead" : user.role === "sales" ? "Add a contact" : "Add enquiry"}
        description={
          projectIntent
            ? "Save the client and referral, then continue into the full project brief to choose pages, set the price for review, and attach optional files."
            : user.role === "sales"
            ? "Save someone you are speaking with. Only their name and phone are needed; add the rest later. People you add are credited to you."
            : "For customers who called, messaged or walked in. You are recorded as the person who added it; choose who should follow it up."
        }
      />
      <Card>
        <CardContent className="pt-6">
          <NewLeadForm today={todayIso()} owners={(owners ?? []) as { id: string; full_name: string }[]} canChooseOwner={manager} isSales={user.role === "sales"} initialTemplate={selectedTemplate ?? null} startProjectAfterCreate={projectIntent} />
        </CardContent>
      </Card>
    </div>
  );
}
