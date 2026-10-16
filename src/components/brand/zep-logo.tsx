import { cn } from "cn";

/**
 * ZEP mark: a bold geometric "Z" in electric blue → cyan on deep navy, with
 * code brackets and a lime rising arrow ("we build, you grow").
 * Keep in sync with ZEP_MARK_SVG (favicon, app icons, share image).
 */
export function ZepMark({ className, title = "ZEP" }: { className?: string; title?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={cn("size-8 shrink-0", className)} role="img" aria-label={title}>
      <defs>
        <linearGradient id="zep-bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#1d2f86" />
          <stop offset="1" stopColor="#0a1033" />
        </linearGradient>
        <linearGradient id="zep-z" x1="0" y1="1" x2="1" y2="0">
          <stop offset="0" stopColor="#2f6bff" />
          <stop offset="1" stopColor="#22d3ee" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="15" fill="url(#zep-bg)" />
      <rect x="1" y="1" width="62" height="31" rx="14" fill="#ffffff" opacity="0.06" />
      <path d="M12 27 L7.5 32 L12 37 M52 27 L56.5 32 L52 37" fill="none" stroke="#22d3ee" strokeOpacity="0.7" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M17 15 H47 V21.5 L27.5 42.5 H47 V49 H17 V42.5 L36.5 21.5 H17 Z" fill="url(#zep-z)" />
      <path d="M19 47 L48.5 17.5" stroke="#c6f432" strokeWidth="3.4" strokeLinecap="round" />
      <path d="M40.5 16 H50 V25.5" fill="none" stroke="#c6f432" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** The same mark as a standalone SVG document (favicon, app icons, share images). */
export const ZEP_MARK_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs><linearGradient id="b" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1d2f86"/><stop offset="1" stop-color="#0a1033"/></linearGradient><linearGradient id="z" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#2f6bff"/><stop offset="1" stop-color="#22d3ee"/></linearGradient></defs><rect width="64" height="64" rx="15" fill="url(#b)"/><rect x="1" y="1" width="62" height="31" rx="14" fill="#ffffff" opacity="0.06"/><path d="M12 27 L7.5 32 L12 37 M52 27 L56.5 32 L52 37" fill="none" stroke="#22d3ee" stroke-opacity="0.7" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/><path d="M17 15 H47 V21.5 L27.5 42.5 H47 V49 H17 V42.5 L36.5 21.5 H17 Z" fill="url(#z)"/><path d="M19 47 L48.5 17.5" stroke="#c6f432" stroke-width="3.4" stroke-linecap="round"/><path d="M40.5 16 H50 V25.5" fill="none" stroke="#c6f432" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

/** Mark + "ZEP" wordmark, as on the ZEP Tech Solution website. */
export function ZepLogo({ className, subtitle = "Tech Solution", size = "md" }: { className?: string; subtitle?: string | null; size?: "md" | "lg" }) {
  return (
    <span className={cn("flex items-center gap-2.5", className)}>
      <ZepMark className={size === "lg" ? "size-11" : "size-8"} />
      <span className="grid leading-none">
        <span className={cn("font-black tracking-tight", size === "lg" ? "text-2xl" : "text-lg")}>ZEP</span>
        {subtitle && (
          <span className="mt-0.5 text-[10px] font-semibold tracking-[0.18em] uppercase">
            <span className="text-primary">{subtitle.split(" ")[0]}</span> {subtitle.split(" ").slice(1).join(" ")}
          </span>
        )}
      </span>
    </span>
  );
}
