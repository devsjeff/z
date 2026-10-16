import { cn } from "cn";

/** ZEP mark: geometric "Z" with code brackets and a rising arrow, in navy / electric blue / cyan. */
export function ZepMark({ className, title = "ZEP" }: { className?: string; title?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={cn("size-8 shrink-0", className)} role="img" aria-label={title}>
      <defs>
        <linearGradient id="zep-bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#13235f" />
          <stop offset="1" stopColor="#0a1033" />
        </linearGradient>
        <linearGradient id="zep-z" x1="0" y1="1" x2="1" y2="0">
          <stop offset="0" stopColor="#2f6bff" />
          <stop offset="1" stopColor="#22d3ee" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="16" fill="url(#zep-bg)" />
      {/* chevrons */}
      <path d="M11 17 L6 21 L11 25" fill="none" stroke="#2f6bff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M53 39 L58 43 L53 47" fill="none" stroke="#2f6bff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      {/* Z */}
      <path d="M15 14 H49 V22 L27 42 H49 V50 H15 V42 L37 22 H15 Z" fill="url(#zep-z)" />
      {/* code brackets */}
      <path d="M22 16.5 L19.5 18 L22 19.5 M27 16.5 L29.5 18 L27 19.5" fill="none" stroke="#0a1033" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M36 44.5 L33.5 46 L36 47.5 M41 44.5 L43.5 46 L41 47.5" fill="none" stroke="#0a1033" strokeWidth="1.6" strokeLinecap="round" />
      {/* rising arrow */}
      <path d="M20 46 L51 12" stroke="#c6f432" strokeWidth="2.6" strokeLinecap="round" />
      <path d="M44 11 L52 10.5 L51 18.5" fill="none" stroke="#c6f432" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="32" cy="32" r="2.6" fill="#22d3ee" />
    </svg>
  );
}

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
