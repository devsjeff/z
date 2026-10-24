import type { Metadata } from "next";
import Link from "next/link";
import { Activity, UserX } from "lucide-react";
import { requireCapability } from "@/lib/auth/session";
import { getTeamActivity } from "@/lib/queries/workspace";
import { Greeting, PeopleSearch, SectionTitle } from "@/components/workspace/blocks";
import { QuietStaffList } from "@/components/workspace/team-activity";

export const metadata: Metadata = { title: "Who is active" };

/** Founder / managers: who has not used the app for a while, with one-tap contact. */
export default async function TeamActivityPage() {
  const user = await requireCapability("team.activity");
  const people = (await getTeamActivity()).filter((p) => p.id !== user.id);
  const quiet = people.filter((p) => p.idle_days >= 2);
  const active = people.filter((p) => p.idle_days < 2);

  return (
    <div className="grid gap-8">
      <Greeting
        name={user.fullName.split(" ")[0]}
        title="Who is active"
        line={
          user.role === "founder"
            ? "Everyone's last activity. Red = no activity for 3+ days, yellow = 2 days."
            : "Your team's last activity (the founder is not shown). Red = 3+ days, yellow = 2 days."
        }
      >
        <PeopleSearch />
      </Greeting>

      <section className="grid gap-4">
        <SectionTitle icon={UserX} title="Not active for 2+ days" count={quiet.length} hint="Call or WhatsApp them. Activity = opening the app or doing any work in it." />
        <QuietStaffList people={quiet} />
      </section>

      <section className="grid gap-4">
        <SectionTitle icon={Activity} title="Active in the last 2 days" />
        {active.length === 0 ? (
          <p className="rounded-2xl border-2 border-dashed p-5 text-base text-muted-foreground">Nobody yet.</p>
        ) : (
          <QuietStaffList people={active} showActive />
        )}
      </section>

      <p className="text-sm text-muted-foreground">
        To change someone&apos;s account, open{" "}
        <Link href="/team" className="font-bold text-primary hover:underline">
          Team members
        </Link>
        .
      </p>
    </div>
  );
}
