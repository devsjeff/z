import { CheckCircle2, Circle } from "lucide-react";
import { cn } from "cn";
import type { JourneyStep } from "@/lib/domain/payments";

/** Staff and sales: the money's path for one project, step by step. */
export function MoneyJourney({ steps }: { steps: JourneyStep[] }) {
  const next = steps.findIndex((s) => !s.done);
  return (
    <ol className="grid gap-1.5 rounded-lg border p-3" aria-label="Money journey">
      {steps.map((s, i) => (
        <li key={s.key} className={cn("flex gap-2 text-sm", i === next && "font-semibold")}>
          {s.done ? <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-500" /> : <Circle className={cn("mt-0.5 size-4 shrink-0", i === next ? "text-primary" : "text-muted-foreground")} />}
          <span className="grid">
            <span className={cn(!s.done && i !== next && "text-muted-foreground")}>{s.title}</span>
            {i === next && <span className="text-xs font-normal text-muted-foreground">{s.detail}</span>}
          </span>
        </li>
      ))}
    </ol>
  );
}
