import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, BriefcaseBusiness, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";

export const metadata: Metadata = { title: "Choose how to sign in" };

export default async function LoginChooserPage({ searchParams }: PageProps<"/login/choose">) {
  const params = await searchParams;
  const passwordChanged = params.passwordChanged === "1";

  return (
    <div className="grid gap-6">
      <div className="grid gap-2">
        <h1 className="text-3xl font-black tracking-tight">Choose how to sign in</h1>
        <p className="text-sm text-muted-foreground">Select the account you want to use.</p>
      </div>
      {passwordChanged && (
        <Alert role="status">
          <AlertDescription>Your password was changed and you were signed out on all devices. Choose the matching account to sign in again.</AlertDescription>
        </Alert>
      )}
      <div className="grid gap-3">
        <Button asChild size="lg" className="h-14 justify-between text-base">
          <Link href="/login?for=client">
            <span className="inline-flex items-center gap-3"><UserRound /> Client login</span>
            <ArrowRight />
          </Link>
        </Button>
        <Button asChild size="lg" variant="outline" className="h-14 justify-between text-base">
          <Link href="/login">
            <span className="inline-flex items-center gap-3"><BriefcaseBusiness /> Team login</span>
            <ArrowRight />
          </Link>
        </Button>
      </div>
      <p className="text-center text-sm text-muted-foreground">
        New client?{" "}
        <Link href="/create-account" className="font-bold text-primary underline-offset-4 hover:underline">
          Create or set up your client account
        </Link>
      </p>
    </div>
  );
}
