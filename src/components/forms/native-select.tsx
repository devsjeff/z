import { ChevronDown } from "lucide-react";
import { cn } from "cn";

/**
 * Accessible native <select> styled to match the inputs. Works without
 * JavaScript, which keeps filter forms simple (plain GET forms).
 */
export function NativeSelect({ className, children, ...props }: React.ComponentProps<"select">) {
  return (
    <div className={cn("group relative", className)}>
      <select
        data-slot="native-select"
        className="h-10 w-full min-w-0 appearance-none rounded-lg border border-input bg-secondary/40 py-1 pr-10 pl-3 text-sm transition-colors outline-none hover:border-primary/40 hover:bg-accent/60 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive dark:bg-input/30"
        {...props}
      >
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-foreground/75 transition-colors group-hover:text-primary group-focus-within:text-primary" />
    </div>
  );
}
