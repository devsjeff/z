/**
 * Validates URLs that staff paste (preview/live/reference links). Only HTTPS
 * links to real hostnames are accepted; credentials in URLs are rejected.
 * These URLs are only ever rendered as plain `href`s, never as HTML.
 */
export function isSafeHttpsUrl(value: string): boolean {
  if (value.length > 2048) return false;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (url.protocol !== "https:") return false;
  if (url.username || url.password) return false;
  const host = url.hostname;
  if (!host.includes(".") || host.endsWith(".")) return false;
  if (host === "localhost" || /^\d+\.\d+\.\d+\.\d+$/.test(host) || host.startsWith("[")) return false;
  return true;
}

/** Only accept a plain GitHub repository URL, never credentials or query tokens. */
export function isSafeGithubRepoUrl(value: string): boolean {
  if (value.length > 2048) return false;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (url.protocol !== "https:" || url.hostname !== "github.com" || url.port || url.username || url.password) return false;
  if (url.search || url.hash) return false;
  return /^\/[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})\/[A-Za-z0-9_.-]+(?:\.git)?\/?$/.test(url.pathname);
}

/** Same rule as the database CHECK (`^https://[^\s/?#]+\.[^\s/?#]+`). */
export const HTTPS_URL_PATTERN = /^https:\/\/[^\s/?#]+\.[^\s/?#]+(?:[/?#]\S*)?$/;

export function normalizeOptionalUrl(value: string | null | undefined): string | null {
  const trimmed = (value ?? "").trim();
  return trimmed === "" ? null : trimmed;
}

/** Only allow same-origin relative redirects (prevents open redirects). */
export function safeRedirectPath(next: string | null | undefined, fallback = "/dashboard"): string {
  if (typeof next !== "string" || /[\\\s]/.test(next) || !next.startsWith("/") || next.startsWith("//") || new URL(next,"https://local.invalid").origin !== "https://local.invalid") return fallback;
  return next;
}
