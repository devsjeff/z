import { describe, expect, it } from "vitest";
import { DEFAULT_INVITE_LINK_TTL_SECONDS, invitationActions, invitationStatus, inviteLinkTtlSeconds } from "@/lib/domain/invitations";

const NOW = Date.parse("2026-10-16T12:00:00Z");
const minutesAgo = (m: number) => new Date(NOW - m * 60_000).toISOString();

describe("invitationStatus", () => {
  it("is accepted once the person has signed in, even if later deactivated", () => {
    expect(invitationStatus({ isActive: true, lastInvitedAt: minutesAgo(5), lastSignInAt: minutesAgo(1) }, { now: NOW })).toBe("accepted");
    expect(invitationStatus({ isActive: false, lastInvitedAt: null, inviteRevokedAt: minutesAgo(1), lastSignInAt: minutesAgo(9) }, { now: NOW })).toBe("accepted");
  });

  it("is pending while the emailed link is still valid and expired afterwards", () => {
    expect(invitationStatus({ isActive: true, lastInvitedAt: minutesAgo(30), lastSignInAt: null }, { now: NOW })).toBe("pending");
    expect(invitationStatus({ isActive: true, lastInvitedAt: minutesAgo(61), lastSignInAt: null }, { now: NOW })).toBe("expired");
    expect(invitationStatus({ isActive: true, lastInvitedAt: minutesAgo(61), lastSignInAt: null }, { now: NOW, ttlSeconds: 86_400 })).toBe("pending");
    expect(invitationStatus({ isActive: true, lastInvitedAt: null, lastSignInAt: null }, { now: NOW })).toBe("expired");
  });

  it("is revoked only for deactivated accounts with a revoked invitation", () => {
    expect(invitationStatus({ isActive: false, lastInvitedAt: minutesAgo(5), inviteRevokedAt: minutesAgo(1), lastSignInAt: null }, { now: NOW })).toBe("revoked");
    // Reactivated after a revoke: back to a normal invitation.
    expect(invitationStatus({ isActive: true, lastInvitedAt: minutesAgo(5), inviteRevokedAt: minutesAgo(1), lastSignInAt: null }, { now: NOW })).toBe("pending");
  });

  it("never expires accounts created with a password", () => {
    expect(invitationStatus({ isActive: true, lastInvitedAt: minutesAgo(10_000), lastSignInAt: null, hasOwnSignIn: true }, { now: NOW })).toBe("pending");
  });

  it("is unknown when Supabase Auth could not be read", () => {
    expect(invitationStatus({ isActive: true, lastInvitedAt: minutesAgo(5), lastSignInAt: undefined }, { now: NOW })).toBeNull();
  });
});

describe("inviteLinkTtlSeconds", () => {
  it("accepts Supabase's allowed range and falls back to one hour", () => {
    expect(inviteLinkTtlSeconds("86400")).toBe(86_400);
    expect(inviteLinkTtlSeconds(" 600 ")).toBe(600);
    for (const bad of [undefined, null, "", "abc", "30", "100000", "12.5"]) {
      expect(inviteLinkTtlSeconds(bad)).toBe(DEFAULT_INVITE_LINK_TTL_SECONDS);
    }
  });
});

describe("invitationActions", () => {
  const base = { isSelf: false, isActive: true, status: "pending" as const };

  it("offers managers revoke only for sales; founders may revoke manager invitations", () => {
    expect(invitationActions({ ...base, actorRole: "manager", targetRole: "developer" })).toEqual({ resend: true, revoke: false, accessLink: false });
    expect(invitationActions({ ...base, actorRole: "manager", targetRole: "sales" })).toEqual({ resend: true, revoke: true, accessLink: false });
    expect(invitationActions({ ...base, actorRole: "founder", targetRole: "manager", status: "expired" })).toEqual({ resend: true, revoke: true, accessLink: false });
  });

  it("never lets a manager act on founder or manager accounts", () => {
    for (const targetRole of ["founder", "manager"] as const) {
      expect(invitationActions({ ...base, actorRole: "manager", targetRole })).toEqual({ resend: false, revoke: false, accessLink: false });
    }
    for (const actorRole of ["sales", "developer", "client"] as const) {
      expect(invitationActions({ ...base, actorRole, targetRole: "client" })).toEqual({ resend: false, revoke: false, accessLink: false });
    }
  });

  it("shows the password link (not resend) once accepted, and nothing for self, inactive or read-only views", () => {
    expect(invitationActions({ ...base, actorRole: "manager", targetRole: "sales", status: "accepted" })).toEqual({ resend: false, revoke: false, accessLink: true });
    expect(invitationActions({ ...base, actorRole: "founder", targetRole: "founder", isSelf: true })).toEqual({ resend: false, revoke: false, accessLink: false });
    expect(invitationActions({ ...base, actorRole: "founder", targetRole: "sales", isActive: false, status: "revoked" })).toEqual({ resend: false, revoke: false, accessLink: false });
    expect(invitationActions({ ...base, actorRole: "founder", targetRole: "sales", readOnly: true })).toEqual({ resend: false, revoke: false, accessLink: false });
  });
});
