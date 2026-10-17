import type { Metadata } from "next";
import { requireCapability } from "@/lib/auth/session";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/page-header";
import { PackageForm } from "../package-form";

export const metadata: Metadata = { title: "New package" };

export default async function NewPackagePage() {
  await requireCapability("packages.manage");
  return (
    <div className="grid max-w-4xl gap-6">
      <PageHeader back={{ href: "/settings/packages", label: "Packages" }} title="New package" />
      <Card>
        <CardContent>
          <PackageForm initial={null} />
        </CardContent>
      </Card>
    </div>
  );
}
