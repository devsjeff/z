import { DatabaseZap } from "lucide-react";

/** True when a query failed because a newer migration has not been applied yet. */
export function isMissingSchema(error: { code?: string } | null | undefined): boolean {
  return Boolean(error && ["PGRST205", "PGRST202", "42P01", "42703", "42883", "PGRST204"].includes(error.code ?? ""));
}

export function DbUpdateNotice({ feature }: { feature: string }) {
  return (
    <div className="flex gap-3 rounded-2xl border border-amber-800/70 bg-amber-950/50 p-5 text-amber-100">
      <DatabaseZap className="mt-0.5 size-5 shrink-0 text-amber-300" />
      <div className="grid gap-1 text-sm">
        <p className="font-semibold">{feature} needs the latest database update</p>
        <p className="text-amber-200/80">
          The app is newer than your Supabase database. On the computer that manages the project, run{" "}
          <code className="rounded bg-black/30 px-1.5 py-0.5 font-mono">npx supabase db push</code> and reload this page. No data is lost.
        </p>
      </div>
    </div>
  );
}
