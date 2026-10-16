import type { Metadata } from "next";
import Link from "next/link";
import { Bell } from "lucide-react";
import { requireClient } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { formatDateTime, formatRelative } from "@/lib/format";
import { EmptyState, PageHeader } from "@/components/page-header";
import { MarkAllReadButton } from "@/app/(app)/settings/settings-forms";
import type { NotificationRow } from "@/lib/types";

export const metadata: Metadata = { title: "Notifications" };

export default async function PortalNotificationsPage() {
  await requireClient();
  const supabase = await createClient();
  const { data } = await supabase.from("notifications").select("id, title, body, link, read_at, created_at").order("created_at", { ascending: false }).limit(100);
  const rows = (data ?? []) as NotificationRow[];
  const unread = rows.filter((n) => !n.read_at).length;
  return (
    <div className="mx-auto grid max-w-3xl gap-6">
      <PageHeader title="Notifications" description={unread ? `${unread} unread` : "You're all caught up."} actions={unread ? <MarkAllReadButton /> : undefined} />
      {rows.length === 0 ? (
        <EmptyState icon={Bell} title="No notifications yet" />
      ) : (
        <ul className="divide-y rounded-2xl border bg-card">
          {rows.map((n) => {
            const body = (
              <div className="p-4">
                <p className={n.read_at ? "text-sm" : "text-sm font-semibold"}>{n.title}</p>
                {n.body && <p className="text-sm text-muted-foreground">{n.body}</p>}
                <time className="text-xs text-muted-foreground" title={formatDateTime(n.created_at)}>
                  {formatRelative(n.created_at)}
                </time>
              </div>
            );
            return <li key={n.id}>{n.link?.startsWith("/portal") ? <Link href={n.link} className="block hover:bg-muted/50">{body}</Link> : body}</li>;
          })}
        </ul>
      )}
    </div>
  );
}
