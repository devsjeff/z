export const ROLES = ["founder", "manager", "sales", "developer"] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = {
  founder: "Founder",
  manager: "Manager",
  sales: "Sales agent",
  developer: "Developer",
};

export function isRole(value: unknown): value is Role {
  return typeof value === "string" && (ROLES as readonly string[]).includes(value);
}

/**
 * Capabilities used by the UI and as a first server-side gate. The database
 * (RLS policies and SECURITY DEFINER functions) enforces the same rules again,
 * so a missing check here can never grant access on its own.
 */
export const CAPABILITIES = {
  "project.create": ["sales", "manager", "founder"],
  "project.viewAll": ["manager", "founder"],
  "project.review": ["manager", "founder"],
  "project.assign": ["manager", "founder"],
  "project.correct": ["manager", "founder"],
  "project.plan": ["manager", "founder"],
  "project.upload": ["sales", "manager", "founder"],
  "payment.view": ["founder", "manager", "sales", "developer"],
  "ledger.view": ["manager", "founder"],
  "payment.request": ["manager", "founder"],
  "payment.approve": ["founder"],
  "payment.reconcile": ["manager", "founder"],
  "refund.request": ["manager", "founder"],
  "refund.approve": ["founder"],
  "issue.view": ["manager", "founder", "developer"],
  "issue.create": ["manager", "founder", "developer"],
  "issue.manage": ["manager", "founder"],
  "staff.manage": ["founder"],
  "audit.view": ["founder"],
  "reports.view": ["manager", "founder"],
  "settings.manage": ["founder"],
  "webhooks.view": ["manager", "founder"],
} as const satisfies Record<string, readonly Role[]>;

export type Capability = keyof typeof CAPABILITIES;

export function can(role: Role | null | undefined, capability: Capability): boolean {
  if (!role) return false;
  return (CAPABILITIES[capability] as readonly Role[]).includes(role);
}
