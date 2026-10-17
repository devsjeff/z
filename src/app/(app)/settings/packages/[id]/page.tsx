import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireCapability } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import type { ServicePackageRow } from "@/lib/domain/quotes";
import { formatDateTime } from "@/lib/format";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/page-header";
import { PackageForm } from "../package-form";

export const metadata: Metadata = { title: "Edit package" };

export default async function EditPackagePage({ params }: PageProps<"/settings/packages/[id]">) {
  const { id } = await params;
  await requireCapability("packages.manage");
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const supabase = await createClient();
  const { data } = await supabase.from("service_packages").select("*").eq("id", id).maybeSingle();
  if (!data) notFound();
  const pkg = data as ServicePackageRow;
  const row = { ...pkg, base_price: Number(pkg.base_price), extra_page_price: Number(pkg.extra_page_price) };
  return (
    <div className="grid max-w-4xl gap-6">
      <PageHeader
        back={{ href: "/settings/packages", label: "Packages" }}
        title={pkg.name}
        description={`Price version ${pkg.price_version}, approved ${formatDateTime(pkg.price_approved_at)}. Existing quotes keep the price they were issued with.`}
      />
      <Card>
        <CardContent>
          <PackageForm initial={row} />
        </CardContent>
      </Card>
    </div>
  );
}
