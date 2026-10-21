import Link from "next/link";
import { Bell, LogOut } from "lucide-react";
import { requireClient } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { signOutAction } from "@/app/(auth)/actions";
import { ZepLogo } from "@/components/brand/zep-logo";
import { HelpAssistant } from "@/components/help/help-assistant";
import { Button } from "@/components/ui/button";
import { PortalNav } from "./portal-nav";

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const user = await requireClient();
  const supabase = await createClient();
  const { count: unread } = await supabase.from("notifications").select("id", { count: "exact", head: true }).is("read_at", null);
  return (
    <div className="flex min-h-svh flex-col">
      <header className="sticky top-0 z-30 border-b bg-background/85 backdrop-blur">
        <div className="mx-auto flex h-16 min-w-0 max-w-6xl items-center gap-2 px-3 sm:gap-4 sm:px-4">
          <Link href="/portal" aria-label="ZEP client portal">
            <ZepLogo subtitle="Client portal" />
          </Link>
          <PortalNav mobile />
          <PortalNav />
          <div className="ml-auto flex shrink-0 items-center gap-1">
            <Button variant="ghost" size="icon" className="size-10" asChild aria-label={`Notifications${unread ? ` (${unread} unread)` : ""}`}>
              <Link href="/portal/notifications" className="relative">
                <Bell />
                {unread ? (
                  <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-semibold text-white">
                    {unread > 99 ? "99+" : unread}
                  </span>
                ) : null}
              </Link>
            </Button>
            <span className="hidden text-sm text-muted-foreground md:inline">{user.fullName}</span>
            <form action={signOutAction}>
              <Button type="submit" variant="ghost" size="icon" className="size-10 sm:w-auto sm:px-3" aria-label="Sign out">
                <LogOut /> <span className="hidden sm:inline">Sign out</span>
              </Button>
            </form>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 pb-24">{children}</main>
      <footer className="border-t px-4 py-6 text-center text-xs text-muted-foreground">
        ZEP Tech Solution · Need help? Raise a request from Support — we reply here and notify you.
      </footer>
      <HelpAssistant role="client" name={user.fullName} />
    </div>
  );
}
