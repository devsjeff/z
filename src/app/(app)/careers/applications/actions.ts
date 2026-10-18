"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { isViewingAs, requireRealUser } from "@/lib/auth/session";

const schema = z.object({ id: z.uuid(), status: z.enum(["new", "reviewing", "shortlisted", "contacted", "declined"]), important: z.enum(["on", "off"]), note: z.string().max(2000) });
async function authorize() {
  const user = await requireRealUser();
  if (user.role !== "manager" && user.role !== "founder") throw new Error("You do not have permission to manage applications.");
  if (await isViewingAs(user)) throw new Error("Stop view-as mode to make changes.");
}

export async function updateCareerApplication(formData: FormData) {
  await authorize();
  const parsed = schema.safeParse({ id: formData.get("id"), status: formData.get("status"), important: formData.get("important") ?? "off", note: formData.get("note") ?? "" });
  if (!parsed.success) throw new Error("Check the application update and try again.");
  const supabase = await createClient();
  const { error } = await supabase.rpc("manage_career_application", { p_id: parsed.data.id, p_status: parsed.data.status, p_is_important: parsed.data.important === "on", p_internal_note: parsed.data.note, p_delete: false });
  if (error) throw new Error(error.message || "Could not update application.");
  revalidatePath("/careers/applications");
}

export async function deleteCareerApplication(formData: FormData) {
  await authorize();
  const id = z.uuid().safeParse(formData.get("id"));
  if (!id.success) throw new Error("Invalid application.");
  const supabase = await createClient();
  const { error } = await supabase.rpc("manage_career_application", { p_id: id.data, p_status: "new", p_is_important: false, p_internal_note: "", p_delete: true });
  if (error) throw new Error(error.message || "Could not delete application.");
  revalidatePath("/careers/applications");
}
