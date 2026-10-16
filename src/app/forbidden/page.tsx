import type { Metadata } from "next";
import Link from "next/link";
import { ShieldX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { signOutAction } from "@/app/(auth)/actions";

export const metadata: Metadata = { title: "Access denied" };

const REASONS: Record<string, { title: string; body: string }> = {
  inactive: {
    title: "Your account is deactivated",
    body: "Your access has been switched off by the founder. If you think this is a mistake, contact them directly.",
  },
  "no-profile": {
    title: "Your account is not set up",
    body: "You are signed in, but no staff profile exists for this account. Ask the founder to invite you from the Team page.",
  },
};

export default async function ForbiddenPage({ searchParams }: PageProps<"/forbidden">) {
  const { reason } = await searchParams;
  const info = (typeof reason === "string" && REASONS[reason]) || {
    title: "You don't have access to this page",
    body: "This page or record is restricted to other roles or to the people working on it. If you need access, ask your manager or founder.",
  };
  return (
    <main className="flex min-h-svh items-center justify-center p-6">
      <div className="max-w-md text-center">
        <span className="mx-auto mb-4 flex size-12 items-center justify-center rounded-full bg-destructive/10">
          <ShieldX className="size-6 text-destructive" />
        </span>
        <h1 className="text-xl font-semibold">{info.title}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{info.body}</p>
        <div className="mt-6 flex justify-center gap-2">
          {typeof reason === "string" && REASONS[reason] ? (
            <form action={signOutAction}>
              <Button type="submit" variant="outline">Sign out</Button>
            </form>
          ) : (
            <Button asChild>
              <Link href="/dashboard">Go to dashboard</Link>
            </Button>
          )}
        </div>
      </div>
    </main>
  );
}
