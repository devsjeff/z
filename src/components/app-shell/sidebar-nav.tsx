"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  BriefcaseBusiness,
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
};

export function SidebarNav({ items, onNavigate }: { items: NavItem[]; onNavigate?: () => void }) {
  const pathname = usePathname();
  // Pick the most specific matching item so /projects/new does not also highlight /projects.
  const active = items
    .filter((i) => i.href !== "/" && (pathname === i.href || pathname.startsWith(`${i.href}/`)))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;

  const sections = [...new Set(items.map((item) => item.section))];

  return (
    <nav aria-label="Main" className="grid gap-4">
      {sections.map((section) => (
        <div key={section} className="grid gap-1">
          <h2 className="text-muted-foreground/75 px-3 pt-1 text-[10px] font-semibold tracking-[0.16em] uppercase">{section}</h2>
          {items
            .filter((item) => item.section === section)
            .map((item) => {
              const Icon = ICONS[item.icon];
              const isActive = item.href === active;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  prefetch={false}
                  onClick={onNavigate}
                  aria-current={isActive ? "page" : undefined}
                  className={cn(
                    "group flex items-center gap-3 rounded-lg border border-transparent px-3 py-2 text-sm font-medium transition-colors",
                    isActive
                      ? "border-primary/10 bg-primary/10 text-primary shadow-xs"
                      : "text-sidebar-foreground/75 hover:bg-sidebar-accent hover:text-sidebar-foreground",
                  )}
                >
                  <Icon
                    className={cn("size-4 shrink-0 transition-transform", isActive ? "text-primary" : "group-hover:scale-105")}
                  />
                  {item.label}
                </Link>
              );
            })}
        </div>
      ))}
    </nav>
  );
}
