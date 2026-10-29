/**
 * Client accounts created by Sales start with the client's phone number as password
 * (see `defaultClientPassword`). The server marks them with `app_metadata.must_change_password`
 * (only the service role can write app_metadata) and clears it once the client sets a new password.
 */
export const FIRST_PASSWORD_FLAG = "must_change_password";

/** True while the account still uses the default (phone number) password. user_metadata is ignored: users can edit it. */
export function mustChangePassword(user: { app_metadata?: Record<string, unknown> | null; user_metadata?: Record<string, unknown> | null } | null | undefined): boolean {
  return user?.app_metadata?.[FIRST_PASSWORD_FLAG] === true;
}
