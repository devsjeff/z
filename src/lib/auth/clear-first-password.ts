import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { FIRST_PASSWORD_FLAG } from "./first-password";

/** After the user chose their own password: stop asking them to replace the default (phone number) password. */
export async function clearFirstPasswordFlag(userId: string): Promise<void> {
  try {
    const { error } = await createAdminClient().auth.admin.updateUserById(userId, { app_metadata: { [FIRST_PASSWORD_FLAG]: false } });
    if (error) console.error("[first-password] could not clear the flag", { status: error.status });
  } catch {
    console.error("[first-password] could not clear the flag");
  }
}
