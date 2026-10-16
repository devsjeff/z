import "server-only";
import { getActionUser, isViewingAs, type CurrentUser } from "@/lib/auth/session";
import { can, type Capability } from "@/lib/domain/roles";

export type ActionResult<T = undefined> =
  | { ok: true; data: T; message?: string }
  | { ok: false; error: string; fieldErrors?: Record<string, string> };

export function ok<T>(data: T, message?: string): ActionResult<T> {
  return { ok: true, data, message };
}

export function fail(error: string, fieldErrors?: Record<string, string>): ActionResult<never> {
  return { ok: false, error, fieldErrors };
}

interface DbError {
  code?: string;
  message?: string;
}

/**
 * Turn a database/PostgREST error into a safe, human-readable message.
 * Our own rule violations (P0001/P0002/42501 raised by SQL functions) carry
 * messages written for users; anything else is logged and replaced with a
 * generic message so internal details never reach the browser.
 */
export function dbErrorMessage(error: DbError | null | undefined, context: string): string {
  if (!error) return "Something went wrong. Please try again.";
  const code = error.code ?? "";
  const message = error.message ?? "";
  if (code === "P0001" || code === "P0002") return message;
  if (code === "42501") {
    return message.startsWith("permission denied") ? "You do not have permission to do that." : message;
  }
  if (code === "23505") return "This record already exists.";
  if (code === "22P02" && message.includes("business_category")) {
    return "This business type needs the latest database update. Ask the founder to run: npx supabase db push";
  }
  if (code === "23514" || code === "22P02" || code === "22007") return "Some of the details are not valid. Please check and try again.";
  if (code === "PGRST301" || code === "PGRST303") return "Your session has expired. Please sign in again.";
  if (code === "PGRST202" || code === "PGRST205" || code === "42P01" || code === "42883" || code === "42703") {
    return "This feature needs the latest database update. Ask the founder to run: npx supabase db push";
  }
  console.error(`[${context}] database error`, { code, message: message.slice(0, 300) });
  return "Something went wrong. Please try again.";
}

/**
 * Shared guard for Server Actions: the REAL signed-in user plus an optional
 * capability. Writes are refused while the founder is in read-only "view as"
 * mode, and client accounts may only use actions that opt in with allowClient.
 */
export async function actionUser(
  capability?: Capability,
  options: { allowClient?: boolean; allowWhileViewing?: boolean } = {},
): Promise<{ user: CurrentUser; error?: never } | { user?: never; error: ActionResult<never> }> {
  const user = await getActionUser();
  if (!user) return { error: fail("Your session has expired. Please sign in again.") };
  if (user.role === "client" && !options.allowClient) return { error: fail("You do not have permission to do that.") };
  if (capability && !can(user.role, capability)) return { error: fail("You do not have permission to do that.") };
  if (!options.allowWhileViewing && (await isViewingAs(user))) {
    return { error: fail("You are viewing as another person (read-only). Exit view mode to make changes.") };
  }
  return { user };
}
