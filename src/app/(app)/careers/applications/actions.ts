"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { isViewingAs, requireRealUser } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { authEmailRedirect } from "@/lib/app-url";
import { actionUser, dbErrorMessage, fail, ok, type ActionResult } from "@/lib/actions";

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

export async function approveCareerApplication(id: string): Promise<ActionResult> {
  const auth = await actionUser("accounts.manage");
  if (auth.error) return auth.error;
  if (auth.user.role !== "manager" && auth.user.role !== "founder") return fail("Only a manager or founder can approve career applications.");
  if (!z.uuid().safeParse(id).success) return fail("Invalid application.");

  const supabase = await createClient();
  const { data: application, error: lookupError } = await supabase.from("career_applications").select("id, role, full_name, email, phone, city, status").eq("id", id).maybeSingle();
  if (lookupError || !application) return fail(lookupError ? dbErrorMessage(lookupError, "career application") : "Application not found.");
  if (application.status === "approved") return fail("This application has already been approved.");

  const role = application.role === "web_developer" ? "developer" : application.role === "business_development_associate" ? "sales" : null;
  if (!role) return fail("This application does not have a valid staff role.");
  const { error: allowed } = await supabase.rpc("assert_can_create_account", { p_target_role: role, p_email: application.email });
  if (allowed) return fail(dbErrorMessage(allowed, "assert_can_create_account"));

  const admin = createAdminClient();
  const invited = await admin.auth.admin.inviteUserByEmail(application.email, {
    redirectTo: await authEmailRedirect(),
    data: { full_name: application.full_name },
  });
  if (invited.error || !invited.data.user) {
    const message = invited.error?.message.toLowerCase() ?? "";
    if (message.includes("already") || invited.error?.status === 422) return fail("An account with this email already exists. Check Team before approving.");
    console.error("[careers] applicant invitation failed", { status: invited.error?.status });
    return fail("The invitation email could not be sent. Check Supabase email settings and try again.");
  }

  const userId = invited.data.user.id;
  const { error: profileError } = await admin.rpc("create_staff_profile", {
    p_user_id: userId,
    p_email: application.email,
    p_full_name: application.full_name,
    p_role: role,
    p_phone: application.phone,
    p_created_by: auth.user.id,
    p_city: application.city,
    p_district: application.city,
  });
  if (profileError) {
    await admin.auth.admin.deleteUser(userId);
    return fail(dbErrorMessage(profileError, "create_staff_profile"));
  }

  const { error: approvalError } = await supabase.rpc("approve_career_application", { p_id: id, p_user_id: userId });
  if (approvalError) {
    // Do not leave a login active if the application could not be recorded as approved.
    await admin.from("profiles").delete().eq("id", userId);
    await admin.auth.admin.deleteUser(userId);
    return fail(dbErrorMessage(approvalError, "approve_career_application"));
  }
  revalidatePath("/careers/applications");
  revalidatePath("/team");
  return ok(undefined, `Approved. An invitation was sent to ${application.email}.`);
}
