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

  return (
    <nav aria-label="Main" className="grid gap-0.5">
      {items.map((item) => {
        const Icon = ICONS[item.icon];
        const isActive = item.href === active;
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            aria-current={isActive ? "page" : undefined}
            className={cn(
              "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
              isActive
                ? "bg-primary/10 text-primary"
                : "text-sidebar-foreground/75 hover:bg-sidebar-accent hover:text-sidebar-foreground",
            )}
          >
            <Icon className="size-4 shrink-0" />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
