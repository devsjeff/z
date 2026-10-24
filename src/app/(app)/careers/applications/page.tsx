import type { Metadata } from "next";
import Link from "next/link";
import { Mail, MapPin, Phone, Star, MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/page-header";
import { requireRole } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { DeleteApplicationButton } from "./delete-button";
import { ApproveApplicationButton } from "./approve-button";
import { CareerApplicationReviewForm } from "./review-form";
import { whatsappLink } from "@/lib/domain/contact";

export const metadata: Metadata = { title: "Career applications" };
type Application = { id: string; reference: string; role: string; full_name: string; email: string; phone: string; city: string; education: string; age: number | null; gender: string; experience: string; resume_url: string; status: string; is_important: boolean; internal_note: string; created_at: string; approved_user_id?: string | null };
const APPLICATION_ROLES = ["web_developer", "business_development_associate"] as const;
type ApplicationRole = (typeof APPLICATION_ROLES)[number];
const roleName = (role: string) => role === "web_developer" ? "Web Developer" : "Business Development Associate";
const applicationDateTime = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  dateStyle: "medium",
  timeStyle: "short",
});

export default async function CareerApplicationsPage({ searchParams }: PageProps<"/careers/applications">) {
  const actor = await requireRole("manager", "founder");
  const params = await searchParams;
  const requestedRole = typeof params.role === "string" ? params.role : "";
  const roleFilter: ApplicationRole | "" = APPLICATION_ROLES.find((role) => role === requestedRole) ?? "";
  const supabase = await createClient();
  let applicationsQuery = supabase.from("career_applications").select("*").order("created_at", { ascending: false });
  if (roleFilter) applicationsQuery = applicationsQuery.eq("role", roleFilter);
  const { data, error } = await applicationsQuery;
  const rows = (data ?? []) as Application[];
  const roleOptions = [
    { value: "", label: "All roles" },
    { value: "web_developer", label: "Web Developer" },
    { value: "business_development_associate", label: "Business Development Associate" },
  ] as const;
  const selectedRoleLabel = roleFilter ? roleName(roleFilter) : "all roles";
  return <div className="grid gap-6">
    <PageHeader title="Career applications" description="Newest applications appear first. Submission times are shown in India Standard Time (IST). Review applicants, contact them and track next steps." actions={<Button asChild variant="outline"><Link href="/careers" target="_blank">View careers page</Link></Button>}/>
    {error && <p role="alert" className="rounded-xl border border-red-400/30 bg-red-950/30 p-4 text-sm text-red-200">Could not load applications. Check the database migration and access policies.</p>}
    <section className="grid gap-3" aria-label="Filter career applications by role">
      <div className="flex flex-wrap gap-2">
        {roleOptions.map(({ value, label }) => (
          <Link
            key={value || "all"}
            href={value ? `/careers/applications?role=${value}` : "/careers/applications"}
            aria-current={roleFilter === value ? "page" : undefined}
            className={`rounded-full border px-4 py-2 text-sm font-medium transition-colors ${roleFilter === value ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted"}`}
          >
            {label}
          </Link>
        ))}
      </div>
      {!error && rows.length > 0 && <p className="text-xs text-muted-foreground">Showing {rows.length} {selectedRoleLabel} application{rows.length === 1 ? "" : "s"}.</p>}
    </section>
    {!error && rows.length === 0 && <div className="rounded-2xl border border-dashed p-8 text-center"><h2 className="font-semibold">{roleFilter ? `No ${roleName(roleFilter)} applications found` : "No applications yet"}</h2><p className="mt-2 text-sm text-muted-foreground">{roleFilter ? "Try another role or show all applications." : "New applications submitted on the public Careers page will appear here."}</p>{roleFilter && <Link href="/careers/applications" className="mt-3 inline-block text-sm text-primary underline">Show all applications</Link>}</div>}
    <div className="grid gap-4">{rows.map((app) => <article key={app.id} className="grid gap-4 rounded-2xl border bg-card p-5 shadow-sm lg:grid-cols-[1fr_22rem]">
      <div className="grid content-start gap-3">
        <div className="flex flex-wrap items-center gap-2"><h2 className="text-xl font-bold">{app.full_name}</h2><span className="rounded-full bg-muted px-2.5 py-1 text-xs">{roleName(app.role)}</span>{app.is_important && <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-1 text-xs text-amber-700"><Star className="size-3 fill-current"/>Important</span>}<span className="ml-auto font-mono text-xs text-muted-foreground">{app.reference}</span></div>
        <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted-foreground"><a className="inline-flex items-center gap-1.5 hover:text-foreground" href={`mailto:${app.email}`}><Mail className="size-4"/>{app.email}</a><a className="inline-flex items-center gap-1.5 hover:text-foreground" href={`tel:${app.phone.replace(/[^+\d]/g, "")}`}><Phone className="size-4"/>{app.phone}</a>{whatsappLink(app.phone, `Hi ${app.full_name}, we received your application for ${roleName(app.role)} at ZEP Tech Solution. We would like to discuss the next steps.`) && <a className="inline-flex items-center gap-1.5 text-emerald-700 hover:text-emerald-600" href={whatsappLink(app.phone, `Hi ${app.full_name}, we received your application for ${roleName(app.role)} at ZEP Tech Solution. We would like to discuss the next steps.`)!} target="_blank" rel="noopener noreferrer"><MessageCircle className="size-4"/>WhatsApp</a>}<span className="inline-flex items-center gap-1.5"><MapPin className="size-4"/>{app.city}</span></div>
        <p className="text-sm"><strong>Education:</strong> {app.education}{app.age ? ` · Age ${app.age}` : ""}{app.gender ? ` · ${app.gender}` : ""}</p>
        {app.experience && <p className="whitespace-pre-wrap text-sm text-muted-foreground">{app.experience}</p>}{app.resume_url && <a href={app.resume_url} target="_blank" rel="noopener noreferrer" className="text-sm text-primary underline">Open resume / portfolio</a>}
        <p className="text-xs text-muted-foreground">Applied {applicationDateTime.format(new Date(app.created_at))} IST</p>
      </div>
      {actor.viewedBy ? <p className="text-sm text-amber-700">View-as mode is read-only. Stop viewing as this user to manage applications.</p> : <div className="grid content-start gap-3 rounded-xl bg-muted/50 p-4">
        {app.status === "approved" || app.approved_user_id ? <p className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-800">Approved and invited as {roleName(app.role)}. Manage access from Team.</p> : <><ApproveApplicationButton id={app.id} name={app.full_name} role={roleName(app.role)}/><CareerApplicationReviewForm id={app.id} status={app.status} important={app.is_important} note={app.internal_note}/><DeleteApplicationButton id={app.id}/></>}
      </div>}
    </article>)}</div>
  </div>;
}
