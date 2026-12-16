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
  | "payouts"
  | "calls"
  | "tasks"
  | "announcements"
  | "activity"
  | "find"
  | "register"
  | "guide";

export interface NavItem {
  href: string;
  label: string;
  icon: NavIcon;
  roles: Role[];
  section: "Overview" | "Projects" | "Customers" | "Payments" | "Templates" | "Reports" | "Team" | "More";
  /** Key in get_my_badges() whose number is shown next to this item. */
  badge?: string;
}

/** Definition: the badge may depend on the role (resolved by navFor). */
type NavItemDef = Omit<NavItem, "badge"> & { badge?: string | ((role: Role) => string | undefined) };

const ALL: Role[] = ["founder", "manager", "sales", "developer"];

export const NAV_ITEMS: NavItemDef[] = [
  // Overview items are always visible at the top of the menu.
  { href: "/dashboard", label: "Home", icon: "dashboard", roles: ALL, section: "Overview" },
  { href: "/find-clients", label: "Find customer", icon: "find", roles: ["sales"], section: "Overview" },
  { href: "/register", label: "Register customer", icon: "register", roles: ["sales"], section: "Overview" },
  { href: "/calls", label: "Today's calls", icon: "calls", roles: ["sales"], section: "Overview", badge: "calls_due" },
  { href: "/leads", label: "My customers", icon: "leads", roles: ["sales"], section: "Overview", badge: "leads_new" },
  { href: "/training", label: "Sales training", icon: "guide", roles: ["sales", "manager", "founder"], section: "Overview" },
  { href: "/tasks", label: "My tasks", icon: "tasks", roles: ALL, section: "Overview", badge: "tasks" },
  { href: "/announcements", label: "Announcements", icon: "announcements", roles: ALL, section: "Overview", badge: "announcements" },
  { href: "/projects", label: "All projects", icon: "projects", roles: ["founder", "manager", "developer"], section: "Projects", badge: (r) => (r === "developer" ? "changes" : "to_assign") },
  { href: "/projects/new", label: "New project request", icon: "new", roles: ["manager", "founder"], section: "Projects" },
  { href: "/support", label: "Client support", icon: "support", roles: ALL, section: "Projects", badge: "support" },
  { href: "/leads", label: "Customers", icon: "leads", roles: ["founder", "manager"], section: "Customers", badge: "leads_new" },
  { href: "/quotes", label: "Quotes", icon: "quotes", roles: ["founder", "manager"], section: "Customers" },
  { href: "/payments", label: "Payment activity", icon: "payments", roles: ["manager", "founder"], section: "Payments", badge: "payments_approve" },
  { href: "/refunds", label: "Refund requests", icon: "refunds", roles: ["manager", "founder"], section: "Payments", badge: "refunds" },
  { href: "/issues", label: "Payment issues", icon: "issues", roles: ["manager", "founder", "developer"], section: "Payments" },
  { href: "/payouts", label: "Staff payouts", icon: "payouts", roles: ["manager", "founder"], section: "Payments", badge: (r) => (r === "founder" ? "payouts" : undefined) },
  { href: "/earnings", label: "My earnings", icon: "earnings", roles: ["sales", "developer", "manager"], section: "Payments" },
  { href: "/payments/concerns", label: "Payment concerns", icon: "shield", roles: ["founder"], section: "Payments" },
  { href: "/payments/concerns", label: "Tell the founder about a payment", icon: "shield", roles: ["manager", "sales", "developer"], section: "Payments" },
  { href: "/templates", label: "Website designs", icon: "templates", roles: ALL, section: "Templates" },
  { href: "/reports", label: "Business reports", icon: "reports", roles: ["manager", "founder"], section: "Reports" },
  { href: "/team", label: "Team members", icon: "team", roles: ["founder", "manager"], section: "Team" },
  { href: "/team/activity", label: "Who is active", icon: "activity", roles: ["founder", "manager"], section: "Team", badge: "quiet_staff" },
  { href: "/careers/applications", label: "Job applicants", icon: "applications", roles: ["founder", "manager"], section: "Team" },
  { href: "/control", label: "Control panel", icon: "control", roles: ["founder"], section: "More" },
  { href: "/audit", label: "Account activity", icon: "audit", roles: ["founder"], section: "More" },
  { href: "/settings", label: "Settings", icon: "settings", roles: ALL, section: "More" },
  { href: "/help", label: "Help & FAQ", icon: "help", roles: ALL, section: "More" },
  { href: "/", label: "Public website", icon: "website", roles: ALL, section: "More" },
];

export function navFor(role: Role): NavItem[] {
  return NAV_ITEMS.filter((item) => item.roles.includes(role)).map((item) => ({
    ...item,
    label: item.label,
    badge: typeof item.badge === "function" ? item.badge(role) : item.badge,
  }));
}

/** The number to show next to a menu item (0 = none). */
export function badgeFor(item: { badge?: string }, badges: Record<string, number> | undefined): number {
  return badges && item.badge ? (badges[item.badge] ?? 0) : 0;
}

export interface TabItem {
  href: string;
  label: string;
  icon: NavIcon;
  badge?: string;
  /** Raised centre button (the one thing this role does most). */
  emphasis?: boolean;
}

/** Big bottom tabs on phones: the 4–5 places each role uses most. */
export const MOBILE_TABS: Record<Exclude<Role, "client">, TabItem[]> = {
  sales: [
    { href: "/dashboard", label: "Home", icon: "dashboard" },
    { href: "/find-clients", label: "Find", icon: "find" },
    { href: "/register", label: "Register", icon: "register", emphasis: true },
    { href: "/calls", label: "Calls", icon: "calls", badge: "calls_due" },
    { href: "/leads", label: "Customers", icon: "leads", badge: "leads_new" },
  ],
  developer: [
    { href: "/dashboard", label: "Home", icon: "dashboard" },
    { href: "/projects", label: "Work", icon: "projects", badge: "changes" },
    { href: "/tasks", label: "Tasks", icon: "tasks", badge: "tasks" },
    { href: "/announcements", label: "News", icon: "announcements", badge: "announcements" },
  ],
  manager: [
    { href: "/dashboard", label: "Home", icon: "dashboard" },
    { href: "/projects", label: "Projects", icon: "projects", badge: "to_assign" },
    { href: "/leads", label: "Customers", icon: "leads", badge: "leads_new" },
    { href: "/tasks", label: "Tasks", icon: "tasks", badge: "tasks" },
    { href: "/team/activity", label: "Team", icon: "activity", badge: "quiet_staff" },
  ],
  founder: [
    { href: "/dashboard", label: "Home", icon: "dashboard" },
    { href: "/payments", label: "Approve", icon: "payments", badge: "payments_approve" },
    { href: "/projects", label: "Projects", icon: "projects", badge: "to_assign" },
    { href: "/leads", label: "Customers", icon: "leads", badge: "leads_new" },
    { href: "/team/activity", label: "Team", icon: "activity", badge: "quiet_staff" },
  ],
};
