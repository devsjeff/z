import Link from "next/link";
import { Bell, Building2 } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { ROLE_LABELS } from "@/lib/domain/roles";
import { getServerEnv } from "@/lib/env";
import { initials } from "@/lib/format";
import { navFor } from "@/components/app-shell/nav-items";
import { SidebarNav } from "@/components/app-shell/sidebar-nav";
import { MobileNav } from "@/components/app-shell/mobile-nav";
import { UserMenu } from "@/components/app-shell/user-menu";
import { HelpAssistant } from "@/components/help/help-assistant";
import { Button } from "@/components/ui/button";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const supabase = await createClient();
  const [{ count: unread }, { data: agency }] = await Promise.all([
    supabase.from("notifications").select("id", { count: "exact", head: true }).is("read_at", null),
    supabase.from("app_settings").select("value").eq("key", "agency_name").maybeSingle(),
  ]);
  const agencyName = typeof agency?.value === "string" ? agency.value : "Agency Ops";
  const items = navFor(user.role);
  const simulated = getServerEnv().paymentsMode === "simulated" && (user.role === "founder" || user.role === "manager");

  return (
    <div className="flex min-h-svh">
      <aside className="sticky top-0 hidden h-svh w-64 shrink-0 flex-col border-r bg-sidebar lg:flex">
        <Link href="/dashboard" className="flex h-14 items-center gap-2 border-b px-5 font-semibold">
          <span className="flex size-7 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <Building2 className="size-4" />
          </span>
          <span className="truncate">{agencyName}</span>
        </Link>
        <div className="flex-1 overflow-y-auto p-3">
          <SidebarNav items={items} />
        </div>
        <p className="border-t px-5 py-3 text-xs text-muted-foreground">
          Signed in as {ROLE_LABELS[user.role].toLowerCase()}
        </p>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b bg-background/85 px-4 backdrop-blur md:px-6">
          <MobileNav items={items} agencyName={agencyName} />
          <span className="font-semibold lg:hidden">{agencyName}</span>
          <div className="ml-auto flex items-center gap-1">
            <Button variant="ghost" size="icon" asChild aria-label={`Notifications${unread ? ` (${unread} unread)` : ""}`}>
              <Link href="/notifications" className="relative">
                <Bell />
                {unread ? (
                  <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-semibold text-white">
                    {unread > 99 ? "99+" : unread}
                  </span>
                ) : null}
              </Link>
            </Button>
            <UserMenu name={user.fullName} email={user.email} roleLabel={ROLE_LABELS[user.role]} initials={initials(user.fullName)} />
          </div>
        </header>
        {simulated && (
          <div className="border-b border-amber-200 bg-amber-50 px-4 py-1.5 text-center text-xs text-amber-900 md:px-6 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-200">
            Payments are in <strong>SIMULATED</strong> mode — no real money moves. Configure Razorpay to collect real payments.
          </div>
        )}
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 pb-24 md:px-6">{children}</main>
      </div>
      <HelpAssistant role={user.role} name={user.fullName} />
    </div>
  );
}
