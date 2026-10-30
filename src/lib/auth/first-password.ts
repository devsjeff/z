/**
 * Client accounts created by Sales start with the client's phone number as password
 * (see `defaultClientPassword`). The server marks them with `app_metadata.must_change_password`
 * (only the service role can write app_metadata) and clears it once the client sets a new password.
 */
export const FIRST_PASSWORD_FLAG = "must_change_password";

/**
 * Rule for choosing a password. Clients may use numbers only (for example their
 * phone number); staff accounts open client and payment data, so they keep
 * letters + numbers. Returns the problem, or null when the password is fine.
 */
export function passwordProblem(password: string, role: string | null | undefined): string | null {
  if (password.length < 10) return role === "client" ? "Use at least 10 digits or characters." : "Use at least 10 characters.";
  if (password.length > 72) return "Use at most 72 characters.";
  if (role === "client") return null;
  if (!/[A-Za-z]/.test(password)) return "Include at least one letter.";
  if (!/[0-9]/.test(password)) return "Include at least one number.";
  return null;
}

/** True while the account still uses the default (phone number) password. user_metadata is ignored: users can edit it. */
export function mustChangePassword(user: { app_metadata?: Record<string, unknown> | null; user_metadata?: Record<string, unknown> | null } | null | undefined): boolean {
  return user?.app_metadata?.[FIRST_PASSWORD_FLAG] === true;
}
