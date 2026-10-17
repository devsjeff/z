import type { Metadata } from "next";
import Link from "next/link";
import { Package, Plus } from "lucide-react";
import { requireCapability } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { formatMoney } from "@/lib/domain/money";
import { calculatePrice, GST_MODE_LABELS, PACKAGE_MODE_LABELS } from "@/lib/domain/pricing";
import type { ServicePackageRow } from "@/lib/domain/quotes";
import { formatDateTime } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EmptyState, PageHeader } from "@/components/page-header";
import { ToneBadge } from "@/components/status-badges";
import { DbUpdateNotice, isMissingSchema } from "@/components/db-update-notice";

export const metadata: Metadata = { title: "Packages" };

export default async function PackagesPage() {
  await requireCapability("packages.manage");
  const supabase = await createClient();
  const { data, error } = await supabase.from("service_packages").select("*").order("sort_order").order("name");
  const header = (
    <PageHeader
      back={{ href: "/settings", label: "Settings" }}
      title="Packages"
      description="What customers can buy. Prices are in rupees; every quote and online order is priced from these records on the server."
      actions={
        <Button asChild>
          <Link href="/settings/packages/new">
            <Plus /> New package
          </Link>
        </Button>
      }
    />
  );
  if (isMissingSchema(error)) {
    return (
      <div className="grid gap-6">
        {header}
        <DbUpdateNotice feature="Packages" />
      </div>
    );
  }
  const rows = (data ?? []) as ServicePackageRow[];

  return (
    <div className="grid gap-6">
      {header}
      {rows.length === 0 ? (
        <EmptyState
          icon={Package}
          title="No packages yet"
          description="Create your first package. Instant packages can be bought on the website; quote packages are priced by your team."
        />
      ) : (
        <div className="overflow-x-auto rounded-2xl border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Package</TableHead>
                <TableHead>Mode</TableHead>
                <TableHead className="text-right">Base price</TableHead>
                <TableHead className="text-right">Customer pays from</TableHead>
                <TableHead>GST</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Price approved</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((p) => (
                <TableRow key={p.id}>
                  <TableCell>
                    <Link href={`/settings/packages/${p.id}`} className="font-medium text-primary hover:underline">
                      {p.name}
                    </Link>
                    <p className="text-xs text-muted-foreground">
                      /{p.slug} · {p.included_pages} pages · {p.delivery_days} days · {p.addons.length} add-ons
                    </p>
                  </TableCell>
                  <TableCell>
                    {PACKAGE_MODE_LABELS[p.mode]}
                    {p.mode === "instant" && (
                      <p className="text-xs text-muted-foreground">{p.checkout_preapproved ? "Payments pre-approved" : "You approve each order"}</p>
                    )}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{formatMoney(Number(p.base_price))}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatMoney(calculatePrice({ ...p, base_price: Number(p.base_price), extra_page_price: Number(p.extra_page_price) }).total)}
                  </TableCell>
                  <TableCell className="text-sm">
                    {GST_MODE_LABELS[p.gst_mode]}
                    {p.gst_mode !== "none" && ` (${p.gst_rate_bp / 100}%)`}
                  </TableCell>
                  <TableCell>{p.is_active ? <ToneBadge tone="success">Active</ToneBadge> : <ToneBadge tone="muted">Hidden</ToneBadge>}</TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    v{p.price_version} · {formatDateTime(p.price_approved_at)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
