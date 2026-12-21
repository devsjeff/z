// Copying an email from a chat can add invisible spacing and direction marks.
// These normalizations are for email addresses only. Passwords are always sent verbatim.
export function cleanLoginEmail(value: string) {
  return value
    .normalize("NFKC")
    .replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, "")
    .trim()
    .toLowerCase();
}

export const loginIssues = {
  email: "Enter the email address you used to join the team or set up your account.",
  password: "Enter your password.",
  credentials:
    "Check your email and password. If you haven’t set a password yet, open your email invitation or use the setup link below.",
  activation: "Open the latest email invitation to finish setup, or request a fresh link below.",
  limited: "Too many sign-in attempts. Wait a few minutes before trying again.",
  unavailable: "Sign-in is temporarily unavailable. Check your connection and try again. You don’t need to reset your password.",
  session:
    "Your browser couldn’t keep you signed in. Open this site in Safari or Chrome, allow cookies for this site and try again.",
  expired: "Refresh this page and try again.",
} as const;

export type LoginIssue = keyof typeof loginIssues;

export function isLoginIssue(value: unknown): value is LoginIssue {
  return typeof value === "string" && Object.hasOwn(loginIssues, value);
}

export function loginIssue(error: { status?: number; code?: string }): LoginIssue {
  if (error.status === 429 || error.code === "over_request_rate_limit") return "limited";
  if (error.code === "email_not_confirmed") return "activation";
  if (error.code === "invalid_credentials" || error.code === "user_banned") return "credentials";
  return "unavailable";
}
