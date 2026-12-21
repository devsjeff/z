/** Legacy accounts that still need a secure email reset. Only the server can change this flag. */
export const FIRST_PASSWORD_FLAG = "must_change_password";

export function passwordProblem(password: string): string | null {
  if (typeof password !== "string" || password.length < 10) return "Use at least 10 characters.";
  if (new TextEncoder().encode(password).length > 72) return "Use a shorter password (maximum 72 bytes).";
  if (!/[A-Za-z]/.test(password)) return "Include at least one letter.";
  if (!/[0-9]/.test(password)) return "Include at least one number.";
  return null;
}

/** True while the account still uses the default (phone number) password. user_metadata is ignored: users can edit it. */
export function mustChangePassword(user: { app_metadata?: Record<string, unknown> | null; user_metadata?: Record<string, unknown> | null } | null | undefined): boolean {
  return user?.app_metadata?.[FIRST_PASSWORD_FLAG] === true;
}
