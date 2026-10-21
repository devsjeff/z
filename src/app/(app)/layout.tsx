import Link from "next/link";
import { Bell } from "lucide-react";
import { ZepLogo } from "@/components/brand/zep-logo";
import { requireRealUser, requireUser } from "@/lib/auth/session";
import { ViewAsBanner, ViewAsSwitcher, type ViewAsOption } from "@/components/app-shell/view-as";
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
  const realUser = await requireRealUser();
  const supabase = await createClient();
  const [{ count: unread }, { data: agency }, viewAsPeople, { data: meRow }] = await Promise.all([
    supabase.from("notifications").select("id", { count: "exact", head: true }).is("read_at", null),
    supabase.from("app_settings").select("value").eq("key", "agency_name").maybeSingle(),
    realUser.role === "founder"
      ? supabase.from("profiles").select("id, full_name, role, phone").eq("is_active", true).in("role", ["manager", "developer", "sales"]).order("full_name")
      : Promise.resolve({ data: [] as { id: string; full_name: string; role: string; phone: string | null }[] }),
    // select("*") so this works before the city/district migration is applied.
    supabase.from("profiles").select("*").eq("id", realUser.id).maybeSingle(),
  ]);
  const me = meRow as { phone?: string | null; city?: string | null; district?: string | null } | null;
  const profileIncomplete =
    me !== null &&
    ((realUser.role !== "founder" && !me.phone) || ((realUser.role === "developer" || realUser.role === "sales") && "city" in me && (!me.city || !me.district)));
  const viewOptions: ViewAsOption[] = (viewAsPeople.data ?? []).map((p) => ({
    id: p.id,
    fullName: p.full_name,
    role: p.role as ViewAsOption["role"],
    phone: p.phone ?? null,
  }));
  const agencyName = typeof agency?.value === "string" ? agency.value : "ZEP Tech Solution";
  const items = navFor(user.role);
  const simulated = getServerEnv().paymentsMode === "simulated" && (user.role === "founder" || user.role === "manager");

  return (
    <div className="flex min-h-svh">
      <aside className="sticky top-0 hidden h-svh w-64 shrink-0 flex-col border-r bg-sidebar lg:flex">
        <Link href="/dashboard" className="flex h-16 items-center border-b px-5" aria-label="ZEP home">
          <ZepLogo />
        </Link>
        <div className="flex-1 overflow-y-auto p-3">
          <SidebarNav items={items} />
        </div>
        <p className="shrink-0 border-t px-5 py-3 text-xs text-muted-foreground">
          Signed in as {ROLE_LABELS[user.role].toLowerCase()}
        </p>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 min-w-0 items-center gap-1 border-b bg-background/80 px-2.5 backdrop-blur sm:gap-2 sm:px-4 md:px-6">
          <MobileNav items={items} agencyName={agencyName} />
          <Link href="/dashboard" className="lg:hidden" aria-label="ZEP home">
            <ZepLogo subtitle={null} />
          </Link>
          <span className="hidden truncate text-sm text-muted-foreground lg:block">{agencyName}</span>
          <div className="ml-auto flex items-center gap-1">
            {realUser.role === "founder" && <ViewAsSwitcher people={viewOptions} currentId={user.viewedBy ? user.id : null} />}
            <Button variant="ghost" size="icon" className="size-10" asChild aria-label={`Notifications${unread ? ` (${unread} unread)` : ""}`}>
              <Link href="/notifications" className="relative">
                <Bell />
                {unread ? (
                  <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-semibold text-white">
                    {unread > 99 ? "99+" : unread}
                  </span>
                ) : null}
              </Link>
            </Button>
            <UserMenu name={realUser.fullName} email={realUser.email} roleLabel={ROLE_LABELS[realUser.role]} initials={initials(realUser.fullName)} />
          </div>
        </header>
        {user.viewedBy && <ViewAsBanner name={user.fullName} role={user.role} phone={user.phone} id={user.id} />}
        {profileIncomplete && !user.viewedBy && (
          <Link href="/settings" className="block border-b border-amber-500/40 bg-amber-500/10 px-4 py-2 text-center text-sm hover:underline md:px-6">
            Please complete your profile: add your phone number{realUser.role === "developer" || realUser.role === "sales" ? ", city and district" : ""}. →
          </Link>
        )}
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
