"use client";

import { useEffect } from "react";
import Link from "next/link";
import { AlertTriangle, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";

/**
 * Error boundary inside the app shell: if one page fails, the sidebar and the
 * rest of the portal keep working. Never shows internal messages or stack traces.
 */
export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error("[page error]", error.digest ?? "no-digest");
  }, [error]);

  return (
    <div className="flex min-h-[50svh] items-center justify-center p-6">
      <div className="grid max-w-md justify-items-center gap-3 text-center">
        <span className="flex size-12 items-center justify-center rounded-full bg-destructive/10">
          <AlertTriangle className="size-6 text-destructive" />
        </span>
        <h1 className="text-xl font-semibold">This page could not be loaded</h1>
        <p className="text-sm text-muted-foreground">
          Try again. If it keeps happening, raise a support request and include this reference:
          <span className="mt-1 block font-mono text-xs">{error.digest ?? "n/a"}</span>
        </p>
        <div className="flex flex-wrap justify-center gap-2 pt-2">
          <Button onClick={reset}>
            <RotateCcw /> Try again
          </Button>
          <Button variant="outline" asChild>
            <Link href="/portal">Back to my projects</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
