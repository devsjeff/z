/**
 * Shared building blocks for the website-design renderer: tokens, headings,
 * buttons and the sample-artwork frame. Pure components (no hooks, no data
 * fetching) so they work in Server and Client Components alike.
 */
import { cn } from "cn";
import { ArrowUpRight, MapPin, MessageCircle } from "lucide-react";
import { FONT_PAIR_SPECS, designMood, fontPairFor, isDarkTheme, mixHex, readableOn, type DesignMood, type FontPairSpec } from "@/lib/site-templates/design";
import type { SectionConfig, SiteTemplate, TemplateTheme } from "@/lib/site-templates/types";
import { BusinessArt } from "./business-art";
import { SiteIcon } from "./site-icon";

export const rupees = (n: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(n);

export const pad = (n: number) => String(n).padStart(2, "0");

export function radius(theme: TemplateTheme) {
  return {
    sharp: { card: "rounded-none", button: "rounded-none", media: "rounded-none", pill: "rounded-none", chip: "rounded-none" },
    soft: { card: "rounded-2xl", button: "rounded-lg", media: "rounded-2xl", pill: "rounded-lg", chip: "rounded-md" },
    round: { card: "rounded-[1.75rem]", button: "rounded-full", media: "rounded-[2rem]", pill: "rounded-full", chip: "rounded-full" },
  }[theme.radius];
}

export interface Ctx {
  t: SiteTemplate;
  mood: DesignMood;
  dark: boolean;
  pair: FontPairSpec;
  r: ReturnType<typeof radius>;
  contactHref: string;
  page: string;
  /** Per-page running section counter used to number section headings. */
  index: number;
}

export function makeCtx(t: SiteTemplate, page: string, contactHref: string): Ctx {
  return {
    t,
    mood: designMood(t),
    dark: isDarkTheme(t.theme),
    pair: FONT_PAIR_SPECS[fontPairFor(t)],
    r: radius(t.theme),
    contactHref,
    page,
    index: 0,
  };
}

/** CSS custom properties for a design. Every colour in the renderer reads one of these. */
export function themeVars(t: SiteTemplate, ctx: Ctx): React.CSSProperties {
  const th = t.theme;
  const dark = ctx.dark;
  const band = dark ? mixHex(th.background, th.primary, 0.12) : mixHex(th.text, th.background, 0.04);
  const vars: Record<string, string | number> = {
    "--t-bg": th.background,
    "--t-surface": th.surface,
    "--t-text": th.text,
    "--t-muted": th.muted,
    "--t-primary": th.primary,
    "--t-on-primary": th.onPrimary,
    "--t-accent": th.accent,
    "--t-border": th.border,
    // Derived tokens
    "--t-line": mixHex(th.background, th.text, dark ? 0.2 : 0.14),
    "--t-soft": mixHex(th.background, th.primary, dark ? 0.2 : 0.09),
    "--t-band": band,
    "--t-on-band": readableOn(band),
    "--t-display": ctx.pair.display,
    "--t-body": ctx.pair.body,
    "--t-mono": ctx.pair.mono,
    "--t-dw": ctx.pair.displayWeight,
    "--t-track": ctx.pair.track,
  };
  return vars as React.CSSProperties;
}

const lastWord = (text: string) => {
  const at = text.lastIndexOf(" ");
  return at > 0 && text.length - at < 16 ? ([text.slice(0, at), text.slice(at + 1)] as const) : ([text, ""] as const);
};

/** A display heading. Serif designs set their final word in italic, a common editorial detail. */
export function DisplayText({ ctx, text, italic = true }: { ctx: Ctx; text: string; italic?: boolean }) {
  const useItalic = italic && ctx.pair.italicAccent && ctx.t.theme.headingCase !== "upper" && (ctx.mood === "editorial" || ctx.mood === "heritage");
  const [head, tail] = useItalic ? lastWord(text) : [text, ""];
  if (!tail) return <>{text}</>;
  return (
    <>
      {head} <em className="italic">{tail}</em>
    </>
  );
}

export function Eyebrow({ ctx, children, index, className, light = false }: { ctx: Ctx; children: React.ReactNode; index?: number; className?: string; light?: boolean }) {
  const base = "tp-label inline-flex items-center gap-3 text-[0.7rem] font-semibold tracking-[0.2em] uppercase";
  const tone = light ? "text-white/80" : "text-[var(--t-muted)]";
  if (ctx.mood === "soft") {
    return (
      <p className={cn(base, "w-fit gap-2 px-3 py-1.5 text-[var(--t-primary)]", ctx.r.chip === "rounded-none" ? "" : "rounded-full", "bg-[var(--t-soft)]", light && "bg-white/15 text-white", className)}>
        <span className="size-1.5 rounded-full bg-current" aria-hidden />
        {children}
      </p>
    );
  }
  if (ctx.mood === "tech") {
    return (
      <p className={cn(base, "tracking-[0.14em]", tone, className)}>
        <span className={light ? "text-white" : "text-[var(--t-primary)]"}>{index !== undefined ? `/${pad(index)}` : "//"}</span>
        {children}
      </p>
    );
  }
  return (
    <p className={cn(base, tone, className)}>
      {index !== undefined && <span className={light ? "text-white" : "text-[var(--t-primary)]"}>{pad(index)}</span>}
      <span aria-hidden className="h-px w-8 bg-current opacity-50" />
      {children}
    </p>
  );
}

const KIND_LABELS: Record<SectionConfig["kind"], string> = {
  highlights: "Why us", about: "About", services: "Services", pricing: "Pricing", menu: "Menu", team: "People",
  schedule: "Timings", gallery: "Gallery", testimonials: "Voices", faq: "Questions", cta: "Get started", contact: "Contact",
  stats: "In numbers", process: "Process", journal: "Journal", quote: "Note", ticker: "",
};

/** Section header: layout changes with the design's mood. */
export function SectionHead({ ctx, s, className }: { ctx: Ctx; s: SectionConfig; className?: string }) {
  const label = KIND_LABELS[s.kind];
  const idx = ctx.index;
  const title = (
    <h2 className="tp-display max-w-[20ch] text-[clamp(2rem,4.4cqw,3.6rem)] leading-[1.04] text-balance">
      <DisplayText ctx={ctx} text={s.title} />
    </h2>
  );
  const hi = s.titleHi && (
    <p lang="hi" className="mt-3 text-lg font-medium text-[var(--t-accent)] @3xl:text-xl">
      {s.titleHi}
    </p>
  );
  const sub = s.subtitle && <p className="max-w-[46ch] text-base leading-relaxed text-[var(--t-muted)] @3xl:text-[1.05rem]">{s.subtitle}</p>;

  switch (ctx.mood) {
    case "editorial":
      return (
        <header className={cn("mb-10 grid gap-5 border-t border-[var(--t-text)] pt-5 @3xl:mb-14 @3xl:grid-cols-12 @3xl:gap-8", className)}>
          <div className="@3xl:col-span-3">
            <Eyebrow ctx={ctx} index={idx}>{label}</Eyebrow>
          </div>
          <div className="@3xl:col-span-6">
            {title}
            {hi}
          </div>
          <div className="@3xl:col-span-3 @3xl:pt-2">{sub}</div>
        </header>
      );
    case "heritage":
      return (
        <header className={cn("mx-auto mb-10 grid max-w-3xl justify-items-center gap-4 text-center @3xl:mb-14", className)}>
          <Eyebrow ctx={ctx} index={idx}>{label}</Eyebrow>
          {title}
          {hi}
          <Ornament />
          {sub}
        </header>
      );
    case "bold":
      return (
        <header className={cn("mb-10 grid gap-4 border-l-[6px] border-[var(--t-primary)] pl-5 @3xl:mb-14 @3xl:grid-cols-[1.3fr_1fr] @3xl:items-end @3xl:gap-10 @3xl:pl-7", className)}>
          <div>
            <Eyebrow ctx={ctx} index={idx} className="mb-3">{label}</Eyebrow>
            {title}
            {hi}
          </div>
          {sub}
        </header>
      );
    case "tech":
      return (
        <header className={cn("mb-10 grid gap-4 @3xl:mb-14 @3xl:grid-cols-[1.3fr_1fr] @3xl:items-end @3xl:gap-10", className)}>
          <div>
            <div className="mb-5 flex items-center gap-3" aria-hidden>
              <span className="size-2 bg-[var(--t-primary)]" />
              <span className="h-px flex-1 bg-[var(--t-line)]" />
            </div>
            <Eyebrow ctx={ctx} index={idx} className="mb-3">{label}</Eyebrow>
            {title}
            {hi}
          </div>
          {sub}
        </header>
      );
    default:
      return (
        <header className={cn("mb-10 grid gap-5 @3xl:mb-14 @3xl:grid-cols-[1.25fr_1fr] @3xl:items-end @3xl:gap-12", className)}>
          <div className="grid justify-items-start gap-4">
            <Eyebrow ctx={ctx} index={idx}>{label}</Eyebrow>
            {title}
            {hi}
          </div>
          {sub}
        </header>
      );
  }
}

/** A small ornamental rule used by heritage designs. */
export function Ornament({ className }: { className?: string }) {
  return (
    <span className={cn("flex items-center gap-3 text-[var(--t-accent)]", className)} aria-hidden>
      <span className="h-px w-14 bg-current opacity-60" />
      <svg viewBox="0 0 24 24" className="size-4" fill="currentColor">
        <path d="M12 1l2.6 8.4L23 12l-8.4 2.6L12 23l-2.6-8.4L1 12l8.4-2.6z" />
      </svg>
      <span className="h-px w-14 bg-current opacity-60" />
    </span>
  );
}

// ------------------------------------------------------------------ buttons

export function PrimaryButton({ ctx, children, className, href }: { ctx: Ctx; children: React.ReactNode; className?: string; href?: string }) {
  return (
    <a
      href={href ?? ctx.contactHref}
      className={cn(
        "tp-label group inline-flex min-h-12 items-center justify-center gap-2.5 bg-[var(--t-primary)] px-6 py-3 text-[0.82rem] font-bold tracking-[0.06em] text-[var(--t-on-primary)] transition-[transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-[0_10px_24px_-10px_var(--t-primary)]",
        ctx.t.theme.headingCase === "upper" || ctx.mood === "bold" || ctx.mood === "tech" ? "uppercase" : "tracking-normal text-[0.95rem]",
        ctx.r.button,
        className,
      )}
    >
      {children}
      <ArrowUpRight className="size-4 shrink-0 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden />
    </a>
  );
}

export function GhostButton({ ctx, children, light = false, className }: { ctx: Ctx; children: React.ReactNode; light?: boolean; className?: string }) {
  return (
    <a
      href={ctx.contactHref}
      className={cn(
        "tp-label inline-flex min-h-12 items-center justify-center gap-2 border px-5 py-3 text-[0.95rem] font-semibold transition-colors",
        light ? "border-white/45 text-white hover:bg-white/10" : "border-[var(--t-text)]/30 text-[var(--t-text)] hover:border-[var(--t-text)]",
        ctx.mood === "bold" || ctx.mood === "tech" ? "text-[0.82rem] tracking-[0.06em] uppercase" : "",
        ctx.r.button,
        className,
      )}
    >
      {children}
    </a>
  );
}

export function WhatsAppButton({ ctx, light = false }: { ctx: Ctx; light?: boolean }) {
  return (
    <GhostButton ctx={ctx} light={light}>
      <MessageCircle className="size-4 text-[#25D366]" aria-hidden />
      WhatsApp
    </GhostButton>
  );
}

export function TextLink({ ctx, children, light = false }: { ctx: Ctx; children: React.ReactNode; light?: boolean }) {
  return (
    <a
      href={ctx.contactHref}
      className={cn("tp-label group inline-flex items-center gap-1.5 border-b pb-0.5 text-sm font-semibold", light ? "border-white/50 text-white" : "border-[var(--t-primary)] text-[var(--t-text)]")}
    >
      {children}
      <ArrowUpRight className="size-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden />
    </a>
  );
}

// ------------------------------------------------------------------ small parts

export function Price({ value, note, className }: { value?: number; note?: string; className?: string }) {
  if (value === undefined) return null;
  return (
    <span className={cn("tp-display inline-flex w-fit items-baseline gap-1.5 text-xl tabular-nums text-[var(--t-text)] @3xl:text-2xl", className)}>
      {rupees(value)}
      {note && <span className="tp-label text-[0.7rem] font-medium tracking-wide text-[var(--t-muted)] uppercase">{note}</span>}
    </span>
  );
}

export function SampleNote({ children }: { children: React.ReactNode }) {
  return <p className="tp-label mt-8 text-xs text-[var(--t-muted)]">{children}</p>;
}

export function Tag({ ctx, children, className }: { ctx: Ctx; children: React.ReactNode; className?: string }) {
  return (
    <span className={cn("tp-label inline-flex w-fit items-center border border-[var(--t-line)] px-2.5 py-1 text-[0.68rem] font-semibold tracking-[0.12em] text-[var(--t-muted)] uppercase", ctx.r.chip, className)}>
      {children}
    </span>
  );
}

export function initials(name: string) {
  return name
    .replace(/^Dr\.\s*/, "")
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0])
    .join("")
    .toUpperCase();
}

