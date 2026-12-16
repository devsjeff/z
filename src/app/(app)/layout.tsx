import { cache, Suspense } from "react";
import Link from "next/link";
import { after } from "next/server";
import { ZepLogo } from "@/components/brand/zep-logo";
import { requireRealUser, requireUser } from "@/lib/auth/session";
import { ViewAsBanner, ViewAsSwitcher, type ViewAsOption } from "@/components/app-shell/view-as";
import { createClient } from "@/lib/supabase/server";
import { ROLE_LABELS } from "@/lib/domain/roles";
import { getServerEnv } from "@/lib/env";
import { initials } from "@/lib/format";
import { MOBILE_TABS, navFor, type NavItem } from "@/components/app-shell/nav-items";
import { MobileTabBar } from "@/components/app-shell/mobile-tab-bar";
import { getMyBadges } from "@/lib/queries/workspace";
import { SidebarNav } from "@/components/app-shell/sidebar-nav";
import { MobileNav } from "@/components/app-shell/mobile-nav";
import { UserMenu } from "@/components/app-shell/user-menu";
import { HelpAssistant } from "@/components/help/help-assistant";
import { NotificationBell } from "@/components/app-shell/notification-bell";
import type { CurrentUser } from "@/lib/auth/session";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  // Only the session is awaited here (cached per request). Everything else in
  // the shell streams in, so pages start rendering straight away.
  const user = await requireUser();
  const realUser = await requireRealUser();
  const items = navFor(user.role);
  const simulated = getServerEnv().paymentsMode === "simulated" && (user.role === "founder" || user.role === "manager");
  const tabs = user.role === "client" ? null : MOBILE_TABS[user.role];
  await recordPresence(realUser.id, Boolean(user.viewedBy));

  return (
    <div className="app-shell flex min-h-svh">
      <aside className="sticky top-0 hidden h-svh w-64 shrink-0 flex-col border-r border-white/[0.06] bg-sidebar lg:flex">
        <Link href="/dashboard" className="flex h-16 items-center border-b px-5" aria-label="ZEP home">
          <ZepLogo />
        </Link>
        <div className="flex-1 overflow-y-auto p-3">
          <Suspense fallback={<SidebarNav items={items} />}>
            <SidebarWithBadges items={items} />
          </Suspense>
        </div>
        <p className="shrink-0 border-t px-5 py-3 text-xs text-muted-foreground">
          Signed in as {ROLE_LABELS[user.role].toLowerCase()}
        </p>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 min-w-0 items-center gap-1 border-b border-white/[0.07] bg-background/65 px-2.5 backdrop-blur-xl sm:gap-2 sm:px-4 md:px-6">
          <Suspense fallback={<MobileNav items={items} agencyName={DEFAULT_AGENCY} />}>
            <MobileNavWithData items={items} />
          </Suspense>
          <Link href="/dashboard" className="lg:hidden" aria-label="ZEP home">
            <ZepLogo subtitle={null} />
          </Link>
          <span className="hidden truncate text-sm text-muted-foreground lg:block">
            <Suspense fallback={DEFAULT_AGENCY}>
              <AgencyAware render={(name) => name} />
            </Suspense>
          </span>
          <div className="ml-auto flex items-center gap-1">
            {realUser.role === "founder" && (
              <Suspense fallback={null}>
                <FounderViewAs currentId={user.viewedBy ? user.id : null} />
              </Suspense>
            )}
            <NotificationBell allHref="/notifications" />
            <UserMenu name={realUser.fullName} email={realUser.email} roleLabel={ROLE_LABELS[realUser.role]} initials={initials(realUser.fullName)} />
          </div>
        </header>
        {user.viewedBy && <ViewAsBanner name={user.fullName} role={user.role} phone={user.phone} id={user.id} />}
        {!user.viewedBy && (
          <Suspense fallback={null}>
            <ProfileBanner realUser={realUser} />
          </Suspense>
        )}
        {simulated && (
          <div className="border-b border-amber-200 bg-amber-50 px-4 py-1.5 text-center text-xs text-amber-900 md:px-6 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-200">
            Payments are in <strong>SIMULATED</strong> mode — no real money moves. Configure Razorpay to collect real payments.
          </div>
        )}
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 pb-28 md:px-8 md:py-8">{children}</main>
      </div>
      {tabs && (
        <Suspense fallback={<MobileTabBar tabs={tabs} />}>
          <TabsWithBadges tabs={tabs} />
        </Suspense>
      )}
      <HelpAssistant role={user.role} name={user.fullName} aboveTabs={Boolean(tabs)} />
    </div>
  );
}

const DEFAULT_AGENCY = "ZEP Tech Solution";

const getAgencyName = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase.from("app_settings").select("value").eq("key", "agency_name").maybeSingle();
  return typeof data?.value === "string" ? data.value : DEFAULT_AGENCY;
});

async function AgencyAware({ render }: { render: (name: string) => React.ReactNode }) {
  return render(await getAgencyName());
}

async function SidebarWithBadges({ items }: { items: NavItem[] }) {
  return <SidebarNav items={items} badges={await getMyBadges()} />;
}

async function MobileNavWithData({ items }: { items: NavItem[] }) {
  const [name, badges] = await Promise.all([getAgencyName(), getMyBadges()]);
  return <MobileNav items={items} agencyName={name} badges={badges} />;
}

async function TabsWithBadges({ tabs }: { tabs: (typeof MOBILE_TABS)["sales"] }) {
  return <MobileTabBar tabs={tabs} badges={await getMyBadges()} />;
}

/**
 * "Last seen" for the team activity view. Written after the response is sent
 * (never slows a page) and at most every few minutes per person per server.
 */
const lastPresence = ((globalThis as { __zepPresence?: Map<string, number> }).__zepPresence ??= new Map());
async function recordPresence(userId: string, viewingAs: boolean) {
  if (viewingAs) return;
  const now = Date.now();
  if ((lastPresence.get(userId) ?? 0) > now - 3 * 60_000) return;
  lastPresence.set(userId, now);
  if (lastPresence.size > 2000) lastPresence.clear();
  // Request APIs cannot be used inside after() in a layout: create the client first.
  const supabase = await createClient();
  after(async () => {
    await supabase.rpc("touch_last_seen");
  });
}

async function FounderViewAs({ currentId }: { currentId: string | null }) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("profiles")
    .select("id, full_name, role, phone")
    .eq("is_active", true)
    .in("role", ["manager", "developer", "sales"])
    .order("full_name");
  const people: ViewAsOption[] = (data ?? []).map((p) => ({ id: p.id, fullName: p.full_name, role: p.role as ViewAsOption["role"], phone: p.phone ?? null }));
  return <ViewAsSwitcher people={people} currentId={currentId} />;
}

async function ProfileBanner({ realUser }: { realUser: CurrentUser }) {
  const supabase = await createClient();
  // select("*") so this works before the city/district migration is applied.
  const { data } = await supabase.from("profiles").select("*").eq("id", realUser.id).maybeSingle();
  const me = data as { phone?: string | null; city?: string | null; district?: string | null } | null;
  const needsArea = realUser.role === "developer" || realUser.role === "sales";
  const incomplete = me !== null && ((realUser.role !== "founder" && !me.phone) || (needsArea && "city" in me && (!me.city || !me.district)));
  if (!incomplete) return null;
  return (
    <Link href="/settings" className="block border-b border-amber-500/40 bg-amber-500/10 px-4 py-2 text-center text-sm hover:underline md:px-6">
      Please complete your profile: add your phone number{needsArea ? ", city and district" : ""}. →
    </Link>
  );
}
