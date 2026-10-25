export const ROLES = ["founder", "manager", "sales", "developer", "client"] as const;
export type Role = (typeof ROLES)[number];
export type StaffRole = Exclude<Role, "client">;
export const STAFF_ROLES: StaffRole[] = ["founder", "manager", "sales", "developer"];

export const ROLE_LABELS: Record<Role, string> = {
  founder: "Founder",
  manager: "Manager",
  sales: "Sales Associate",
  developer: "Developer",
  client: "Client",
};

export const ROLE_DESCRIPTIONS: Record<Role, string> = {
  founder: "Full control: every account, payment, refund, setting and report.",
  manager: "Runs projects; adds developer, sales and client accounts; sees reports and support.",
  sales: "Finds businesses that need a website, guides enquiries, and tracks referrals.",
  developer: "Builds assigned projects, shares links, answers support requests.",
  client: "Customer login: follows their project and raises bugs or questions.",
};

export function isRole(value: unknown): value is Role {
  return typeof value === "string" && (ROLES as readonly string[]).includes(value);
}

export function isStaffRole(value: unknown): value is StaffRole {
  return isRole(value) && value !== "client";
}

/**
 * Who may create / manage which accounts. Mirrors private.can_manage_role in
 * the database, which enforces it again.
 */
export function manageableRoles(actor: Role | null | undefined): Role[] {
  if (actor === "founder") return ["founder", "manager", "sales", "developer", "client"];
  if (actor === "manager") return ["sales", "developer", "client"];
  return [];
}

export function canManageRole(actor: Role | null | undefined, target: Role): boolean {
  return manageableRoles(actor).includes(target);
}

/** Founder controls every revocation; managers may revoke sales accounts only. */
export function canRevokeAccess(actor: Role | null | undefined, target: Role): boolean {
  if (actor === "founder") return target !== "founder";
  return actor === "manager" && target === "sales";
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
  "project.attribution": ["manager", "founder"],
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
  "accounts.manage": ["founder", "manager"],
  "staff.manage": ["founder"],
  "staff.viewAs": ["founder"],
  "audit.view": ["founder"],
  "reports.view": ["manager", "founder"],
  "settings.manage": ["founder"],
  "webhooks.view": ["manager", "founder"],
  "support.view": ["founder", "manager", "sales", "developer"],
  "support.manage": ["founder", "manager"],
  "leads.view": ["founder", "manager", "sales"],
  "leads.manage": ["founder", "manager"],
  "packages.manage": ["founder"],
  "quotes.view": ["founder", "manager"],
  "quotes.manage": ["founder", "manager"],
  // Own commission / delivery pay (the database shows each person only their rows).
  "earnings.view": ["sales", "developer", "manager", "founder"],
  "payouts.manage": ["manager", "founder"],
  "payouts.approve": ["founder"],
  "payouts.review": ["manager", "founder"],
  // Team workspace: tasks for others, announcements, who has gone quiet.
  "tasks.assign": ["manager", "founder"],
  "announcements.post": ["manager", "founder"],
  "team.activity": ["manager", "founder"],
} as const satisfies Record<string, readonly Role[]>;

export type Capability = keyof typeof CAPABILITIES;

export function can(role: Role | null | undefined, capability: Capability): boolean {
  if (!role) return false;
  return (CAPABILITIES[capability] as readonly Role[]).includes(role);
}
