/**
 * Renders a website design template from its data definition.
 *
 * - Pure component (no hooks, no data fetching): safe in Server and Client Components.
 * - Uses CSS container queries (@container / @3xl:…) instead of viewport
 *   breakpoints, so the same markup shows the correct phone, tablet or
 *   desktop layout inside a thumbnail, a preview frame or the public demo page.
 * - Renders ONLY the fixed demo content of the template. Contact buttons are
 *   inert in demos because demo data never contains a real phone number.
 */
import { cn } from "cn";
import { Check, MapPin, MessageCircle, Phone, Quote, Star } from "lucide-react";
import type { SectionConfig, SiteTemplate, TemplateTheme } from "@/lib/site-templates/types";
import { demoPagePath, templatePageSlug } from "@/lib/site-templates/catalog";
import { SiteIcon } from "./site-icon";

const rupees = (n: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(n);

const FONTS: Record<TemplateTheme["font"], string> = {
  sans: "var(--font-sans), ui-sans-serif, system-ui, sans-serif",
  serif: "Georgia, Cambria, 'Times New Roman', serif",
  rounded: "ui-rounded, 'SF Pro Rounded', 'Segoe UI', var(--font-sans), system-ui, sans-serif",
  condensed: "'Arial Narrow', 'Roboto Condensed', 'Helvetica Neue', Arial, sans-serif",
};

function radius(theme: TemplateTheme) {
  return {
    sharp: { card: "rounded-none", button: "rounded-none", media: "rounded-none", pill: "rounded-none" },
    soft: { card: "rounded-xl", button: "rounded-lg", media: "rounded-2xl", pill: "rounded-md" },
    round: { card: "rounded-3xl", button: "rounded-full", media: "rounded-[2rem]", pill: "rounded-full" },
  }[theme.radius];
}

function patternImage(pattern: TemplateTheme["pattern"], color: string) {
  switch (pattern) {
    case "dots":
      return { backgroundImage: `radial-gradient(${color} 1.2px, transparent 1.2px)`, backgroundSize: "18px 18px" };
    case "grid":
      return {
        backgroundImage: `linear-gradient(${color} 1px, transparent 1px), linear-gradient(90deg, ${color} 1px, transparent 1px)`,
        backgroundSize: "28px 28px",
      };
    case "diagonal":
      return { backgroundImage: `repeating-linear-gradient(135deg, ${color} 0 2px, transparent 2px 14px)` };
    default:
      return {};
  }
}

interface Ctx {
  t: SiteTemplate;
  r: ReturnType<typeof radius>;
  heading: string;
}

function Heading({ ctx, section, className }: { ctx: Ctx; section: SectionConfig; className?: string }) {
  return (
    <div className={cn("mb-8 grid gap-1.5 @3xl:mb-10", className)}>
      <h2 className={cn("text-2xl leading-tight @3xl:text-4xl", ctx.heading)}>{section.title}</h2>
      {section.titleHi && (
        <p lang="hi" className="text-sm font-medium text-[var(--t-accent)]">
          {section.titleHi}
        </p>
      )}
      {section.subtitle && <p className="max-w-2xl text-sm text-[var(--t-muted)] @3xl:text-base">{section.subtitle}</p>}
    </div>
  );
}

/** Stylised artwork standing in for photographs until the client's own photos are added. */
function Art({ ctx, icon, label, tone = 0, className, caption = true, background = false }: {
  ctx: Ctx;
  icon: SiteTemplate["heroArt"];
  label?: string;
  tone?: number;
  className?: string;
  caption?: boolean;
  /** Used behind text: the icon moves to a faint top corner so it never sits under the headline. */
  background?: boolean;
}) {
  const { primary, accent, surface } = ctx.t.theme;
  const gradients = [
    `linear-gradient(135deg, ${primary} 0%, ${accent} 100%)`,
    `linear-gradient(160deg, ${accent} 0%, ${primary} 100%)`,
    `linear-gradient(120deg, ${primary} 0%, ${surface} 140%)`,
    `radial-gradient(circle at 30% 20%, ${accent} 0%, ${primary} 70%)`,
  ];
  return (
    <div
      className={cn("template-artwork relative isolate flex items-center justify-center overflow-hidden", ctx.r.media, className)}
      style={{ background: gradients[tone % gradients.length] }}
      role="img"
      aria-label={label ? `Sample photo area: ${label}` : "Sample photo area"}
    >
      <div className="absolute inset-0 opacity-25" style={patternImage(ctx.t.theme.pattern === "none" ? "dots" : ctx.t.theme.pattern, "#ffffff")} />
      <div className="absolute -right-10 -bottom-10 size-48 rounded-full bg-white/15 blur-2xl" />
      <SiteIcon
        name={icon}
        className={cn(
          "drop-shadow",
          background
            ? "absolute top-6 right-6 size-24 text-white/20 @3xl:top-10 @3xl:right-10 @3xl:size-56"
            : "relative size-1/3 max-h-28 max-w-28 min-h-8 min-w-8 text-white/85",
        )}
        strokeWidth={1.4}
      />
      {caption && label && (
        <span className="absolute bottom-2 left-2 rounded bg-black/45 px-2 py-0.5 text-[10px] font-medium text-white backdrop-blur-sm">
          Sample photo · {label}
        </span>
      )}
    </div>
  );
}

function PrimaryButton({ ctx, children, className }: { ctx: Ctx; children: React.ReactNode; className?: string }) {
  return (
    <a
      href="#contact"
      className={cn(
        "inline-flex min-h-11 items-center justify-center gap-2 bg-[var(--t-primary)] px-5 py-2.5 text-sm font-semibold text-[var(--t-on-primary)] shadow-sm transition-opacity hover:opacity-90",
        ctx.r.button,
        className,
      )}
    >
      {children}
    </a>
  );
}

function WhatsAppButton({ ctx, light = false }: { ctx: Ctx; light?: boolean }) {
  return (
    <a
      href="#contact"
      className={cn(
        "inline-flex min-h-11 items-center justify-center gap-2 border px-5 py-2.5 text-sm font-semibold transition-colors",
        light ? "border-white/60 text-white hover:bg-white/10" : "border-[#25D366] text-[var(--t-text)] hover:bg-[#25D366]/10",
        ctx.r.button,
      )}
    >
      <MessageCircle className="size-4 text-[#25D366]" aria-hidden />
      WhatsApp
    </a>
  );
}

function Name({ ctx, light = false }: { ctx: Ctx; light?: boolean }) {
  return (
    <span className="flex min-w-0 items-center gap-2">
      <span className={cn("flex size-8 shrink-0 items-center justify-center bg-[var(--t-primary)] text-[var(--t-on-primary)]", ctx.r.pill)}>
        <SiteIcon name={ctx.t.heroArt} className="size-4" />
      </span>
      <span className={cn("truncate text-base font-bold @3xl:text-lg", ctx.heading, light && "text-white")}>{ctx.t.demo.businessName}</span>
      <span className="shrink-0 rounded border border-current/30 px-1 text-[9px] font-semibold tracking-wider uppercase opacity-70">Sample</span>
    </span>
  );
}

// ------------------------------------------------------------------ nav

function Nav({ ctx, currentPage }: { ctx: Ctx; currentPage: string }) {
  const multiPage = ctx.t.pageMode === "multi";
  const linkEls = multiPage
    ? ctx.t.pages.map((page) => (
        <a key={page} href={demoPagePath(ctx.t.slug, page)} aria-current={templatePageSlug(page) === templatePageSlug(currentPage) ? "page" : undefined} className="inline-flex min-h-10 items-center whitespace-nowrap text-[var(--t-muted)] hover:text-[var(--t-text)] aria-[current=page]:font-semibold aria-[current=page]:text-[var(--t-primary)]">
          {page}
        </a>
      ))
    : ctx.t.sections.filter((section) => section.kind !== "cta" && section.kind !== "contact").slice(0, 4).map((section) => (
        <a key={section.kind} href={`#${section.kind}`} className="inline-flex min-h-10 items-center whitespace-nowrap text-[var(--t-muted)] hover:text-[var(--t-text)]">
          {section.title}
        </a>
      ));
  if (ctx.t.nav === "centered") {
    return (
      <header className="border-b border-[var(--t-border)] bg-[var(--t-bg)]">
        <div className="flex flex-col items-center gap-3 px-5 py-4">
          <Name ctx={ctx} />
          <nav aria-label="Sample site" className="flex max-w-full gap-5 overflow-x-auto text-sm [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {linkEls}
          </nav>
        </div>
      </header>
    );
  }
  if (ctx.t.nav === "minimal") {
    return (
      <header className="flex items-center justify-between gap-3 bg-[var(--t-bg)] px-5 py-4">
        <Name ctx={ctx} />
        <a href="#contact" className={cn("inline-flex min-h-10 shrink-0 items-center gap-1.5 bg-[#25D366] px-3 text-sm font-semibold text-white", ctx.r.button)}>
          <MessageCircle className="size-4" aria-hidden />
          <span className="hidden @md:inline">Chat</span>
        </a>
      </header>
    );
  }
  return (
    <>
      <header className="flex items-center justify-between gap-4 border-b border-[var(--t-border)] bg-[var(--t-bg)] px-5 py-3.5 @3xl:px-10">
        <Name ctx={ctx} />
        <nav aria-label="Sample site" className="hidden gap-6 text-sm @3xl:flex">
          {linkEls}
        </nav>
        <PrimaryButton ctx={ctx} className="hidden min-h-9 px-4 py-2 @md:inline-flex">
          {ctx.t.demo.primaryCta}
        </PrimaryButton>
      </header>
      {multiPage && (
        <nav aria-label="Sample site pages" className="border-b border-[var(--t-border)] px-5 @3xl:hidden">
          <div className="flex max-w-full gap-5 overflow-x-auto text-sm [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">{linkEls}</div>
        </nav>
      )}
    </>
  );
}

// ------------------------------------------------------------------ hero

function HeroText({ ctx, light = false, center = false }: { ctx: Ctx; light?: boolean; center?: boolean }) {
  const d = ctx.t.demo;
  return (
    <div className={cn("grid gap-4", center && "justify-items-center text-center")}>
      <p className={cn("flex items-center gap-1.5 text-xs font-semibold tracking-widest uppercase", light ? "text-white/80" : "text-[var(--t-accent)]")}>
        <MapPin className="size-3.5" aria-hidden />
        {d.area}
      </p>
      <h1 className={cn("text-4xl leading-[1.05] @3xl:text-6xl", ctx.heading, light && "text-white")}>{d.tagline}</h1>
      <p lang="hi" className={cn("text-lg font-medium", light ? "text-white/90" : "text-[var(--t-accent)]")}>
        {d.taglineHi}
      </p>
      <p className={cn("max-w-xl text-base @3xl:text-lg", light ? "text-white/85" : "text-[var(--t-muted)]")}>{d.intro}</p>
      <div className={cn("flex flex-wrap gap-3 pt-2", center && "justify-center")}>
        <PrimaryButton ctx={ctx}>
          {d.primaryCta}
          {d.primaryCtaHi && (
            <span lang="hi" className="hidden text-xs font-normal opacity-80 @xl:inline">
              · {d.primaryCtaHi}
            </span>
          )}
        </PrimaryButton>
        <WhatsAppButton ctx={ctx} light={light} />
      </div>
    </div>
  );
}

function Hero({ ctx }: { ctx: Ctx }) {
  const t = ctx.t;
  switch (t.hero) {
    case "fullbleed":
      return (
        <section className="relative isolate">
          <Art ctx={ctx} icon={t.heroArt} className="absolute inset-0 -z-10 rounded-none" caption={false} background />
          <div className="absolute inset-0 -z-10 bg-gradient-to-t from-black/80 via-black/45 to-black/10" />
          <div className="flex min-h-[460px] items-end px-5 py-12 @3xl:min-h-[560px] @3xl:px-10 @3xl:py-16">
            <div className="max-w-3xl">
              <HeroText ctx={ctx} light />
            </div>
          </div>
          <span className="absolute top-3 right-3 rounded bg-black/45 px-2 py-0.5 text-[10px] text-white">Sample photo · hero image</span>
        </section>
      );
    case "centered":
      return (
        <section className="relative px-5 pt-12 pb-10 @3xl:px-10 @3xl:pt-20">
          <div className="absolute inset-0 -z-0 opacity-40" style={patternImage(t.theme.pattern, t.theme.border)} />
          <div className="relative mx-auto max-w-3xl">
            <HeroText ctx={ctx} center />
          </div>
          <div className="relative mx-auto mt-10 grid max-w-5xl grid-cols-3 gap-3 @3xl:gap-5">
            {t.demo.gallery.slice(0, 3).map((g, i) => (
              <Art key={g.label} ctx={ctx} icon={g.icon} label={g.label} tone={i} className="aspect-[4/3]" />
            ))}
          </div>
        </section>
      );
    case "editorial":
      return (
        <section className="px-5 pt-10 pb-12 @3xl:px-10 @3xl:pt-16">
          <div className="border-b border-[var(--t-border)] pb-8">
            <p className="text-xs tracking-[0.3em] text-[var(--t-muted)] uppercase">{t.demo.area}</p>
            <h1 className={cn("mt-4 max-w-4xl text-5xl leading-[1.02] @3xl:text-7xl", ctx.heading)}>{t.demo.tagline}</h1>
            <p lang="hi" className="mt-3 text-lg text-[var(--t-accent)]">
              {t.demo.taglineHi}
            </p>
          </div>
          <div className="mt-8 grid gap-8 @3xl:grid-cols-[1.1fr_1fr] @3xl:items-center">
            <div className="grid gap-5">
              <p className="max-w-xl text-lg text-[var(--t-muted)]">{t.demo.intro}</p>
              <div className="flex flex-wrap gap-3">
                <PrimaryButton ctx={ctx}>{t.demo.primaryCta}</PrimaryButton>
                <WhatsAppButton ctx={ctx} />
              </div>
            </div>
            <Art ctx={ctx} icon={t.heroArt} label="Signature image" className="aspect-[16/10]" tone={2} />
          </div>
        </section>
      );
    case "card":
      return (
        <section className="relative isolate px-5 py-10 @3xl:px-10 @3xl:py-16">
          <Art ctx={ctx} icon={t.heroArt} className="absolute inset-0 -z-10 rounded-none" caption={false} tone={1} background />
          <div className="absolute inset-0 -z-10 bg-black/40" />
          <div className="grid gap-8 @3xl:grid-cols-[1.3fr_1fr] @3xl:items-center">
            <HeroText ctx={ctx} light />
            <div className={cn("grid gap-3 bg-[var(--t-bg)] p-5 shadow-xl @3xl:p-6", ctx.r.card)}>
              <p className={cn("text-lg font-bold", ctx.heading)}>{t.demo.primaryCta}</p>
              <DemoInput label="Your name" />
              <DemoInput label="Mobile number" />
              <PrimaryButton ctx={ctx} className="w-full">
                Send enquiry
              </PrimaryButton>
              <p className="flex items-center gap-1.5 text-xs text-[var(--t-muted)]">
                <ClockIcon /> {t.demo.hoursSummary}
              </p>
              <p className="text-[10px] text-[var(--t-muted)]">Demo form — not connected.</p>
            </div>
          </div>
        </section>
      );
    default:
      return (
        <section className="relative grid gap-10 px-5 py-12 @3xl:grid-cols-2 @3xl:items-center @3xl:px-10 @3xl:py-20">
          <div className="absolute inset-0 -z-0 opacity-50" style={patternImage(t.theme.pattern, t.theme.border)} />
          <div className="relative">
            <HeroText ctx={ctx} />
          </div>
          <Art ctx={ctx} icon={t.heroArt} label="Hero photo" className="relative aspect-[4/3] @3xl:aspect-[5/4]" />
        </section>
      );
  }
}

function ClockIcon() {
  return <SiteIcon name="clock" className="size-3.5" />;
}

function DemoInput({ label }: { label: string }) {
  return (
    <label className="grid gap-1 text-xs font-medium text-[var(--t-muted)]">
      {label}
      <input disabled placeholder={`${label} (demo)`} className="h-10 rounded-md border border-[var(--t-border)] bg-[var(--t-surface)] px-3 text-sm" />
    </label>
  );
}

// ------------------------------------------------------------------ sections

function Highlights({ ctx, s }: { ctx: Ctx; s: SectionConfig }) {
  const items = ctx.t.demo.highlights;
  if (s.variant === "b") {
    return (
      <>
        <Heading ctx={ctx} section={s} />
        <div className="grid divide-y divide-[var(--t-border)] border-y border-[var(--t-border)] @3xl:grid-cols-4 @3xl:divide-x @3xl:divide-y-0">
          {items.map((h) => (
            <div key={h.title} className="flex gap-3 py-5 @3xl:flex-col @3xl:px-5">
              <SiteIcon name={h.icon} className="size-6 shrink-0 text-[var(--t-primary)]" />
              <div>
                <p className="font-semibold">{h.title}</p>
                <p className="text-sm text-[var(--t-muted)]">{h.text}</p>
              </div>
            </div>
          ))}
        </div>
      </>
    );
  }
  return (
    <>
      <Heading ctx={ctx} section={s} />
      <div className="grid grid-cols-1 gap-4 @md:grid-cols-2 @5xl:grid-cols-4">
        {items.map((h) => (
          <div key={h.title} className={cn("template-depth-card border border-[var(--t-border)] bg-[var(--t-bg)] p-5", ctx.r.card)}>
            <span className={cn("mb-3 inline-flex size-11 items-center justify-center bg-[var(--t-primary)]/12 text-[var(--t-primary)]", ctx.r.pill)}>
              <SiteIcon name={h.icon} className="size-5" />
            </span>
            <p className="font-semibold">{h.title}</p>
            <p className="mt-1 text-sm text-[var(--t-muted)]">{h.text}</p>
          </div>
        ))}
      </div>
    </>
  );
}

function About({ ctx, s }: { ctx: Ctx; s: SectionConfig }) {
  const about = ctx.t.demo.about;
  if (!about) return null;
  return (
    <div className="grid gap-8 @3xl:grid-cols-2 @3xl:items-center">
      <div>
        <Heading ctx={ctx} section={s} className="mb-5" />
        <p className="text-base leading-relaxed text-[var(--t-muted)] @3xl:text-lg">{about.text}</p>
        <ul className="mt-5 grid gap-2">
          {about.points.map((p) => (
            <li key={p} className="flex items-start gap-2 text-sm">
              <Check className="mt-0.5 size-4 shrink-0 text-[var(--t-primary)]" aria-hidden />
              {p}
            </li>
          ))}
        </ul>
      </div>
      <Art ctx={ctx} icon={ctx.t.demo.gallery[0]?.icon ?? ctx.t.heroArt} label={ctx.t.demo.gallery[0]?.label} tone={3} className="aspect-[4/3]" />
    </div>
  );
}

function Price({ value, note }: { value?: number; note?: string }) {
  if (value === undefined) return null;
  return (
    <span className="inline-flex w-fit items-baseline gap-1 rounded-lg border border-[var(--t-border)] bg-[var(--t-surface)] px-3 py-1.5 text-base font-extrabold tabular-nums text-[var(--t-text)] @3xl:text-lg">
      {rupees(value)}
      {note && <span className="text-xs font-semibold text-[var(--t-muted)]">{note}</span>}
    </span>
  );
}

function Services({ ctx, s }: { ctx: Ctx; s: SectionConfig }) {
  const items = ctx.t.demo.services ?? [];
  if (items.length === 0) return null;
  if (s.variant === "b") {
    return (
      <>
        <Heading ctx={ctx} section={s} />
        <ul className="divide-y divide-[var(--t-border)] border-y border-[var(--t-border)]">
          {items.map((it) => (
            <li key={it.name} className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 py-5">
              <div className="min-w-0">
                <p className={cn("text-lg font-semibold", ctx.heading)}>{it.name}</p>
                <p className="text-sm text-[var(--t-muted)]">{it.desc}</p>
              </div>
              <Price value={it.price} note={it.priceNote} />
            </li>
          ))}
        </ul>
      </>
    );
  }
  if (s.variant === "c") {
    return (
      <>
        <Heading ctx={ctx} section={s} />
        <ol className="grid gap-px overflow-hidden border border-[var(--t-border)] bg-[var(--t-border)] @3xl:grid-cols-2">
          {items.map((it, i) => (
            <li key={it.name} className="flex gap-4 bg-[var(--t-bg)] p-5 @3xl:p-7">
              <span className={cn("text-3xl font-black text-[var(--t-primary)] tabular-nums @3xl:text-4xl", ctx.heading)}>
                {String(i + 1).padStart(2, "0")}
              </span>
              <div>
                <p className={cn("text-lg font-bold", ctx.heading)}>{it.name}</p>
                <p className="mt-1 text-sm text-[var(--t-muted)]">{it.desc}</p>
                <Price value={it.price} note={it.priceNote} />
              </div>
            </li>
          ))}
        </ol>
      </>
    );
  }
  return (
    <>
      <Heading ctx={ctx} section={s} />
      <div className="grid gap-4 @md:grid-cols-2 @5xl:grid-cols-4">
        {items.map((it, i) => (
          <article key={it.name} className={cn("template-depth-card overflow-hidden border border-[var(--t-border)] bg-[var(--t-bg)]", ctx.r.card)}>
            <Art ctx={ctx} icon={it.icon} tone={i} className="aspect-[16/9] rounded-none" caption={false} />
            <div className="grid gap-1 p-5">
              <p className="font-semibold">{it.name}</p>
              <p className="text-sm text-[var(--t-muted)]">{it.desc}</p>
              <Price value={it.price} note={it.priceNote} />
            </div>
          </article>
        ))}
      </div>
    </>
  );
}

function Pricing({ ctx, s }: { ctx: Ctx; s: SectionConfig }) {
  const plans = ctx.t.demo.plans ?? [];
  if (plans.length === 0) return null;
  if (s.variant === "b") {
    return (
      <>
        <Heading ctx={ctx} section={s} />
        <div className={cn("overflow-hidden border border-[var(--t-border)] bg-[var(--t-bg)]", ctx.r.card)}>
          <table className="w-full text-left text-base">
            <caption className="sr-only">{s.title} (sample prices)</caption>
            <thead className="bg-[var(--t-surface)] text-sm tracking-wide text-[var(--t-muted)] uppercase">
              <tr>
                <th scope="col" className="px-4 py-3 font-semibold">Item</th>
                <th scope="col" className="hidden px-4 py-3 font-semibold @xl:table-cell">Includes</th>
                <th scope="col" className="px-4 py-3 text-right font-semibold">Price</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--t-border)]">
              {plans.map((p) => (
                <tr key={p.name}>
                  <th scope="row" className="px-4 py-3 font-semibold">
                    {p.name}
                    <span className="mt-0.5 block text-xs font-normal text-[var(--t-muted)] @xl:hidden">{p.features.join(" · ")}</span>
                  </th>
                  <td className="hidden px-4 py-3 text-[var(--t-muted)] @xl:table-cell">{p.features.join(" · ")}</td>
                  <td className="px-4 py-3 text-right whitespace-nowrap text-[var(--t-text)]">
                    <span className="text-lg font-extrabold tabular-nums @3xl:text-xl">{rupees(p.price)}</span>
                    {p.period && <span className="block text-xs font-normal text-[var(--t-muted)]">{p.period}</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <SampleNote>Sample prices for demonstration only.</SampleNote>
      </>
    );
  }
  return (
    <>
      <Heading ctx={ctx} section={s} />
      <div className="grid gap-4 @3xl:grid-cols-3">
        {plans.map((p) => (
          <div
            key={p.name}
            className={cn(
              "relative grid content-start gap-4 border p-6",
              ctx.r.card,
              p.featured
                ? "border-[var(--t-primary)] bg-[var(--t-primary)] text-[var(--t-on-primary)] shadow-lg"
                : "border-[var(--t-border)] bg-[var(--t-bg)]",
            )}
          >
            {p.featured && (
              <span className={cn("absolute -top-3 left-6 bg-[var(--t-accent)] px-2.5 py-0.5 text-xs font-semibold text-white", ctx.r.pill)}>
                Most popular
              </span>
            )}
            <p className={cn("text-lg font-bold", ctx.heading)}>{p.name}</p>
            <p>
              <span className="text-4xl font-black tabular-nums @3xl:text-5xl">{rupees(p.price)}</span>
              <span className="ml-1 text-sm opacity-75">{p.period}</span>
            </p>
            <ul className="grid gap-2 text-sm">
              {p.features.map((f) => (
                <li key={f} className="flex items-start gap-2">
                  <Check className="mt-0.5 size-4 shrink-0" aria-hidden />
                  {f}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <SampleNote>Sample prices for demonstration only.</SampleNote>
    </>
  );
}

function VegMark({ veg }: { veg?: boolean }) {
  if (veg === undefined) return null;
  return (
    <span
      className={cn("mt-1 inline-flex size-3.5 shrink-0 items-center justify-center border-2", veg ? "border-green-600" : "border-red-700")}
      role="img"
      aria-label={veg ? "Vegetarian" : "Non-vegetarian"}
    >
      <span className={cn("size-1.5 rounded-full", veg ? "bg-green-600" : "bg-red-700")} />
    </span>
  );
}

function Menu({ ctx, s }: { ctx: Ctx; s: SectionConfig }) {
  const menu = ctx.t.demo.menu ?? [];
  if (menu.length === 0) return null;
  if (s.variant === "b") {
    return (
      <>
        <Heading ctx={ctx} section={s} />
        <div className="grid gap-4 @3xl:grid-cols-3">
          {menu.map((group, i) => (
            <div key={group.section} className={cn("overflow-hidden border border-[var(--t-border)] bg-[var(--t-bg)]", ctx.r.card)}>
              <Art ctx={ctx} icon={ctx.t.demo.gallery[i % ctx.t.demo.gallery.length].icon} tone={i} className="aspect-[2/1] rounded-none" caption={false} />
              <div className="p-5">
                <p className={cn("mb-3 text-lg font-bold", ctx.heading)}>{group.section}</p>
                <ul className="grid gap-2.5 text-sm">
                  {group.items.map((it) => (
                    <li key={it.name} className="flex items-start justify-between gap-3">
                      <span className="flex gap-2">
                        <VegMark veg={it.veg} />
                        {it.name}
                      </span>
                      {it.price !== undefined && <span className="rounded-md bg-[var(--t-surface)] px-2 py-1 text-base font-extrabold tabular-nums whitespace-nowrap text-[var(--t-text)]">{rupees(it.price)}</span>}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          ))}
        </div>
        <SampleNote>Sample items and prices.</SampleNote>
      </>
    );
  }
  return (
    <>
      <Heading ctx={ctx} section={s} />
      <div className="grid gap-10 @3xl:grid-cols-2">
        {menu.map((group) => (
          <div key={group.section}>
            <p className="mb-4 text-xs font-bold tracking-[0.25em] text-[var(--t-accent)] uppercase">{group.section}</p>
            <ul className="grid gap-4">
              {group.items.map((it) => (
                <li key={it.name} className="flex gap-2">
                  <VegMark veg={it.veg} />
                  <div className="min-w-0 flex-1">
                    <p className="flex items-baseline gap-2">
                      <span className="font-semibold">{it.name}</span>
                      <span className="flex-1 translate-y-[-3px] border-b border-dotted border-[var(--t-border)]" aria-hidden />
                      {it.price !== undefined && <span className="rounded-md bg-[var(--t-surface)] px-2 py-1 text-base font-extrabold tabular-nums whitespace-nowrap text-[var(--t-text)]">{rupees(it.price)}</span>}
                    </p>
                    {it.desc && <p className="text-sm text-[var(--t-muted)]">{it.desc}</p>}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <SampleNote>Sample items and prices.</SampleNote>
    </>
  );
}

function initials(name: string) {
  return name
    .replace(/^Dr\.\s*/, "")
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0])
    .join("")
    .toUpperCase();
}

function Team({ ctx, s }: { ctx: Ctx; s: SectionConfig }) {
  const team = ctx.t.demo.team ?? [];
  if (team.length === 0) return null;
  if (s.variant === "b") {
    return (
      <>
        <Heading ctx={ctx} section={s} />
        <ul className="grid gap-3">
          {team.map((m, i) => (
            <li key={`${m.name}-${i}`} className={cn("flex items-center gap-4 border border-[var(--t-border)] bg-[var(--t-bg)] p-4", ctx.r.card)}>
              <span className={cn("flex size-12 shrink-0 items-center justify-center bg-[var(--t-surface)] text-sm font-bold text-[var(--t-primary)]", ctx.r.pill)}>
                {initials(m.name)}
              </span>
              <div className="min-w-0">
                <p className="font-semibold">
                  {m.name} <span className="text-xs font-normal text-[var(--t-muted)]">(sample)</span>
                </p>
                <p className="text-sm text-[var(--t-accent)]">{m.role}</p>
                {m.note && <p className="text-xs text-[var(--t-muted)]">{m.note}</p>}
              </div>
            </li>
          ))}
        </ul>
      </>
    );
  }
  return (
    <>
      <Heading ctx={ctx} section={s} />
      <div className="grid gap-4 @md:grid-cols-2 @3xl:grid-cols-3">
        {team.map((m, i) => (
          <div key={`${m.name}-${i}`} className={cn("overflow-hidden border border-[var(--t-border)] bg-[var(--t-bg)]", ctx.r.card)}>
            <div className="relative">
              <Art ctx={ctx} icon="users" tone={i + 1} className="aspect-square rounded-none" caption={false} />
              <span className="absolute inset-0 flex items-center justify-center text-4xl font-black text-white/90">{initials(m.name)}</span>
            </div>
            <div className="p-4">
              <p className="font-semibold">
                {m.name} <span className="text-xs font-normal text-[var(--t-muted)]">(sample)</span>
              </p>
              <p className="text-sm text-[var(--t-accent)]">{m.role}</p>
              {m.note && <p className="mt-1 text-xs text-[var(--t-muted)]">{m.note}</p>}
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

function Schedule({ ctx, s }: { ctx: Ctx; s: SectionConfig }) {
  const rows = ctx.t.demo.schedule ?? [];
  if (rows.length === 0) return null;
  if (s.variant === "b") {
    return (
      <>
        <Heading ctx={ctx} section={s} />
        <div className="grid gap-3 @md:grid-cols-2 @3xl:grid-cols-4">
          {rows.map((r) => (
            <div key={r.label} className={cn("bg-[var(--t-primary)] p-4 text-[var(--t-on-primary)]", ctx.r.card)}>
              <p className="text-xs font-semibold tracking-wider uppercase opacity-80">{r.label}</p>
              <p className="mt-1 font-semibold">{r.value}</p>
            </div>
          ))}
        </div>
      </>
    );
  }
  return (
    <>
      <Heading ctx={ctx} section={s} />
      <dl className={cn("divide-y divide-[var(--t-border)] border border-[var(--t-border)] bg-[var(--t-bg)]", ctx.r.card)}>
        {rows.map((r) => (
          <div key={r.label} className="grid gap-1 px-5 py-4 @xl:grid-cols-[200px_1fr]">
            <dt className="text-sm font-semibold">{r.label}</dt>
            <dd className="text-sm text-[var(--t-muted)]">{r.value}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}

function Gallery({ ctx, s }: { ctx: Ctx; s: SectionConfig }) {
  const items = ctx.t.demo.gallery;
  if (s.variant === "b") {
    return (
      <>
        <Heading ctx={ctx} section={s} />
        <div className="-mx-5 flex snap-x gap-3 overflow-x-auto px-5 pb-2 @3xl:mx-0 @3xl:grid @3xl:grid-cols-4 @3xl:overflow-visible @3xl:px-0">
          {items.map((g, i) => (
            <Art key={g.label} ctx={ctx} icon={g.icon} label={g.label} tone={i} className="aspect-[3/4] w-56 shrink-0 snap-start @3xl:w-auto" />
          ))}
        </div>
      </>
    );
  }
  return (
    <>
      <Heading ctx={ctx} section={s} />
      <div className="grid auto-rows-[140px] grid-cols-2 gap-3 @3xl:auto-rows-[200px] @3xl:grid-cols-4">
        {items.map((g, i) => (
          <Art
            key={g.label}
            ctx={ctx}
            icon={g.icon}
            label={g.label}
            tone={i}
            className={cn(i === 0 && "col-span-2 row-span-2", i === 3 && "@3xl:col-span-2")}
          />
        ))}
      </div>
    </>
  );
}

function Testimonials({ ctx, s }: { ctx: Ctx; s: SectionConfig }) {
  const items = ctx.t.demo.testimonials ?? [];
  if (items.length === 0) return null;
  return (
    <>
      <Heading ctx={ctx} section={s} />
      <div className="grid gap-4 @3xl:grid-cols-2">
        {items.map((q, i) => (
          <figure key={i} className={cn("border border-[var(--t-border)] bg-[var(--t-bg)] p-6", ctx.r.card)}>
            <Quote className="size-6 text-[var(--t-accent)]" aria-hidden />
            <blockquote className="mt-3 text-base">“{q.quote}”</blockquote>
            <figcaption className="mt-4 flex flex-wrap items-center gap-2 text-sm text-[var(--t-muted)]">
              <span className="flex text-[var(--t-accent)]" aria-hidden>
                {Array.from({ length: 5 }).map((_, k) => (
                  <Star key={k} className="size-3.5 fill-current" />
                ))}
              </span>
              {q.name} · {q.context}
            </figcaption>
          </figure>
        ))}
      </div>
      <SampleNote>Illustrative sample reviews — real reviews are added only with the customer&apos;s permission.</SampleNote>
    </>
  );
}

function Faq({ ctx, s }: { ctx: Ctx; s: SectionConfig }) {
  const items = ctx.t.demo.faqs ?? [];
  if (items.length === 0) return null;
  return (
    <>
      <Heading ctx={ctx} section={s} />
      <div className="grid gap-3">
        {items.map((f) => (
          <details key={f.q} className={cn("group border border-[var(--t-border)] bg-[var(--t-bg)] p-4", ctx.r.card)}>
            <summary className="cursor-pointer list-none font-semibold marker:hidden">
              <span className="flex items-center justify-between gap-3">
                {f.q}
                <span className="text-[var(--t-primary)] transition-transform group-open:rotate-45" aria-hidden>
                  +
                </span>
              </span>
            </summary>
            <p className="mt-2 text-sm text-[var(--t-muted)]">{f.a}</p>
          </details>
        ))}
      </div>
    </>
  );
}

function Cta({ ctx, s }: { ctx: Ctx; s: SectionConfig }) {
  return (
    <div className={cn("relative isolate overflow-hidden bg-[var(--t-primary)] px-6 py-10 text-[var(--t-on-primary)] @3xl:px-12 @3xl:py-14", ctx.r.card)}>
      <div className="absolute inset-0 -z-10 opacity-20" style={patternImage(ctx.t.theme.pattern === "none" ? "dots" : ctx.t.theme.pattern, ctx.t.theme.onPrimary)} />
      <div className="flex flex-col gap-5 @3xl:flex-row @3xl:items-center @3xl:justify-between">
        <div>
          <h2 className={cn("text-2xl @3xl:text-3xl", ctx.heading)}>{s.title}</h2>
          {ctx.t.demo.primaryCtaHi && (
            <p lang="hi" className="mt-1 opacity-85">
              {ctx.t.demo.primaryCtaHi}
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-3">
          <a href="#contact" className={cn("inline-flex min-h-11 items-center gap-2 bg-[var(--t-on-primary)] px-5 text-sm font-semibold text-[var(--t-primary)]", ctx.r.button)}>
            <Phone className="size-4" aria-hidden />
            Call
          </a>
          <a href="#contact" className={cn("inline-flex min-h-11 items-center gap-2 bg-[#25D366] px-5 text-sm font-semibold text-white", ctx.r.button)}>
            <MessageCircle className="size-4" aria-hidden />
            WhatsApp
          </a>
        </div>
      </div>
    </div>
  );
}

function Contact({ ctx, s }: { ctx: Ctx; s: SectionConfig }) {
  const d = ctx.t.demo;
  const actions = (
    <div className="flex flex-wrap gap-2">
      <ActionChip ctx={ctx} icon={<Phone className="size-4" aria-hidden />} label="Call" />
      <ActionChip ctx={ctx} icon={<MessageCircle className="size-4 text-[#25D366]" aria-hidden />} label="WhatsApp" />
      <ActionChip ctx={ctx} icon={<MapPin className="size-4" aria-hidden />} label="Directions" />
    </div>
  );
  const info = (
    <div className="grid gap-4">
      <div className="flex gap-3">
        <MapPin className="mt-0.5 size-5 shrink-0 text-[var(--t-primary)]" aria-hidden />
        <div>
          <p className="font-semibold">{d.area}</p>
          <p className="text-xs text-[var(--t-muted)]">Fictional sample location — the real address and Google Maps link are added from the client&apos;s details.</p>
        </div>
      </div>
      <div className="flex gap-3">
        <SiteIcon name="clock" className="mt-0.5 size-5 shrink-0 text-[var(--t-primary)]" />
        <p className="text-sm">{d.hoursSummary}</p>
      </div>
      {actions}
      <p className="text-xs text-[var(--t-muted)]">In the real website these buttons call, open WhatsApp and show directions using the business&apos;s own number and address.</p>
    </div>
  );
  const form = (
    <form className={cn("grid gap-3 border border-[var(--t-border)] bg-[var(--t-bg)] p-5", ctx.r.card)} aria-label="Demo enquiry form (not connected)">
      <DemoInput label="Your name" />
      <DemoInput label="Mobile number" />
      <label className="grid gap-1 text-xs font-medium text-[var(--t-muted)]">
        Message
        <textarea disabled rows={3} placeholder="Message (demo)" className="rounded-md border border-[var(--t-border)] bg-[var(--t-surface)] px-3 py-2 text-sm" />
      </label>
      <button type="button" disabled className={cn("min-h-11 bg-[var(--t-primary)] text-sm font-semibold text-[var(--t-on-primary)] opacity-80", ctx.r.button)}>
        Send enquiry
      </button>
      <p className="text-[10px] text-[var(--t-muted)]">Demo form — not connected. Nothing you type here is sent.</p>
    </form>
  );
  return (
    <>
      <Heading ctx={ctx} section={s} />
      {s.variant === "b" ? (
        <div className="grid gap-8 @3xl:grid-cols-[1fr_1.1fr]">
          {form}
          {info}
        </div>
      ) : (
        <div className="grid gap-8 @3xl:grid-cols-2">
          {info}
          <div className="grid gap-4">
            <div className={cn("relative flex aspect-[16/9] items-center justify-center overflow-hidden border border-[var(--t-border)] bg-[var(--t-surface)]", ctx.r.card)}>
              <div className="absolute inset-0 opacity-60" style={patternImage("grid", ctx.t.theme.border)} />
              <span className="relative flex items-center gap-2 text-sm font-medium text-[var(--t-muted)]">
                <MapPin className="size-5 text-[var(--t-primary)]" aria-hidden />
                Map placeholder — opens Google Maps directions on the real site
              </span>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function ActionChip({ ctx, icon, label }: { ctx: Ctx; icon: React.ReactNode; label: string }) {
  return (
    <a href="#contact" className={cn("inline-flex min-h-11 items-center gap-2 border border-[var(--t-border)] bg-[var(--t-bg)] px-4 text-sm font-semibold", ctx.r.button)}>
      {icon}
      {label}
    </a>
  );
}

function SampleNote({ children }: { children: React.ReactNode }) {
  return <p className="mt-4 text-xs text-[var(--t-muted)] italic">{children}</p>;
}

const SECTION_COMPONENTS: Record<SectionConfig["kind"], (p: { ctx: Ctx; s: SectionConfig }) => React.ReactNode> = {
  highlights: Highlights,
  about: About,
  services: Services,
  pricing: Pricing,
  menu: Menu,
  team: Team,
  schedule: Schedule,
  gallery: Gallery,
  testimonials: Testimonials,
  faq: Faq,
  cta: Cta,
  contact: Contact,
};

export function SampleBanner() {
  return (
    <div className="bg-amber-300 px-4 py-1.5 text-center text-xs font-semibold text-amber-950">
      SAMPLE DESIGN · <span lang="hi">नमूना डिज़ाइन</span> — fictional business and demo content. Real photos, prices and contact
      details come from the client.
    </div>
  );
}

/**
 * @param mode "full" renders the whole page; "thumbnail" renders nav, hero and
 *   the first section only (for gallery cards).
 */
export function SiteRenderer({ template, mode = "full", className, page = template.pages[0] }: { template: SiteTemplate; mode?: "full" | "thumbnail"; className?: string; page?: string }) {
  const theme = template.theme;
  const ctx: Ctx = {
    t: template,
    r: radius(theme),
    heading: cn(theme.headingCase === "upper" && "uppercase tracking-wide", theme.font === "condensed" ? "font-black tracking-tight" : "font-bold"),
  };
  const sections = mode === "thumbnail" ? template.sections.slice(0, 1) : template.pageMode === "multi" ? sectionsForPage(template, page) : template.sections;

  const style = {
    "--t-bg": theme.background,
    "--t-surface": theme.surface,
    "--t-text": theme.text,
    "--t-muted": theme.muted,
    "--t-primary": theme.primary,
    "--t-on-primary": theme.onPrimary,
    "--t-accent": theme.accent,
    "--t-border": theme.border,
    fontFamily: FONTS[theme.font],
    fontStretch: theme.font === "condensed" ? "condensed" : undefined,
  } as React.CSSProperties;

  return (
    <div className={cn("@container overflow-hidden bg-[var(--t-bg)] text-[var(--t-text)] antialiased", className)} style={style} data-template={template.id} data-visual-look={template.visualLook ?? ""} data-motion={template.pageMode === "multi" ? "depth" : "static"}>
      {mode === "full" && <SampleBanner />}
      <Nav ctx={ctx} currentPage={page} />
      {(template.pageMode !== "multi" || templatePageSlug(page) === "home") && <Hero ctx={ctx} />}
      {sections.map((s, i) => {
        const Section = SECTION_COMPONENTS[s.kind];
        const alt = i % 2 === 0;
        return (
          <section
            key={`${s.kind}-${i}`}
            id={s.kind}
            className={cn("scroll-mt-4 px-5 py-14 @3xl:px-10 @3xl:py-20", alt ? "bg-[var(--t-surface)]" : "bg-[var(--t-bg)]")}
          >
            <div className="mx-auto max-w-6xl">
              <Section ctx={ctx} s={s} />
            </div>
          </section>
        );
      })}
      {mode === "full" && (
        <footer className="border-t border-[var(--t-border)] px-5 py-8 text-center text-xs text-[var(--t-muted)] @3xl:px-10">
          <p className="font-semibold text-[var(--t-text)]">{template.demo.businessName} (sample)</p>
          <p className="mt-1">Fictional demo content for design preview. Not a real business. Design: {template.name} · v{template.version}</p>
        </footer>
      )}
    </div>
  );
}

function sectionsForPage(template: SiteTemplate, page: string): SectionConfig[] {
  if (template.sections.some((section) => section.page)) {
    return template.sections.filter((section) => section.page && templatePageSlug(section.page) === templatePageSlug(page));
  }
  const pageIndex = template.pages.findIndex((item) => templatePageSlug(item) === templatePageSlug(page));
  if (pageIndex <= 0 || template.pages.length <= 1) return template.sections.filter((s) => s.kind !== "contact").slice(0, 2);

  const contact = template.sections.filter((s) => s.kind === "contact");
  const middlePages = Math.max(1, template.pages.length - 2);
  const nonContact = template.sections.filter((s) => s.kind !== "contact");
  const homeCount = Math.min(2, Math.max(1, Math.ceil(nonContact.length / template.pages.length)));
  const remaining = nonContact.slice(homeCount);
  const bucket = pageIndex - 1;

  if (pageIndex === template.pages.length - 1) return [...(remaining.slice(bucket, bucket + 1)), ...contact];
  const start = Math.floor((bucket * remaining.length) / middlePages);
  const end = Math.floor(((bucket + 1) * remaining.length) / middlePages);
  return remaining.slice(start, Math.max(start + 1, end));
}
