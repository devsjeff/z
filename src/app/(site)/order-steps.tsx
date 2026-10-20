import Link from "next/link";
import { Check } from "lucide-react";
import { cn } from "cn";

const STEPS = ["Choose package", "Browse sample designs", "Send an enquiry", "Review written quote"] as const;

/**
 * "Where am I?" indicator for the public enquiry journey:
 * Pricing → Designs (with ?package=) → Enquiry → Written quote.
 * Earlier steps link back so the customer can change their choice.
 */
export function OrderSteps({ current, packageSlug, designId }: { current: 1 | 2 | 3 | 4; packageSlug?: string; designId?: string }) {
  const hrefFor = (step: number): string | null => {
    if (step === 1) return "/pricing";
    if (step === 2 && packageSlug) return `/designs?package=${packageSlug}${designId ? `&design=${designId}` : ""}`;
    if (step === 3 && packageSlug) return `/contact?service=website&package=${packageSlug}${designId ? `&design=${designId}` : ""}#form`;
    return null;
  };
  return (
    <nav aria-label="Website enquiry progress" className="mx-auto w-full max-w-3xl">
      <ol className="grid grid-cols-4 gap-2">
        {STEPS.map((label, i) => {
          const step = i + 1;
          const done = step < current;
          const here = step === current;
          const href = done ? hrefFor(step) : null;
          const inner = (
            <>
              <span
                className={cn(
                  "flex size-8 items-center justify-center rounded-full border text-sm font-bold",
                  done && "border-primary bg-primary text-primary-foreground",
                  here && "border-primary text-primary",
                  !done && !here && "border-white/20 text-white/45",
                )}
              >
                {done ? <Check className="size-4" /> : step}
              </span>
              <span className={cn("text-center text-[11px] leading-tight sm:text-xs", here ? "font-semibold text-white" : "text-white/55")}>{label}</span>
            </>
          );
          return (
            <li key={label} aria-current={here ? "step" : undefined}>
              {href ? (
                <Link href={href} className="grid justify-items-center gap-1.5 rounded-lg hover:opacity-80">
                  {inner}
                </Link>
              ) : (
                <div className="grid justify-items-center gap-1.5">{inner}</div>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
