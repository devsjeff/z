import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Package } from "lucide-react";
import { requireCapability } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import type { ServicePackageRow } from "@/lib/domain/quotes";
import { can } from "@/lib/domain/roles";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState, PageHeader } from "@/components/page-header";
import { readParam } from "@/components/pagination";
import { isoDateFromToday } from "@/lib/format";
import { QuoteForm } from "../quote-form";

export const metadata: Metadata = { title: "New quote" };

const isUuid = (v: string | undefined): v is string => Boolean(v && /^[0-9a-f-]{36}$/.test(v));

export default async function NewQuotePage({ searchParams }: PageProps<"/quotes/new">) {
  const user = await requireCapability("quotes.manage");
  const sp = await searchParams;
  const leadId = readParam(sp.lead);
  const projectId = readParam(sp.project);
  const supabase = await createClient();

  let forLabel: string;
  let back: { href: string; label: string };
  let preselectId: string | null = null;
  if (isUuid(projectId)) {
    const { data } = await supabase.from("projects").select("reference, title").eq("id", projectId).maybeSingle();
    if (!data) notFound();
    forLabel = `${data.title} (${data.reference})`;
    back = { href: `/projects/${projectId}`, label: "Project" };
  } else if (isUuid(leadId)) {
    const { data } = await supabase.from("leads").select("reference, name, business_name, package_id").eq("id", leadId).maybeSingle();
    if (!data) notFound();
    forLabel = `${data.name}${data.business_name ? ` · ${data.business_name}` : ""} (${data.reference})`;
    back = { href: `/leads/${leadId}`, label: "Enquiry" };
    preselectId = data.package_id as string | null;
  } else {
    notFound();
  }

  const { data: pkgData } = await supabase.from("service_packages").select("*").eq("is_active", true).order("sort_order").order("name");
  const packages = (pkgData ?? []) as ServicePackageRow[];
  const preselect = packages.some((p) => p.id === preselectId) ? (preselectId as string) : "";
  const validUntil = isoDateFromToday(14);

  return (
    <div className="grid max-w-5xl gap-6">
      <PageHeader back={back} title="New quote" description={`For ${forLabel}. A manager or the founder approves it before the customer can see it.`} />
      {packages.length === 0 ? (
        <EmptyState
          icon={Package}
          title="No active packages"
          description="Quotes are priced from packages. The founder creates them in Settings → Packages."
          action={
            can(user.role, "packages.manage") ? (
              <Button asChild>
                <Link href="/settings/packages/new">Create a package</Link>
              </Button>
            ) : undefined
          }
        />
      ) : (
        <Card>
          <CardContent>
            <QuoteForm
              packages={packages}
              leadId={isUuid(projectId) ? null : (leadId ?? null)}
              projectId={isUuid(projectId) ? projectId : null}
              initial={{ packageId: preselect, extraPages: 0, addons: [], adjustment: 0, adjustmentReason: "", terms: "", validUntil }}
            />
          </CardContent>
        </Card>
      )}
    </div>
  );
}
