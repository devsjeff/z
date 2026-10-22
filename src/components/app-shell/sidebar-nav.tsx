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
} from "lucide-react";
import { cn } from "cn";
import type { NavIcon, NavItem } from "./nav-items";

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
};

const SECTION_ORDER: NavItem["section"][] = ["Projects", "Clients", "Payments", "Templates", "Reports", "Team", "More"];
const SECTION_ICONS: Partial<Record<NavItem["section"], LucideIcon>> = {
  Projects: FolderKanban,
  Clients: Users,
  Payments: ReceiptText,
  Templates: LayoutTemplate,
  Reports: BarChart3,
  Team: BriefcaseBusiness,
  More: Settings,
};

function sectionId(section: string) {
  return `nav-section-${section.toLowerCase()}`;
}

export function SidebarNav(props: { items: NavItem[]; onNavigate?: () => void }) {
  const pathname = usePathname();
  return <SidebarNavContent key={pathname} {...props} pathname={pathname} />;
}

function SidebarNavContent({ items, onNavigate, pathname }: { items: NavItem[]; onNavigate?: () => void; pathname: string }) {
  // Pick the most specific matching item so /projects/new does not also highlight /projects.
  const active = items
    .filter((i) => i.href !== "/" && (pathname === i.href || pathname.startsWith(`${i.href}/`)))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;

  const dashboard = items.find((item) => item.section === "Overview");
  const sections = SECTION_ORDER.filter((section) => items.some((item) => item.section === section));
  const currentSection = sections.find((section) =>
    items.some((item) => item.section === section && item.href !== "/" && (pathname === item.href || pathname.startsWith(`${item.href}/`))),
  ) ?? null;
  const [openSection, setOpenSection] = useState<NavItem["section"] | null>(currentSection);

  return (
    <nav aria-label="Main" className="grid content-start gap-2">
      {dashboard && <NavLink item={dashboard} active={dashboard.href === active} onNavigate={onNavigate} />}
      {sections.map((section) => {
        const SectionIcon = SECTION_ICONS[section] ?? LayoutDashboard;
        const expanded = openSection === section;
        const sectionItems = items.filter((item) => item.section === section);
        return (
          <section key={section} className="min-w-0">
            <button
              type="button"
              aria-expanded={expanded}
              aria-controls={expanded ? sectionId(section) : undefined}
              onClick={() => setOpenSection(expanded ? null : section)}
              className={cn(
                "flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-left text-sm font-semibold transition-colors",
                expanded ? "bg-sidebar-accent text-sidebar-foreground" : "text-sidebar-foreground/75 hover:bg-sidebar-accent hover:text-sidebar-foreground",
              )}
            >
              <SectionIcon className="size-4 shrink-0 text-primary/90" />
              <span className="min-w-0 flex-1">{section}</span>
              <span className="text-xs font-normal text-muted-foreground">{sectionItems.length}</span>
              <ChevronDown className={cn("size-4 shrink-0 transition-transform", expanded && "rotate-180")} aria-hidden="true" />
            </button>
            {expanded && (
              <div id={sectionId(section)} className="mt-1 grid gap-1 border-l border-sidebar-border py-1 pl-2 ml-5">
                {sectionItems.map((item) => (
                  <NavLink key={`${item.href}-${item.label}`} item={item} active={item.href === active} onNavigate={onNavigate} />
                ))}
              </div>
            )}
          </section>
        );
      })}
    </nav>
  );
}

function NavLink({ item, active, onNavigate }: { item: NavItem; active: boolean; onNavigate?: () => void }) {
  const Icon = ICONS[item.icon];
  return (
    <Link
      href={item.href}
      prefetch={false}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      className={cn(
        "group flex min-h-10 min-w-0 items-center gap-3 rounded-lg border border-transparent px-3 py-2 text-sm font-medium transition-colors",
        active ? "border-primary/10 bg-primary/10 text-primary shadow-xs" : "text-sidebar-foreground/75 hover:bg-sidebar-accent hover:text-sidebar-foreground",
      )}
    >
      <Icon className={cn("size-4 shrink-0 transition-transform", active ? "text-primary" : "group-hover:scale-105")} />
      <span className="min-w-0 break-words">{item.label}</span>
    </Link>
  );
}
