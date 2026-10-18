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
  | "help"
  | "templates"
  | "support"
  | "leads"
  | "website"
  | "shield"
  | "quotes"
  | "control"
  | "applications";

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
  { href: "/templates", label: "Website templates", icon: "templates", roles: ALL },
  { href: "/leads", label: "Enquiries", icon: "leads", roles: ["founder", "manager", "sales"] },
  { href: "/quotes", label: "Quotes", icon: "quotes", roles: ["founder", "manager", "sales"] },
  { href: "/support", label: "Support desk", icon: "support", roles: ALL },
  { href: "/payments", label: "Payment ledger", icon: "payments", roles: ["manager", "founder"] },
  { href: "/refunds", label: "Refunds", icon: "refunds", roles: ["manager", "founder"] },
  { href: "/issues", label: "Payment issues", icon: "issues", roles: ["manager", "founder", "developer"] },
  { href: "/reports", label: "Reports", icon: "reports", roles: ["manager", "founder"] },
  { href: "/control", label: "Control panel", icon: "control", roles: ["founder"] },
  { href: "/careers/applications", label: "Career applications", icon: "applications", roles: ["founder", "manager"] },
  { href: "/team", label: "Team & accounts", icon: "team", roles: ["founder", "manager"] },
  { href: "/audit", label: "Audit log", icon: "audit", roles: ["founder"] },
  { href: "/payments/concerns", label: "Payment concerns", icon: "shield", roles: ["founder"] },
  { href: "/payments/concerns", label: "Report to founder", icon: "shield", roles: ["manager", "sales", "developer"] },
  { href: "/help", label: "Help & FAQ", icon: "help", roles: ALL },
  { href: "/", label: "Public website", icon: "website", roles: ALL },
  { href: "/settings", label: "Settings", icon: "settings", roles: ALL },
];

export function navFor(role: Role): NavItem[] {
  return NAV_ITEMS.filter((item) => item.roles.includes(role));
}