/** Card surface used across sections; the look follows the design's mood. */
export function cardClass(ctx: Ctx, extra?: string) {
  const base =
    ctx.mood === "editorial"
      ? "border border-[var(--t-line)] bg-[var(--t-bg)] rounded-none"
      : ctx.mood === "bold"
        ? cn("border-2 border-[var(--t-text)] bg-[var(--t-bg)] transition-[transform,box-shadow] duration-200 hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[5px_5px_0_var(--t-primary)]", ctx.r.card)
        : ctx.mood === "tech"
          ? cn("border border-[var(--t-line)] bg-[var(--t-surface)] transition-colors hover:border-[var(--t-primary)]", ctx.r.card)
          : ctx.mood === "heritage"
            ? cn("border border-[var(--t-line)] bg-[var(--t-surface)] outline outline-1 -outline-offset-[7px] outline-[var(--t-line)]", ctx.r.card)
            : cn("border border-[var(--t-line)] bg-[var(--t-bg)] shadow-[0_1px_0_var(--t-line),0_16px_32px_-24px_rgb(0_0_0/0.28)]", ctx.r.card);
  return cn(base, extra);
}

// ------------------------------------------------------------------ artwork

type Shape = "rect" | "arch" | "circle";

/** Tonal sample artwork standing in for photographs until the client's own photos are added. */
export function Art({
  ctx,
  icon,
  label,
  tone = 0,
  className,
  caption = true,
  background = false,
  illustration = false,
  shape = "rect",
}: {
  ctx: Ctx;
  icon: SiteTemplate["heroArt"];
  label?: string;
  tone?: number;
  className?: string;
  caption?: boolean;
  /** Fills a hero behind text: shows the category illustration at the side. */
  background?: boolean;
  /** Shows the category illustration poster instead of a tonal plate. */
  illustration?: boolean;
  shape?: Shape;
}) {
  const th = ctx.t.theme;
  const plates = [
    { bg: mixHex(th.primary, "#000000", ctx.dark ? 0 : 0.18), fg: readableOn(mixHex(th.primary, "#000000", ctx.dark ? 0 : 0.18)) },
    { bg: mixHex(th.accent, th.background, 0.2), fg: readableOn(mixHex(th.accent, th.background, 0.2)) },
    { bg: mixHex(th.surface, th.primary, ctx.dark ? 0.3 : 0.16), fg: ctx.dark ? th.text : th.primary },
    { bg: ctx.dark ? mixHex(th.background, th.primary, 0.18) : mixHex(th.text, th.primary, 0.12), fg: readableOn(ctx.dark ? mixHex(th.background, th.primary, 0.18) : mixHex(th.text, th.primary, 0.12)) },
  ];
  const plate = plates[Math.abs(tone) % plates.length];
  const shapeClass = shape === "arch" ? "rounded-t-[999px]" : shape === "circle" ? "rounded-full" : ctx.mood === "heritage" && !background ? "rounded-t-[2rem]" : ctx.r.media;

  if (illustration || background) {
    const g = [
      `linear-gradient(135deg, ${th.primary} 0%, ${mixHex(th.primary, th.accent, 0.55)} 100%)`,
      `linear-gradient(160deg, ${mixHex(th.accent, th.primary, 0.35)} 0%, ${th.primary} 100%)`,
    ][Math.abs(tone) % 2];
    return (
      <div
        className={cn("template-photo-frame relative isolate flex items-center justify-center overflow-hidden", !background && shapeClass, className)}
        style={{ background: g }}
        role="img"
        aria-label={`Illustration for ${ctx.t.demo.businessName}`}
      >
        <BusinessArt template={ctx.t} wide={background} />
        <span className="pointer-events-none absolute inset-0 tp-grain opacity-40" aria-hidden />
      </div>
    );
  }

  const motif = (() => {
    switch (ctx.mood) {
      case "heritage":
        return (
          <svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMax slice" className="absolute inset-0 size-full" aria-hidden fill="none" stroke="currentColor">
            {[46, 36, 26].map((r) => (
              <path key={r} d={`M${50 - r} 104V${50 + 4}a${r} ${r} 0 0 1 ${r * 2} 0V104`} strokeWidth=".5" opacity=".34" />
            ))}
            <circle cx="50" cy="16" r="2.4" fill="currentColor" stroke="none" opacity=".4" />
            <circle cx="12" cy="30" r="1.1" fill="currentColor" stroke="none" opacity=".3" />
            <circle cx="88" cy="36" r="1.1" fill="currentColor" stroke="none" opacity=".3" />
          </svg>
        );
      case "editorial":
        return (
          <>
            <span className="absolute inset-3 border border-current opacity-25" aria-hidden />
            <span className="absolute inset-0 opacity-[0.12]" style={{ backgroundImage: "repeating-linear-gradient(135deg, currentColor 0 1px, transparent 1px 11px)" }} aria-hidden />
          </>
        );
      case "bold":
        return (
          <>
            <span className="absolute inset-0 opacity-[0.1]" style={{ backgroundImage: "repeating-linear-gradient(-45deg, currentColor 0 10px, transparent 10px 24px)" }} aria-hidden />
            <SiteIcon name={icon} className="absolute -right-[14%] -bottom-[16%] size-[78%] opacity-[0.16]" strokeWidth={1} />
          </>
        );
      case "tech":
        return (
          <>
            <span className="absolute inset-0 opacity-[0.12]" style={{ backgroundImage: "linear-gradient(currentColor 1px, transparent 1px), linear-gradient(90deg, currentColor 1px, transparent 1px)", backgroundSize: "26px 26px" }} aria-hidden />
            <span className="absolute -top-1/4 -right-1/4 size-3/4 rounded-full opacity-30 blur-2xl" style={{ background: th.primary }} aria-hidden />
          </>
        );
      default:
        return (
          <svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 size-full" aria-hidden fill="currentColor">
            <circle cx="88" cy="10" r="38" opacity=".1" />
            <circle cx="6" cy="98" r="30" opacity=".08" />
            <circle cx="50" cy="50" r="22" opacity=".06" />
          </svg>
        );
    }
  })();

  return (
    <div
      className={cn("template-photo-frame relative isolate flex items-center justify-center overflow-hidden", shapeClass, className)}
      style={{ background: plate.bg, color: plate.fg }}
      role="img"
      aria-label={label || "Sample artwork"}
    >
      {motif}
      {ctx.mood !== "bold" && <SiteIcon name={icon} className="relative size-[26%] max-h-32 max-w-32 min-h-8 min-w-8 opacity-90" strokeWidth={1.1} />}
      {ctx.mood === "bold" && <SiteIcon name={icon} className="relative size-[24%] max-h-28 max-w-28 min-h-8 min-w-8" strokeWidth={1.4} />}
      {caption && label && shape !== "circle" && (
        <span className="tp-label absolute bottom-2.5 left-2.5 max-w-[85%] truncate bg-[var(--t-bg)]/90 px-2 py-1 text-[0.62rem] font-semibold tracking-[0.12em] text-[var(--t-text)] uppercase">
          {label}
        </span>
      )}
    </div>
  );
}

