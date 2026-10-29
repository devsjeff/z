import Link from "next/link";
import { KeyRound, LogOut } from "lucide-react";
import { requireClient } from "@/lib/auth/session";
import { mustChangePassword } from "@/lib/auth/first-password";
import { createClient } from "@/lib/supabase/server";
import { signOutAction } from "@/app/(auth)/actions";
import { ZepLogo } from "@/components/brand/zep-logo";
import { HelpAssistant } from "@/components/help/help-assistant";
import { Button } from "@/components/ui/button";
import { PortalNav } from "./portal-nav";
import { NotificationBell } from "@/components/app-shell/notification-bell";

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const user = await requireClient();
  const { data: auth } = await (await createClient()).auth.getUser();
  const changePassword = mustChangePassword(auth.user);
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
            <NotificationBell allHref="/portal/notifications" />
            <span className="hidden text-sm text-muted-foreground md:inline">{user.fullName}</span>
            <form action={signOutAction}>
              <Button type="submit" variant="ghost" size="icon" className="size-10 sm:w-auto sm:px-3" aria-label="Sign out">
                <LogOut /> <span className="hidden sm:inline">Sign out</span>
              </Button>
            </form>
          </div>
        </div>
      </header>
      {changePassword && (
        <div className="border-b border-amber-500/40 bg-amber-500/10">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-3 px-4 py-3 text-sm">
            <KeyRound className="size-5 shrink-0 text-amber-600" aria-hidden="true" />
            <p className="min-w-0 flex-1">
              <strong>You are using your phone number as password.</strong> Set your own password to keep your project and payments safe.
            </p>
            <Button asChild size="sm">
              <Link href="/portal/account#password">Change password</Link>
            </Button>
          </div>
        </div>
      )}
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 pb-24">{children}</main>
      <footer className="border-t px-4 py-6 text-center text-xs text-muted-foreground">
        ZEP Tech Solution · Need help? Raise a request from Support — we reply here and notify you.
      </footer>
      <HelpAssistant role="client" name={user.fullName} />
    </div>
  );
}
