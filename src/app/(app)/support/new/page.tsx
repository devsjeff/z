import type { Metadata } from "next";
import { requireCapability } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { developerProjectIds } from "@/lib/queries/projects";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/page-header";
import { readParam } from "@/components/pagination";
import { NewTicketForm } from "@/components/support/ticket-forms";

export const metadata: Metadata = { title: "New support request" };

/** Staff can log a request on a client's behalf (e.g. after a phone call). */
export default async function NewStaffTicketPage({ searchParams }: PageProps<"/support/new">) {
  const user = await requireCapability("support.view");
  const project = readParam((await searchParams).project);
  const supabase = await createClient();
  let query = supabase.from("projects").select("id, reference, title").not("submitted_at", "is", null).order("updated_at", { ascending: false }).limit(300);
  if (user.role === "developer") query = query.in("id", await developerProjectIds(user.id));
  if (user.role === "sales") query = query.eq("sales_agent_id", user.id);
  const { data } = await query;
  const projects = (data ?? []).map((p) => ({ id: p.id, label: `${p.reference} · ${p.title}` }));
  return (
    <div className="mx-auto grid max-w-3xl gap-6">
      <PageHeader back={{ href: "/support", label: "Support desk" }} title="New support request" description="Log a bug, question or change request — for example after a client calls you." />
      <Card>
        <CardContent className="pt-6">
          <NewTicketForm projects={projects} defaultProjectId={project} detailBase="/support" isClient={false} />
        </CardContent>
      </Card>
    </div>
  );
}