/** Abstract street map used as the contact-section map placeholder. */
export function MapArt({ ctx, className }: { ctx: Ctx; className?: string }) {
  return (
    <div className={cn("relative overflow-hidden border border-[var(--t-line)] bg-[var(--t-soft)]", ctx.r.card, className)} role="img" aria-label="Sample map placeholder">
      <svg viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 size-full" fill="none" aria-hidden>
        <path d="M-10 220C60 200 110 250 190 215S330 150 410 175" stroke="var(--t-primary)" strokeWidth="26" opacity=".14" strokeLinecap="round" />
        {[40, 120, 205, 290, 365].map((x) => (
          <path key={x} d={`M${x} -10L${x + 22} 310`} stroke="var(--t-line)" strokeWidth="2" />
        ))}
        {[50, 125, 195, 255].map((y) => (
          <path key={y} d={`M-10 ${y}L410 ${y - 12}`} stroke="var(--t-line)" strokeWidth="2" />
        ))}
        {[[60, 66, 52, 40], [150, 70, 44, 36], [240, 54, 60, 44], [80, 140, 60, 44], [250, 126, 50, 40], [320, 80, 52, 46], [140, 220, 70, 40]].map(([x, y, w, h], i) => (
          <rect key={i} x={x} y={y} width={w} height={h} fill="var(--t-bg)" stroke="var(--t-line)" />
        ))}
      </svg>
      <span className="absolute top-[42%] left-[52%] grid -translate-x-1/2 -translate-y-full justify-items-center">
        <span className="grid size-11 place-items-center rounded-full bg-[var(--t-primary)] text-[var(--t-on-primary)] shadow-lg">
          <MapPin className="size-5" aria-hidden />
        </span>
        <span className="-mt-1 size-2.5 rotate-45 bg-[var(--t-primary)]" aria-hidden />
      </span>
      <span className="tp-label absolute bottom-3 left-3 bg-[var(--t-bg)]/92 px-2.5 py-1.5 text-[0.68rem] font-semibold tracking-wide text-[var(--t-text)]">
        Sample map — directions open from the real site
      </span>
    </div>
  );
}

export function DemoInput({ label, textarea = false }: { label: string; textarea?: boolean }) {
  const cls = "w-full border-0 border-b border-[var(--t-text)]/35 bg-transparent px-0 py-3 text-base text-[var(--t-text)] placeholder:text-[var(--t-muted)] disabled:opacity-100";
  return (
    <label className="tp-label grid gap-1 text-[0.7rem] font-semibold tracking-[0.14em] text-[var(--t-muted)] uppercase">
      {label}
      {textarea ? <textarea disabled rows={3} placeholder={`${label} (demo)`} className={cn(cls, "resize-none normal-case tracking-normal")} /> : <input disabled placeholder={`${label} (demo)`} className={cn(cls, "normal-case tracking-normal")} />}
    </label>
  );
}
