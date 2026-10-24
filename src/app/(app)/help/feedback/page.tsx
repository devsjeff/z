import type { Metadata } from "next";
import { MessageSquareHeart } from "lucide-react";
import { requireCapability } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { ROLE_LABELS, isRole } from "@/lib/domain/roles";
import { FEEDBACK_KEYS, FEEDBACK_QUESTIONS } from "@/lib/domain/workspace";
import { formatDateTime } from "@/lib/format";
import { DbUpdateNotice, isMissingSchema } from "@/components/db-update-notice";
import { Greeting, SectionTitle } from "@/components/workspace/blocks";

export const metadata: Metadata = { title: "Dashboard feedback" };

interface Row {
  id: string;
  role: string;
  answers: Record<string, "yes" | "no" | "unsure">;
  missing: string;
  easier: string;
  created_at: string;
  person: { full_name: string } | null;
}

const LABEL = { yes: "Yes", no: "No", unsure: "Not sure" } as const;
const TONE = { yes: "text-emerald-300", no: "text-red-300", unsure: "text-amber-300" } as const;

/** Founder / managers: what the team says about the dashboard. */
export default async function FeedbackListPage() {
  const user = await requireCapability("team.activity");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("app_feedback")
    .select("id, role, answers, missing, easier, created_at, person:profiles!app_feedback_user_id_fkey(full_name)")
    .order("created_at", { ascending: false })
    .limit(200);
  const rows = (data ?? []) as unknown as Row[];
  // How many said "No" to each question: the screens to fix first.
  const noCounts = FEEDBACK_KEYS.map((k) => ({ key: k, no: rows.filter((r) => r.answers?.[k] === "no").length, total: rows.filter((r) => r.answers?.[k]).length }));

  return (
    <div className="grid gap-8">
      <Greeting name={user.fullName.split(" ")[0]} title="Dashboard feedback" line="What the team finds confusing or missing. Fix the questions with the most “No” first." />
      {error && isMissingSchema(error) ? (
        <DbUpdateNotice feature="Dashboard feedback" />
      ) : (
        <>
          <section className="grid gap-3">
            <SectionTitle icon={MessageSquareHeart} title="Answers so far" count={rows.length} />
            <ul className="grid gap-2 sm:grid-cols-2">
              {noCounts.map((c) => (
                <li key={c.key} className="flex items-center justify-between gap-3 rounded-2xl border-2 bg-card p-4">
                  <span className="text-sm font-bold">{FEEDBACK_QUESTIONS[c.key].en}</span>
                  <span className="shrink-0 text-lg font-black tabular-nums">
                    <span className="text-red-300">{c.no}</span>
                    <span className="text-muted-foreground"> No / {c.total}</span>
                  </span>
                </li>
              ))}
            </ul>
          </section>
          <section className="grid gap-3">
            {rows.length === 0 ? (
              <p className="rounded-2xl border-2 border-dashed p-5 text-base text-muted-foreground">No feedback yet. The team can send it from Help → Dashboard feedback.</p>
            ) : (
              <ul className="grid gap-3">
                {rows.map((r) => (
                  <li key={r.id} className="grid gap-2 rounded-2xl border-2 bg-card p-4">
                    <p className="text-base font-extrabold">
                      {r.person?.full_name ?? "—"} <span className="text-sm font-normal text-muted-foreground">· {isRole(r.role) ? ROLE_LABELS[r.role] : r.role} · {formatDateTime(r.created_at)}</span>
                    </p>
                    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
                      {FEEDBACK_KEYS.filter((k) => r.answers?.[k]).map((k) => (
                        <li key={k}>
                          {FEEDBACK_QUESTIONS[k].en} <strong className={TONE[r.answers[k]]}>{LABEL[r.answers[k]]}</strong>
                        </li>
                      ))}
                    </ul>
                    {r.missing && (
                      <p className="text-sm">
                        <strong>Missing:</strong> {r.missing}
                      </p>
                    )}
                    {r.easier && (
                      <p className="text-sm">
                        <strong>Would make work easier:</strong> {r.easier}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}
