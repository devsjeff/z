import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { requireCapability } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import type { ServicePackageRow } from "@/lib/domain/quotes";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/page-header";
import { isoDateFromToday } from "@/lib/format";
import { QuoteForm } from "../../quote-form";

export const metadata: Metadata = { title: "Revise quote" };

export default async function ReviseQuotePage({ params }: PageProps<"/quotes/[id]/revise">) {
  const { id } = await params;
  await requireCapability("quotes.manage");
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const supabase = await createClient();
  const { data: quote } = await supabase.from("quotes").select("id, reference, status, current_version").eq("id", id).maybeSingle();
  if (!quote) notFound();
  if (!["draft", "approved", "sent", "declined"].includes(quote.status)) redirect(`/quotes/${id}`);
  const [{ data: version }, { data: pkgData }] = await Promise.all([
    supabase.from("quote_versions").select("*").eq("quote_id", id).eq("version", quote.current_version).maybeSingle(),
    supabase.from("service_packages").select("*").eq("is_active", true).order("sort_order").order("name"),
  ]);
  if (!version) notFound();
  const packages = (pkgData ?? []) as ServicePackageRow[];
  const today = isoDateFromToday(0);
  const fallbackValid = isoDateFromToday(14);

  return (
    <div className="grid max-w-5xl gap-6">
      <PageHeader
        back={{ href: `/quotes/${id}`, label: quote.reference }}
        title={`Revise ${quote.reference}`}
        description={`Saves version ${quote.current_version + 1}. It needs approval again, and any link already sent stops working.`}
      />
      <Card>
        <CardContent>
          <QuoteForm
            packages={packages}
            quoteId={id}
            initial={{
              packageId: packages.some((p) => p.id === version.package_id) ? version.package_id : "",
              extraPages: version.extra_pages,
              addons: version.addon_codes ?? [],
              adjustment: Number(version.adjustment),
              adjustmentReason: version.adjustment_reason ?? "",
              terms: version.terms ?? "",
              validUntil: version.valid_until >= today ? version.valid_until : fallbackValid,
            }}
          />
        </CardContent>
      </Card>
    </div>
  );
}
