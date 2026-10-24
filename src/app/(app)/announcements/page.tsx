import type { Metadata } from "next";
import { Megaphone, Send } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { can } from "@/lib/domain/roles";
import { ANNOUNCEMENT_AUDIENCE_LABELS, type AnnouncementAudience } from "@/lib/domain/workspace";
import { getMyAnnouncements } from "@/lib/queries/workspace";
import { formatDate } from "@/lib/format";
import { Greeting, SectionTitle } from "@/components/workspace/blocks";
import { AnnouncementCard } from "@/components/workspace/announcements";
import { AnnouncementComposer, type PersonOption } from "@/components/workspace/composers";
import { WithdrawAnnouncementButton } from "../tasks/task-controls";

export const metadata: Metadata = { title: "Announcements" };

interface PostedRow {
  id: string;
  title: string;
  audience: AnnouncementAudience;
  important: boolean;
  show_until: string;
  created_at: string;
  withdrawn_at: string | null;
  person: { full_name: string } | null;
  author: { full_name: string } | null;
}

export default async function AnnouncementsPage() {
  const user = await requireUser();
  const canPost = can(user.role, "announcements.post");
  const isFounder = user.role === "founder";
  const supabase = await createClient();
  const [mine, posted, people] = await Promise.all([
    getMyAnnouncements(),
    canPost
      ? supabase
          .from("announcements")
          .select(
            "id, title, audience, important, show_until, created_at, withdrawn_at, person:profiles!announcements_person_id_fkey(full_name), author:profiles!announcements_created_by_fkey(full_name)",
          )
          .order("created_at", { ascending: false })
          .limit(50)
      : Promise.resolve({ data: [] }),
    canPost ? supabase.from("profiles").select("id, full_name, role").eq("is_active", true).order("full_name") : Promise.resolve({ data: [] }),
  ]);
  const postedRows = (posted.data ?? []) as unknown as PostedRow[];
  const unread = mine.filter((a) => !a.read).length;

  return (
    <div className="grid gap-8">
      <Greeting name={user.fullName.split(" ")[0]} title="Announcements" line="News for the team. Tap “Got it” after reading.">
        {canPost && !user.viewedBy && <AnnouncementComposer people={(people.data ?? []) as PersonOption[]} isFounder={isFounder} label="New announcement" />}
      </Greeting>

      <section className="grid gap-4">
        <SectionTitle icon={Megaphone} title="For you" count={unread} />
        {mine.length === 0 ? (
          <p className="rounded-2xl border-2 border-dashed p-5 text-base text-muted-foreground">No announcements right now.</p>
        ) : (
          <div className="grid gap-3">
            {mine.map((a) => (
              <AnnouncementCard key={a.id} item={a} />
            ))}
          </div>
        )}
      </section>

      {canPost && (
        <section className="grid gap-4">
          <SectionTitle icon={Send} title={isFounder ? "All announcements" : "Posted by managers"} hint="Take one down if it is no longer true." />
          {postedRows.length === 0 ? (
            <p className="rounded-2xl border-2 border-dashed p-5 text-base text-muted-foreground">Nothing posted yet.</p>
          ) : (
            <ul className="grid gap-2">
              {postedRows.map((a) => {
                const live = !a.withdrawn_at && a.show_until >= new Date().toISOString().slice(0, 10);
                return (
                  <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 bg-card p-4">
                    <div className="min-w-0">
                      <p className="text-base font-extrabold">
                        {a.important && <span className="mr-2 rounded bg-red-500 px-1.5 py-0.5 text-xs font-black text-white uppercase">Important</span>}
                        {a.title}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        To: {a.audience === "person" ? a.person?.full_name : ANNOUNCEMENT_AUDIENCE_LABELS[a.audience]} · by {a.author?.full_name ?? "—"} · {formatDate(a.created_at)} ·{" "}
                        {a.withdrawn_at ? "taken down" : live ? `showing until ${formatDate(a.show_until)}` : "ended"}
                      </p>
                    </div>
                    {live && !user.viewedBy && <WithdrawAnnouncementButton id={a.id} />}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
