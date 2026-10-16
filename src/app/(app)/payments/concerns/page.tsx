import type { Metadata } from "next";
import { ShieldCheck } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { formatDateTime } from "@/lib/format";
import { isMissingSchema, DbUpdateNotice } from "@/components/db-update-notice";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/page-header";
import { ToneBadge } from "@/components/status-badges";
import { ConcernForm, ConcernStatusControl } from "@/components/payments/concern-form";

export const metadata: Metadata = { title: "Payment concerns" };

interface ConcernRow {
  id: string;
  reference: string;
  message: string;
  status: string;
  founder_note: string | null;
  created_at: string;
  reporter: { full_name: string; role: string } | null;
  project: { reference: string; title: string } | null;
}

const TONE: Record<string, "danger" | "warning" | "success"> = { open: "danger", investigating: "warning", resolved: "success" };

const RULES = [
  "Clients pay only through the official payment link in the portal — never cash, personal UPI IDs or personal bank accounts.",
  "Nobody can mark a payment as paid by hand. Only verified payment-provider events do that.",
  "Payment requests need the founder's approval before a link is created.",
  "A project cannot be delivered or completed until it is paid. Only the founder can override, with a recorded reason.",
  "Every payment, approval, refund and override is written to the founder-only audit log.",
];

export default async function PaymentConcernsPage() {
  const user = await requireUser();
  const founder = user.role === "founder" && !user.viewedBy;

  const rulesCard = (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <ShieldCheck className="size-4 text-primary" /> How ZEP protects payments
        </CardTitle>
      </CardHeader>
      <CardContent>
        <ul className="grid gap-2 text-sm text-muted-foreground">
          {RULES.map((r) => (
            <li key={r} className="flex gap-2">
              <span aria-hidden className="mt-1.5 size-1.5 shrink-0 rounded-full bg-primary" /> {r}
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );

  if (!founder) {
    const supabase = await createClient();
    const { data } = await supabase.from("projects").select("id, reference, title").not("submitted_at", "is", null).order("updated_at", { ascending: false }).limit(200);
    return (
      <div className="mx-auto grid max-w-3xl gap-6">
        <PageHeader title="Report a payment concern" description="Seen something wrong with a payment? Tell the founder privately." />
        <Card>
          <CardHeader>
            <CardTitle>Confidential report</CardTitle>
            <CardDescription>For example: someone asked a client to pay in cash or to a personal account, or a payment looks wrong.</CardDescription>
          </CardHeader>
          <CardContent>
            <ConcernForm projects={(data ?? []).map((p) => ({ id: p.id, label: `${p.reference} · ${p.title}` }))} />
          </CardContent>
        </Card>
        {rulesCard}
      </div>
    );
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("payment_concerns")
    .select("id, reference, message, status, founder_note, created_at, reporter:profiles!payment_concerns_reported_by_fkey(full_name, role), project:projects(reference, title)")
    .order("created_at", { ascending: false })
    .limit(200);
  const rows = (data ?? []) as unknown as ConcernRow[];

  return (
    <div className="grid gap-6">
      <PageHeader title="Payment concerns" description="Confidential reports from clients and staff. Only you can see this page's reports." />
      {error && isMissingSchema(error) ? (
        <DbUpdateNotice feature="Payment concerns" />
      ) : rows.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">No payment concerns have been reported.</CardContent>
        </Card>
      ) : (
        <ul className="grid gap-4">
          {rows.map((c) => (
            <li key={c.id}>
              <Card>
                <CardContent className="grid gap-4 pt-6 lg:grid-cols-[1fr_280px]">
                  <div className="grid gap-2">
                    <div className="flex flex-wrap items-center gap-2 text-sm">
                      <span className="font-mono font-semibold">{c.reference}</span>
                      <ToneBadge tone={TONE[c.status] ?? "warning"}>{c.status}</ToneBadge>
                      <span className="text-muted-foreground">{formatDateTime(c.created_at)}</span>
                    </div>
                    <p className="whitespace-pre-wrap">{c.message}</p>
                    <p className="text-xs text-muted-foreground">
                      From {c.reporter?.full_name ?? "unknown"} ({c.reporter?.role ?? "—"}){c.project && ` · ${c.project.reference} ${c.project.title}`}
                    </p>
                  </div>
                  <ConcernStatusControl id={c.id} status={c.status} note={c.founder_note} />
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      )}
      {rulesCard}
    </div>
  );
}
