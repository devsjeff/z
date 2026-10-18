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
  section: "Overview" | "Sales" | "Delivery" | "Finance" | "Administration" | "Account";
}

const ALL: Role[] = ["founder", "manager", "sales", "developer"];

export const NAV_ITEMS: NavItem[] = [
  { href: "/dashboard", label: "Dashboard", icon: "dashboard", roles: ALL, section: "Overview" },
  { href: "/leads", label: "Enquiries", icon: "leads", roles: ["founder", "manager", "sales"], section: "Sales" },
  { href: "/quotes", label: "Quotes", icon: "quotes", roles: ["founder", "manager", "sales"], section: "Sales" },
  { href: "/projects", label: "Projects", icon: "projects", roles: ALL, section: "Delivery" },
  { href: "/projects/new", label: "New request", icon: "new", roles: ["sales", "manager", "founder"], section: "Delivery" },
  { href: "/templates", label: "Website templates", icon: "templates", roles: ALL, section: "Delivery" },
  { href: "/support", label: "Support desk", icon: "support", roles: ALL, section: "Delivery" },
  { href: "/payments", label: "Payment ledger", icon: "payments", roles: ["manager", "founder"], section: "Finance" },
  { href: "/refunds", label: "Refunds", icon: "refunds", roles: ["manager", "founder"], section: "Finance" },
  { href: "/issues", label: "Payment issues", icon: "issues", roles: ["manager", "founder", "developer"], section: "Finance" },
  { href: "/payments/concerns", label: "Payment concerns", icon: "shield", roles: ["founder"], section: "Finance" },
  { href: "/payments/concerns", label: "Report to founder", icon: "shield", roles: ["manager", "sales", "developer"], section: "Finance" },
  { href: "/reports", label: "Reports", icon: "reports", roles: ["manager", "founder"], section: "Finance" },
  { href: "/control", label: "Control panel", icon: "control", roles: ["founder"], section: "Administration" },
  { href: "/careers/applications", label: "Career applications", icon: "applications", roles: ["founder", "manager"], section: "Administration" },
  { href: "/team", label: "Team & accounts", icon: "team", roles: ["founder", "manager"], section: "Administration" },
  { href: "/audit", label: "Audit log", icon: "audit", roles: ["founder"], section: "Administration" },
  { href: "/help", label: "Help & FAQ", icon: "help", roles: ALL, section: "Account" },
  { href: "/", label: "Public website", icon: "website", roles: ALL, section: "Account" },
  { href: "/settings", label: "Settings", icon: "settings", roles: ALL, section: "Account" },
];

export function navFor(role: Role): NavItem[] {
  return NAV_ITEMS.filter((item) => item.roles.includes(role));
}
