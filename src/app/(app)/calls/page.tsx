import type { Metadata } from "next";
import Link from "next/link";
import { CalendarClock, MapPinned, UserPlus } from "lucide-react";
import { requireCapability } from "@/lib/auth/session";
import { getCallList } from "@/lib/queries/workspace";
import { getSalesKit } from "@/lib/queries/sales-kit";
import { Button } from "@/components/ui/button";
import { DbUpdateNotice } from "@/components/db-update-notice";
import { CallList } from "@/components/workspace/call-list";
import { Greeting } from "@/components/workspace/blocks";

export const metadata: Metadata = { title: "Today's calls" };

/** The sales person's full call list for today: new clients, call-backs and follow-ups due. */
export default async function CallsPage() {
  const user = await requireCapability("leads.view");
  const [data, kit] = await Promise.all([getCallList(user.id), getSalesKit(user.id)]);
  return (
    <div className="grid gap-6">
      <Greeting name={user.fullName.split(" ")[0]} title="Today's calls" line="Call each client, then tap what happened. They leave this list until their next call is due.">
        <Button asChild size="lg" className="h-12 rounded-xl text-base font-bold">
          <Link href="/leads/new">
            <UserPlus /> Add new client
          </Link>
        </Button>
        <Button asChild size="lg" variant="outline" className="h-12 rounded-xl border-2 text-base font-bold">
          <Link href="/leads?due=upcoming&owner=me">
            <CalendarClock /> Later calls
          </Link>
        </Button>
        <Button asChild size="lg" variant="outline" className="h-12 rounded-xl border-2 text-base font-bold">
          <Link href="/find-clients">
            <MapPinned /> Find new clients
          </Link>
        </Button>
      </Greeting>
      {data === null ? (
        <DbUpdateNotice feature="The call list" />
      ) : (
        <CallList leads={data.due} callsToday={data.callsToday} later={data.later} me={user.fullName.split(" ")[0]} shareLink={kit.designsLink} />
      )}
    </div>
  );
}
