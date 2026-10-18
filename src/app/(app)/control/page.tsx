import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  ClipboardList,
  CreditCard,
  Gauge,
  Settings2,
  ShieldCheck,
  Users,
} from "lucide-react";
import { requireCapability } from "@/lib/auth/session";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/page-header";

export const metadata: Metadata = { title: "Founder control panel" };

const sections = [
  {
    title: "Projects and customers",
    description: "Follow requests from enquiry through assignment, build, review and delivery.",
    icon: ClipboardList,
    links: [
      { href: "/projects", title: "Project pipeline", detail: "See every active request and its current stage." },
      { href: "/leads", title: "Enquiries", detail: "Review new enquiries, owners and follow-ups." },
      { href: "/careers/applications", title: "Career applications", detail: "Review applicants, contact them and track hiring follow-ups." },
      { href: "/quotes", title: "Quotes", detail: "Prepare, send and track customer proposals." },
      { href: "/support", title: "Support desk", detail: "Handle client questions and change requests." },
    ],
  },
  {
    title: "Payments",
    description: "Review money received and items that need a founder decision.",
    icon: CreditCard,
    links: [
      { href: "/payments", title: "Payment ledger", detail: "Inspect payment requests, receipts and events." },
      { href: "/refunds", title: "Refund approvals", detail: "Review and decide pending refund requests." },
      { href: "/payments/concerns", title: "Payment concerns", detail: "Investigate concerns reported by the team." },
    ],
  },
  {
    title: "People and access",
    description: "Manage accounts and check the portal from a teammate’s perspective.",
    icon: Users,
    links: [
      { href: "/team", title: "Team and accounts", detail: "Invite people, update contact details and manage access." },
    ],
    note: "Use the View as menu in the top bar to inspect a staff member’s portal. View as is read-only; choose Exit to return.",
  },
  {
    title: "Business setup",
    description: "Configure agency defaults and the packages offered to customers.",
    icon: Settings2,
    links: [
      { href: "/settings", title: "Business settings", detail: "Update agency details, profile and internal defaults." },
      { href: "/settings/packages", title: "Website packages", detail: "Manage the packages available for new requests." },
    ],
  },
  {
    title: "Reports and records",
    description: "Review performance and see the append-only record of important actions.",
    icon: Gauge,
    links: [
      { href: "/reports", title: "Reports", detail: "Review project, sales, payment and team performance." },
      { href: "/audit", title: "Audit log", detail: "Trace important account and business actions." },
    ],
  },
];

export default async function ControlPage() {
  await requireCapability("settings.manage");

  return (
    <div className="grid gap-6">
      <PageHeader
        title="Founder control panel"
        description="Choose an area below. Each section explains what you can review or manage there."
      />
      <div className="grid gap-4 xl:grid-cols-2">
        {sections.map(({ title, description, icon: Icon, links, note }) => (
          <Card key={title}>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Icon className="size-5 text-primary" aria-hidden="true" />
                {title}
              </CardTitle>
              <CardDescription>{description}</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-2">
              {links.map(({ href, title: linkTitle, detail }) => (
                <Link
                  key={href}
                  href={href}
                  className="group flex items-center justify-between gap-4 rounded-xl border p-3 transition-colors hover:border-primary/40 hover:bg-accent/40 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                >
                  <span className="grid gap-0.5">
                    <span className="font-medium">{linkTitle}</span>
                    <span className="text-sm text-muted-foreground">{detail}</span>
                  </span>
                  <ArrowRight className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                </Link>
              ))}
              {note && (
                <p className="mt-1 flex gap-2 rounded-xl bg-muted/60 p-3 text-sm text-muted-foreground">
                  <ShieldCheck className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                  {note}
                </p>
              )}
            </CardContent>
          </Card>
        ))}
      </div>
      <p className="text-center text-xs text-muted-foreground">
        Founder permissions are checked by the server for every section. Existing payment approvals, account access and audit rules still apply.
      </p>
    </div>
  );
}
