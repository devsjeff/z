import { canManageRole, canRevokeAccess, type Role } from "@/lib/domain/roles";
import type { Tone } from "@/lib/domain/payments";

/**
 * Staff / client onboarding status shown on the Team page. Derived from the
 * profile (last_invited_at, invite_revoked_at, is_active) and the Auth user's
 * last sign-in, which the server reads with the Auth admin API.
 */
export type InvitationStatus = "pending" | "accepted" | "expired" | "revoked";

export const INVITATION_STATUS_LABELS: Record<InvitationStatus, string> = {
  pending: "Invite pending",
  accepted: "Accepted",
  expired: "Invite expired",
  revoked: "Invite revoked",
};

export const INVITATION_STATUS_TONE: Record<InvitationStatus, Tone> = {
  pending: "info",
  accepted: "success",
  expired: "warning",
  revoked: "danger",
};

/** Supabase email-link lifetime: `[auth.email] otp_expiry` in supabase/config.toml (hosted default: 1 hour). */
export const DEFAULT_INVITE_LINK_TTL_SECONDS = 3600;

/** Parses AUTH_EMAIL_LINK_TTL_SECONDS; Supabase allows 1 minute to 24 hours. */
export function inviteLinkTtlSeconds(raw: string | undefined | null): number {
  const n = Number((raw ?? "").trim());
  if (!Number.isInteger(n) || n < 60 || n > 86_400) return DEFAULT_INVITE_LINK_TTL_SECONDS;
  return n;
}

export interface InvitationInputs {
  isActive: boolean;
  lastInvitedAt: string | null;
  inviteRevokedAt?: string | null;
  /** From Auth. `undefined` = Auth could not be read, so the status is unknown. */
  lastSignInAt: string | null | undefined;
  /** True when the login was created with a password (no emailed link to expire). */
  hasOwnSignIn?: boolean;
}

export function invitationStatus(
  input: InvitationInputs,
  { now = Date.now(), ttlSeconds = DEFAULT_INVITE_LINK_TTL_SECONDS }: { now?: number; ttlSeconds?: number } = {},
): InvitationStatus | null {
  if (input.lastSignInAt === undefined) return null;
  if (input.lastSignInAt) return "accepted";
  if (!input.isActive && input.inviteRevokedAt) return "revoked";
  if (input.hasOwnSignIn) return "pending";
  const sent = input.lastInvitedAt ? Date.parse(input.lastInvitedAt) : NaN;
  if (Number.isNaN(sent)) return "expired";
  return now - sent > ttlSeconds * 1000 ? "expired" : "pending";
}

/**
 * Which onboarding buttons the Team page shows for an account. The server
 * actions and database functions enforce the same rules again.
 */
export function invitationActions(input: {
  actorRole: Role | null | undefined;
  targetRole: Role;
  isSelf: boolean;
  isActive: boolean;
  status: InvitationStatus | null;
  readOnly?: boolean;
}): { resend: boolean; revoke: boolean; accessLink: boolean } {
  const manageable = !input.readOnly && !input.isSelf && canManageRole(input.actorRole, input.targetRole);
  const unaccepted = input.status === "pending" || input.status === "expired";
  return {
    resend: manageable && input.isActive && unaccepted,
    revoke: !input.readOnly && !input.isSelf && canRevokeAccess(input.actorRole, input.targetRole) && input.isActive && unaccepted,
    // Accepted (or unknown) accounts get the normal "email a password link" button.
    accessLink: manageable && input.isActive && !unaccepted,
  };
}
