"use server";

import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { actionUser, dbErrorMessage, fail, ok, type ActionResult } from "@/lib/actions";

export interface FeedItem {
  id: string;
  title: string;
  body: string;
  link: string | null;
  read_at: string | null;
  created_at: string;
}

/**
 * Latest notifications for the bell popup (staff and clients). Runs as the
 * signed-in person, so RLS returns only their own rows. Allowed while the
 * founder is in "view as" — it only reads the founder's own notifications.
 */
export async function getNotificationFeedAction(): Promise<ActionResult<{ unread: number; items: FeedItem[] }>> {
  const auth = await actionUser(undefined, { allowClient: true, allowWhileViewing: true });
  if (auth.error) return auth.error;
  const supabase = await createClient();
  const [{ count, error: countError }, { data, error }] = await Promise.all([
    supabase.from("notifications").select("id", { count: "exact", head: true }).is("read_at", null),
    supabase.from("notifications").select("id, title, body, link, read_at, created_at").order("created_at", { ascending: false }).limit(8),
  ]);
  if (countError || error) return fail(dbErrorMessage(countError ?? error, "notification_feed"));
  return ok({ unread: count ?? 0, items: (data ?? []) as FeedItem[] });
}

/** Mark one notification read (the only column users may update, own rows only). */
export async function markNotificationReadAction(id: string): Promise<ActionResult> {
  const auth = await actionUser(undefined, { allowClient: true });
  if (auth.error) return auth.error;
  if (!z.uuid().safeParse(id).success) return fail("Invalid notification.");
  const supabase = await createClient();
  const { error } = await supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("id", id).is("read_at", null);
  if (error) return fail(dbErrorMessage(error, "mark_notification_read"));
  return ok(undefined);
}
