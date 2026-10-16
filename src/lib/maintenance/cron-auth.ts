import { timingSafeEqual } from "node:crypto";

/** Constant-time check of "Authorization: Bearer <secret>". Secrets shorter than 32 chars are refused. */
export function isAuthorizedCron(authorization: string | null, secret: string): boolean {
  if (!secret || secret.length < 32 || !authorization) return false;
  const expected = Buffer.from(`Bearer ${secret}`);
  const received = Buffer.from(authorization);
  return expected.length === received.length && timingSafeEqual(expected, received);
}
