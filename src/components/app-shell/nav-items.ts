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
  | "applications"
  | "earnings"
  | "payouts";

export interface NavItem {
  href: string;
  label: string;
  icon: NavIcon;
  roles: Role[];
  section: "Overview" | "Projects" | "Clients" | "Payments" | "Templates" | "Reports" | "Team" | "More";
}

const ALL: Role[] = ["founder", "manager", "sales", "developer"];

export const NAV_ITEMS: NavItem[] = [
  { href: "/dashboard", label: "Dashboard", icon: "dashboard", roles: ALL, section: "Overview" },
  { href: "/projects", label: "All projects", icon: "projects", roles: ALL, section: "Projects" },
  { href: "/projects/new", label: "New project request", icon: "new", roles: ["sales", "manager", "founder"], section: "Projects" },
  { href: "/support", label: "Client support", icon: "support", roles: ALL, section: "Projects" },
  { href: "/leads", label: "Enquiries", icon: "leads", roles: ["founder", "manager", "sales"], section: "Clients" },
  { href: "/quotes", label: "Quotes", icon: "quotes", roles: ["founder", "manager", "sales"], section: "Clients" },
  { href: "/payments", label: "Payment activity", icon: "payments", roles: ["manager", "founder"], section: "Payments" },
  { href: "/refunds", label: "Refund requests", icon: "refunds", roles: ["manager", "founder"], section: "Payments" },
  { href: "/issues", label: "Payment issues", icon: "issues", roles: ["manager", "founder", "developer"], section: "Payments" },
  { href: "/payouts", label: "Staff payouts", icon: "payouts", roles: ["manager", "founder"], section: "Payments" },
  { href: "/earnings", label: "My earnings", icon: "earnings", roles: ["sales", "developer", "manager"], section: "Payments" },
  { href: "/payments/concerns", label: "Payment concerns", icon: "shield", roles: ["founder"], section: "Payments" },
  { href: "/payments/concerns", label: "Tell the founder about a payment", icon: "shield", roles: ["manager", "sales", "developer"], section: "Payments" },
  { href: "/templates", label: "Website designs", icon: "templates", roles: ALL, section: "Templates" },
  { href: "/reports", label: "Business reports", icon: "reports", roles: ["manager", "founder"], section: "Reports" },
  { href: "/team", label: "Team members", icon: "team", roles: ["founder", "manager"], section: "Team" },
  { href: "/careers/applications", label: "Job applicants", icon: "applications", roles: ["founder", "manager"], section: "Team" },
  { href: "/control", label: "Control panel", icon: "control", roles: ["founder"], section: "More" },
  { href: "/audit", label: "Account activity", icon: "audit", roles: ["founder"], section: "More" },
  { href: "/settings", label: "Settings", icon: "settings", roles: ALL, section: "More" },
  { href: "/help", label: "Help & FAQ", icon: "help", roles: ALL, section: "More" },
  { href: "/", label: "Public website", icon: "website", roles: ALL, section: "More" },
];

export function navFor(role: Role): NavItem[] {
  return NAV_ITEMS.filter((item) => item.roles.includes(role));
}
