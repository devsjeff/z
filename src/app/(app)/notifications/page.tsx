import type { Metadata } from "next";
import Link from "next/link";
import { Bell } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { formatRelative, formatDateTime } from "@/lib/format";
import { EmptyState, PageHeader } from "@/components/page-header";
import { MarkAllReadButton } from "../settings/settings-forms";
import type { NotificationRow } from "@/lib/types";

export const metadata: Metadata = { title: "Notifications" };

export default async function NotificationsPage() {
  await requireUser();
  const supabase = await createClient();
  const { data } = await supabase
    .from("notifications")
    .select("id, title, body, link, read_at, created_at")
    .order("created_at", { ascending: false })
    .limit(100);
  const rows = (data ?? []) as NotificationRow[];
  const unread = rows.filter((n) => !n.read_at).length;

  return (
    <div className="grid max-w-3xl gap-6">
      <PageHeader title="Notifications" description={unread ? `${unread} unread` : "You're all caught up."} actions={unread > 0 ? <MarkAllReadButton /> : undefined} />
      {rows.length === 0 ? (
        <EmptyState icon={Bell} title="No notifications yet" description="You will be notified about projects and payments that involve you." />
      ) : (
        <ul className="divide-y rounded-xl border bg-card">
          {rows.map((n) => {
            const content = (
              <div className="flex gap-3 p-4">
                <span className={"mt-1.5 size-2 shrink-0 rounded-full " + (n.read_at ? "bg-transparent" : "bg-primary")} aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className={"text-sm " + (n.read_at ? "" : "font-semibold")}>{n.title}</p>
                  {n.body && <p className="text-sm text-muted-foreground">{n.body}</p>}
                  <time className="text-xs text-muted-foreground" dateTime={n.created_at} title={formatDateTime(n.created_at)}>
                    {formatRelative(n.created_at)}
                  </time>
                </div>
              </div>
            );
            return (
              <li key={n.id}>
                {n.link ? (
                  <Link href={n.link} className="block hover:bg-muted/50">
                    {content}
                  </Link>
                ) : (
                  content
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
