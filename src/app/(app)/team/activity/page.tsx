import type { Metadata } from "next";
import Link from "next/link";
import { Activity, PhoneCall, UserX } from "lucide-react";
import { requireCapability } from "@/lib/auth/session";
import { getSalesCallReport, getTeamActivity } from "@/lib/queries/workspace";
import { Greeting, PeopleSearch, SectionTitle } from "@/components/workspace/blocks";
import { QuietStaffList } from "@/components/workspace/team-activity";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata: Metadata = { title: "Who is active" };

/** Founder / managers: who has not used the app for a while, with one-tap contact. */
export default async function TeamActivityPage() {
  const user = await requireCapability("team.activity");
  const [allPeople, salesCalls] = await Promise.all([getTeamActivity(), getSalesCallReport()]);
  const people = allPeople.filter((p) => p.id !== user.id);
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
        <SectionTitle icon={PhoneCall} title="Sales calls" hint="Calls recorded in the system, shown for today and all time." />
        {!salesCalls ? (
          <p className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">Call reporting needs the latest database update.</p>
        ) : (
          <>
            <div className="grid gap-3 sm:grid-cols-2">
              <Card><CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">Calls today · whole team</CardTitle></CardHeader><CardContent className="text-3xl font-black tabular-nums">{salesCalls.callsToday}</CardContent></Card>
              <Card><CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">Calls all time · whole team</CardTitle></CardHeader><CardContent className="text-3xl font-black tabular-nums">{salesCalls.callsAllTime}</CardContent></Card>
            </div>
            {salesCalls.people.length > 0 ? (
              <ul className="grid gap-2">
                {salesCalls.people.map((person) => (
                  <li key={person.user_id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card px-4 py-3">
                    <span className="font-bold">{person.full_name}{!person.is_active && <span className="ml-2 text-xs font-medium text-muted-foreground">Inactive</span>}</span>
                    <span className="text-sm tabular-nums text-muted-foreground"><strong className="text-foreground">{person.calls_today}</strong> today · <strong className="text-foreground">{person.calls_all_time}</strong> all time</span>
                  </li>
                ))}
              </ul>
            ) : <p className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">No Sales team members yet.</p>}
          </>
        )}
      </section>

      <section className="grid gap-4">
        <SectionTitle icon={UserX} title="Not active for 2+ days" count={quiet.length} hint="Call or WhatsApp them. Activity = opening the app or doing any work in it." />
        <QuietStaffList people={quiet} actorRole={user.role} />
      </section>

      <section className="grid gap-4">
        <SectionTitle icon={Activity} title="Active in the last 2 days" />
        {active.length === 0 ? (
          <p className="rounded-2xl border-2 border-dashed p-5 text-base text-muted-foreground">Nobody yet.</p>
        ) : (
          <QuietStaffList people={active} showActive actorRole={user.role} />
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
