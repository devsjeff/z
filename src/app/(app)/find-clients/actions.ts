"use server";

import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { actionUser, dbErrorMessage, fail, ok, type ActionResult } from "@/lib/actions";
import { parsePhone } from "@/lib/domain/contact";
import { upiBlockMessage } from "@/lib/payouts/upi-gate";
import { BUSINESS_CATEGORIES } from "@/lib/domain/page-templates";
import { parseNumberList } from "@/lib/domain/sales-kit";
import type { LeadDuplicate } from "@/lib/domain/leads";

type Supabase = Awaited<ReturnType<typeof createClient>>;

const quickSchema = z.object({
  business: z.string().trim().min(2, "Write the business name.").max(160),
  owner: z.string().trim().max(120),
  phone: z.string().trim().min(6, "Write the phone number.").max(30),
  category: z.union([z.enum(BUSINESS_CATEGORIES), z.literal("")]),
  /** What the business is, when it is not in the category list ("Other"). */
  customType: z.string().trim().max(80).optional(),
  city: z.string().trim().max(120),
  note: z.string().trim().max(500),
  status: z.enum(["not_called", "interested", "not_interested", "call_later"]),
});

function tomorrowInIndia() {
  const d = new Date(Date.now() + 86400_000);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

function tomorrowAt11InIndia() {
  return new Date(`${tomorrowInIndia()}T11:00:00+05:30`).toISOString();
}

/** null = free to save; otherwise a plain message about who already has it. */
async function duplicateMessage(supabase: Supabase, phone: string): Promise<string | null> {
  const { data, error } = await supabase.rpc("find_lead_duplicates", { p_phone: phone, p_exclude: null });
  if (error) return null; // the database still records the lead; duplicates are also shown on the client page
  const dups = (data ?? []) as LeadDuplicate[];
  if (dups.length === 0) return null;
  const mine = dups.find((d) => d.visible);
  return mine
    ? `You already saved this number (${mine.name ?? mine.reference}). Open it from your client list. · यह नंबर पहले से आपके पास है।`
    : "This number is already with another ZEP team member. Ask your manager before calling. · यह नंबर किसी और के पास है, पहले मैनेजर से पूछें।";
}

async function saveOne(
  supabase: Supabase,
  v: { business: string; owner: string; phone: string; category: string; city: string; note: string; followUp?: string },
): Promise<{ id: string } | { error: string }> {
  const parsed = parsePhone(v.phone);
  if (!parsed) return { error: "Check the phone number (10 digits). · फ़ोन नंबर जाँचें (10 अंक)।" };
  const duplicate = await duplicateMessage(supabase, parsed.display);
  if (duplicate) return { error: duplicate };
  const { data, error } = await supabase.rpc("create_lead", {
    p_lead: {
      name: v.owner || v.business,
      phone: parsed.display,
      email: "",
      business_name: v.business,
      category: v.category,
      city: v.city,
      service: "website",
      message: v.note,
      owner_id: "",
      follow_up_on: v.followUp ?? "",
      request_type: "project",
    },
  });
  if (error) return { error: dbErrorMessage(error, "create_lead") };
  return { id: data as string };
}

/** Sales: save one number in a few seconds, optionally marking it interested or "call later". */
export async function quickSaveNumberAction(input: z.input<typeof quickSchema>): Promise<ActionResult<{ id: string }>> {
  const auth = await actionUser("leads.view");
  if (auth.error) return auth.error;
  const blocked = await upiBlockMessage(auth.user);
  if (blocked) return fail(blocked);
  const parsed = quickSchema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Please check the details.");
  const v = parsed.data;
  const supabase = await createClient();
  // A business that is not in the category list keeps its own description in the customer's note.
  const leadNote = [v.customType ? `Business type: ${v.customType}` : "", v.note].filter(Boolean).join(" · ").slice(0, 500);
  const saved = await saveOne(supabase, { ...v, note: leadNote, followUp: v.status === "call_later" ? tomorrowInIndia() : undefined });
  if ("error" in saved) return fail(saved.error);
  if (v.status !== "not_called") {
    const { error } = await supabase.rpc("record_lead_call", {
      p_lead_id: saved.id,
      p_outcome: v.status === "call_later" ? "call_back" : v.status,
      p_note: v.note || null,
      p_callback_at: v.status === "call_later" ? tomorrowAt11InIndia() : null,
    });
    if (error) {
      console.error("[quick-save] contact saved but call result failed", { code: error.code });
      return ok({ id: saved.id }, "Contact saved, but the call result did not save. Open the client record to update it.");
    }
  }
  const message = v.status === "call_later"
    ? "Saved. Call-back is set for tomorrow at 11 AM."
    : v.status === "interested"
      ? "Saved as interested. Only you can see this until the client asks management to call or pays the booking amount."
      : v.status === "not_interested"
        ? "Saved as not interested. No message was sent to management."
        : "Saved to your call list. No message was sent to management.";
  return ok({ id: saved.id }, message);
}

const bulkSchema = z.object({
  text: z.string().max(5000),
  category: z.union([z.enum(BUSINESS_CATEGORIES), z.literal("")]),
  city: z.string().trim().max(120),
});

/** Sales: paste up to 25 "Name - number" lines copied from Google Maps. */
export async function bulkSaveNumbersAction(input: z.input<typeof bulkSchema>): Promise<ActionResult<{ saved: number; skipped: string[] }>> {
  const auth = await actionUser("leads.view");
  if (auth.error) return auth.error;
  const blocked = await upiBlockMessage(auth.user);
  if (blocked) return fail(blocked);
  const parsed = bulkSchema.safeParse(input);
  if (!parsed.success) return fail("Please check the list.");
  const rows = parseNumberList(parsed.data.text, 25);
  if (rows.length === 0) return fail("No 10-digit mobile numbers found. Write one per line, like: Power Gym - 98765 43210");
  const supabase = await createClient();
  let saved = 0;
  const skipped: string[] = [];
  for (const row of rows) {
    const result = await saveOne(supabase, { business: row.name, owner: "", phone: row.phone, category: parsed.data.category, city: parsed.data.city, note: "Added from a pasted list" });
    if ("error" in result) skipped.push(`${row.name} (${row.phone})`);
    else saved++;
  }
  return ok({ saved, skipped }, `${saved} saved${skipped.length ? `, ${skipped.length} skipped (already saved or wrong number)` : ""}`);
}
