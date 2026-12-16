"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  BarChart3,
  BriefcaseBusiness,
  ChevronDown,
  BookOpen,
  CircleAlert,
  FileText,
  FolderKanban,
  Globe,
  ShieldAlert,
  Headset,
  Inbox,
  LayoutDashboard,
  LayoutTemplate,
  PanelLeft,
  type LucideIcon,
  PlusCircle,
  ReceiptText,
  ScrollText,
  Settings,
  Undo2,
  Users,
  Wallet,
  HandCoins,
  PhoneCall,
  ListChecks,
  Megaphone,
  Activity,
  MapPinned,
  Compass,
  UserPlus,
} from "lucide-react";
import { cn } from "cn";
import { badgeFor, type NavIcon, type NavItem } from "./nav-items";

const ICONS: Record<NavIcon, LucideIcon> = {
  dashboard: LayoutDashboard,
  projects: FolderKanban,
  new: PlusCircle,
  payments: ReceiptText,
  refunds: Undo2,
  issues: CircleAlert,
  reports: BarChart3,
  team: Users,
  audit: ScrollText,
  settings: Settings,
  help: BookOpen,
  templates: LayoutTemplate,
  support: Headset,
  leads: Inbox,
  website: Globe,
  shield: ShieldAlert,
  quotes: FileText,
  control: PanelLeft,
  applications: BriefcaseBusiness,
  earnings: Wallet,
  payouts: HandCoins,
  calls: PhoneCall,
  tasks: ListChecks,
  announcements: Megaphone,
  activity: Activity,
  find: MapPinned,
  register: UserPlus,
  guide: Compass,
};

export function navIcon(icon: NavIcon): LucideIcon {
  return ICONS[icon];
}

/** Red count bubble (99+ max). */
export function CountBubble({ count, className }: { count: number; className?: string }) {
  if (count <= 0) return null;
  return (
    <span className={cn("min-w-6 rounded-full bg-red-500 px-1.5 py-0.5 text-center text-xs leading-none font-black text-white tabular-nums", className)}>
      {count > 99 ? "99+" : count}
    </span>
  );
}

const SECTION_ORDER: NavItem["section"][] = ["Projects", "Customers", "Payments", "Templates", "Reports", "Team", "More"];
const SECTION_ICONS: Partial<Record<NavItem["section"], LucideIcon>> = {
  Projects: FolderKanban,
  Customers: Users,
  Payments: ReceiptText,
  Templates: LayoutTemplate,
  Reports: BarChart3,
  Team: BriefcaseBusiness,
  More: Settings,
};

function sectionId(section: string) {
  return `nav-section-${section.toLowerCase()}`;
}

export function SidebarNav(props: { items: NavItem[]; onNavigate?: () => void; badges?: Record<string, number> }) {
  const pathname = usePathname();
  return <SidebarNavContent key={pathname} {...props} pathname={pathname} />;
}

function SidebarNavContent({
  items,
  onNavigate,
  pathname,
  badges,
}: {
  items: NavItem[];
  onNavigate?: () => void;
  pathname: string;
  badges?: Record<string, number>;
}) {
  // Pick the most specific matching item so /projects/new does not also highlight /projects.
  const active = items
    .filter((i) => i.href !== "/" && (pathname === i.href || pathname.startsWith(`${i.href}/`)))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;

  const top = items.filter((item) => item.section === "Overview");
  const sections = SECTION_ORDER.filter((section) => items.some((item) => item.section === section));
  const currentSection = sections.find((section) =>
    items.some((item) => item.section === section && item.href !== "/" && (pathname === item.href || pathname.startsWith(`${item.href}/`))),
  ) ?? null;
  const [openSection, setOpenSection] = useState<NavItem["section"] | null>(currentSection);

  return (
    <nav aria-label="Main" className="grid content-start gap-2">
      {top.map((item) => (
        <NavLink key={item.href} item={item} active={item.href === active} onNavigate={onNavigate} count={badgeFor(item, badges)} big />
      ))}
      {sections.map((section) => {
        const SectionIcon = SECTION_ICONS[section] ?? LayoutDashboard;
        const expanded = openSection === section;
        const sectionItems = items.filter((item) => item.section === section);
        const sectionCount = sectionItems.reduce((sum, item) => sum + badgeFor(item, badges), 0);
        return (
          <section key={section} className="min-w-0">
            <button
              type="button"
              aria-expanded={expanded}
              aria-controls={expanded ? sectionId(section) : undefined}
              onClick={() => setOpenSection(expanded ? null : section)}
              className={cn(
                "flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-semibold transition-colors",
                expanded ? "bg-sidebar-accent text-sidebar-foreground" : "text-sidebar-foreground/75 hover:bg-sidebar-accent hover:text-sidebar-foreground",
              )}
            >
              <SectionIcon className="size-4 shrink-0 text-primary/90" />
              <span className="min-w-0 flex-1">{section}</span>
              {sectionCount > 0 ? <CountBubble count={sectionCount} /> : <span className="text-xs font-normal text-muted-foreground">{sectionItems.length}</span>}
              <ChevronDown className={cn("size-4 shrink-0 transition-transform", expanded && "rotate-180")} aria-hidden="true" />
            </button>
            {expanded && (
              <div id={sectionId(section)} className="mt-1 grid gap-1 border-l border-sidebar-border py-1 pl-2 ml-5">
                {sectionItems.map((item) => (
                  <NavLink key={`${item.href}-${item.label}`} item={item} active={item.href === active} onNavigate={onNavigate} count={badgeFor(item, badges)} />
                ))}
              </div>
            )}
          </section>
        );
      })}
    </nav>
  );
}

function NavLink({ item, active, onNavigate, count = 0, big = false }: { item: NavItem; active: boolean; onNavigate?: () => void; count?: number; big?: boolean }) {
  const Icon = ICONS[item.icon];
  return (
    <Link
      href={item.href}
      // Prefetch only the everyday pages at the top. Prefetching the whole menu
      // costs a server round trip per link on every page view.
      prefetch={item.section === "Overview" ? "auto" : false}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      className={cn(
        "group relative flex min-h-10 min-w-0 items-center gap-3 rounded-xl border border-transparent px-3 py-2 text-sm font-medium transition-colors",
        active ? "bg-primary/12 text-primary before:absolute before:top-2 before:bottom-2 before:left-0 before:w-0.5 before:rounded-full before:bg-primary" : "text-sidebar-foreground/70 hover:bg-white/5 hover:text-sidebar-foreground",
      )}
    >
      <Icon className={cn("shrink-0 transition-transform", big ? "size-5" : "size-4", active ? "text-primary" : "group-hover:scale-105")} />
      <span className={cn("min-w-0 flex-1 break-words", big && "text-[0.95rem] font-bold")}>{item.label}</span>
      <CountBubble count={count} />
    </Link>
  );
}
