import type { Role } from "@/lib/domain/roles";

export type NavIcon =
  | "dashboard"
  | "projects"
  | "new"
  | "payments"
  | "refunds"
  | "issues"
  | "reports"
  | "team"
  | "audit"
  | "settings"
  | "help";

export interface NavItem {
  href: string;
  label: string;
  icon: NavIcon;
  roles: Role[];
}

const ALL: Role[] = ["founder", "manager", "sales", "developer"];

export const NAV_ITEMS: NavItem[] = [
  { href: "/dashboard", label: "Dashboard", icon: "dashboard", roles: ALL },
  { href: "/projects", label: "Projects", icon: "projects", roles: ALL },
  { href: "/projects/new", label: "New request", icon: "new", roles: ["sales", "manager", "founder"] },
  { href: "/payments", label: "Payment ledger", icon: "payments", roles: ["manager", "founder"] },
  { href: "/refunds", label: "Refunds", icon: "refunds", roles: ["manager", "founder"] },
  { href: "/issues", label: "Payment issues", icon: "issues", roles: ["manager", "founder", "developer"] },
  { href: "/reports", label: "Reports", icon: "reports", roles: ["manager", "founder"] },
  { href: "/team", label: "Team", icon: "team", roles: ["founder"] },
  { href: "/audit", label: "Audit log", icon: "audit", roles: ["founder"] },
  { href: "/help", label: "Help & FAQ", icon: "help", roles: ALL },
  { href: "/settings", label: "Settings", icon: "settings", roles: ALL },
];

export function navFor(role: Role): NavItem[] {
  return NAV_ITEMS.filter((item) => item.roles.includes(role));
}
