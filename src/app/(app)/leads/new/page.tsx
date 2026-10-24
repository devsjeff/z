import type { Metadata } from "next";
import Link from "next/link";
import { requireCapability } from "@/lib/auth/session";
import { can } from "@/lib/domain/roles";
import { createClient } from "@/lib/supabase/server";
import { todayIso } from "@/lib/format";
import { ArrowRight, MessageCircle, Phone, Rocket } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
  const discussionIntent = params.intent === "discussion" && user.role === "sales";
  const showSalesChoices = user.role === "sales" && !projectIntent && !discussionIntent && !selectedTemplate;
  const manager = can(user.role, "leads.manage");
  const supabase = await createClient();
  const { data: owners } = manager
    ? await supabase.from("profiles").select("id, full_name").eq("is_active", true).in("role", ["sales", "manager", "founder"]).neq("id", user.id).order("full_name")
    : { data: [] };

  return (
    <div className="grid max-w-3xl gap-6">
      <PageHeader
        back={{ href: "/leads", label: user.role === "sales" ? "Client book" : "Enquiries" }}
        title={projectIntent ? "Create a project lead" : discussionIntent ? "Client wants to discuss" : showSalesChoices ? "Make a lead" : user.role === "sales" ? "Add a contact" : "Add enquiry"}
        description={
          projectIntent
            ? "Add the client’s contact details, then continue to choose a design, complete the brief and attach optional photos or files. Your referral is saved with the request."
            : discussionIntent
            ? "Save just their name and number. The manager or founder will contact them; your referral remains linked if they later start a project."
            : showSalesChoices
            ? "Choose what the client needs. You can save a full website request or ask management to call them."
            : user.role === "sales"
            ? "Save someone you are speaking with. Only their name and phone are needed; add the rest later. People you add are credited to you."
            : "For customers who called, messaged or walked in. You are recorded as the person who added it; choose who should follow it up."
        }
      />
      {showSalesChoices ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <Card className="border-2 border-primary/35 bg-primary/5">
            <CardHeader>
              <Rocket className="size-6 text-primary" />
              <CardTitle>New website project</CardTitle>
              <CardDescription>For a customer ready to plan a website. Add their details, choose a design, then add the brief and optional logo, photos or files.</CardDescription>
            </CardHeader>
            <CardContent>
              <Button asChild className="w-full">
                <Link href="/leads/new?intent=project">Create project lead <ArrowRight /></Link>
              </Button>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <MessageCircle className="size-6 text-primary" />
              <CardTitle>They want to discuss</CardTitle>
              <CardDescription>Only enter their name and phone. A manager or founder will call. Your referral stays attached if it becomes a project.</CardDescription>
            </CardHeader>
            <CardContent>
              <Button asChild variant="outline" className="w-full">
                <Link href="/leads/new?intent=discussion"><Phone /> Ask management to call <ArrowRight /></Link>
              </Button>
            </CardContent>
          </Card>
        </div>
      ) : (
        <Card>
          <CardContent className="pt-6">
            <NewLeadForm
              today={todayIso()}
              owners={(owners ?? []) as { id: string; full_name: string }[]}
              canChooseOwner={manager}
              isSales={user.role === "sales"}
              initialTemplate={selectedTemplate ?? null}
              startProjectAfterCreate={projectIntent}
              discussionOnly={discussionIntent}
            />
          </CardContent>
        </Card>
      )}
    </div>
  );
}
