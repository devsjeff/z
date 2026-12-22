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
import { ArrowRight, Check, MapPin, MessageCircle, Phone, Plus, Quote, Star } from "lucide-react";
import { demoPagePath, templatePageSlug } from "@/lib/site-templates/catalog";
import { pageRole } from "@/lib/site-templates/enrich";
import type { SectionConfig, SiteTemplate } from "@/lib/site-templates/types";
import {
  Art, cardClass, DemoInput, DisplayText, Eyebrow, initials, makeCtx, MapArt, Ornament, pad, Price, PrimaryButton,
  rupees, SampleNote, SectionHead, themeVars, WhatsAppButton, type Ctx,
} from "./render-kit";
import { SiteIcon } from "./site-icon";

const PAD = "px-5 @3xl:px-[5%]";
const WRAP = "mx-auto w-full max-w-[1600px]";

type SectionProps = { ctx: Ctx; s: SectionConfig };

const pageHref = (ctx: Ctx, page: string) => demoPagePath(ctx.t.slug, page);

/** "See everything" link from a home-page teaser to the page that shows the full list. */
function MoreLink({ ctx, s, label }: SectionProps & { label: string }) {
  if (!s.limit) return null;
  const target = ctx.t.sections.find((x) => x.kind === s.kind && x.page && x.page !== s.page && !x.limit)?.page;
  if (!target) return null;
  return (
    <a href={pageHref(ctx, target)} className="tp-label group mt-10 inline-flex min-h-11 items-center gap-2 border-b-2 border-[var(--t-primary)] text-base font-bold">
      {label}
      <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" aria-hidden />
    </a>
  );
}

const limited = <T,>(items: T[], s: SectionConfig) => (s.limit ? items.slice(0, s.limit) : items);

// ------------------------------------------------------------------ nav

function Brand({ ctx }: { ctx: Ctx }) {
  return (
    <a href={demoPagePath(ctx.t.slug, "Home")} className="flex min-w-0 items-center gap-3">
      <span className={cn("grid size-11 shrink-0 place-items-center bg-[var(--t-primary)] text-[var(--t-on-primary)] @3xl:size-12", ctx.r.pill)}>
        <SiteIcon name={ctx.t.heroArt} className="size-6" />
      </span>
      <span className="grid min-w-0">
        <span className="tp-display min-w-0 text-lg leading-tight @3xl:text-2xl">{ctx.t.demo.businessName}</span>
        <span className="tp-label text-[0.62rem] font-semibold tracking-[0.22em] text-[var(--t-muted)] uppercase">Sample site</span>
      </span>
    </a>
  );
}

function Nav({ ctx }: { ctx: Ctx }) {
  const centered = ctx.t.nav === "centered";
  return (
    <header className="relative z-10 border-b border-[var(--t-line)] bg-[var(--t-bg)]">
      <div className={PAD}>
        <div className={cn(WRAP, "flex items-center justify-between gap-4 py-4 @3xl:py-5", centered && "@4xl:grid @4xl:grid-cols-[1fr_auto_1fr]")}>
          {centered && <p className="tp-label hidden text-sm text-[var(--t-muted)] @4xl:block">{ctx.t.demo.hoursSummary}</p>}
          <Brand ctx={ctx} />
          <div className="flex shrink-0 justify-end gap-2">
            {ctx.t.nav === "minimal" ? (
              <a href={ctx.contactHref} aria-label="Chat" className={cn("tp-label inline-flex min-h-11 items-center gap-2 bg-[#106b40] px-4 text-sm font-semibold text-white", ctx.r.button)}>
                <MessageCircle className="size-4" aria-hidden />
                Chat
              </a>
            ) : (
              <PrimaryButton ctx={ctx} className="hidden min-h-11 px-5 py-2 @2xl:inline-flex">
                {ctx.t.demo.primaryCta}
              </PrimaryButton>
            )}
          </div>
        </div>
      </div>
      <nav aria-label="Sample site" className={cn("tp-scroll-x overflow-x-auto border-t border-[var(--t-line)]", PAD)}>
        <div className={cn(WRAP, "flex w-max min-w-full gap-x-7", centered && "justify-center")}>
          {ctx.t.pages.map((page) => (
            <a
              key={page}
              href={pageHref(ctx, page)}
              aria-current={templatePageSlug(page) === templatePageSlug(ctx.page) ? "page" : undefined}
              className="tp-label inline-flex min-h-12 shrink-0 items-center text-[0.92rem] font-semibold whitespace-nowrap text-[var(--t-muted)] hover:text-[var(--t-text)] aria-[current=page]:text-[var(--t-text)]"
            >
              {page}
            </a>
          ))}
        </div>
      </nav>
    </header>
  );
}

// ------------------------------------------------------------------ hero

function HeroText({ ctx, light = false, center = false, size = "text-[clamp(2.6rem,5.6cqw,6.4rem)]" }: { ctx: Ctx; light?: boolean; center?: boolean; size?: string }) {
  const d = ctx.t.demo;
  return (
    <div className={cn("template-hero-copy grid min-w-0 content-start gap-5 @3xl:gap-6", center && "justify-items-center text-center")}>
      <Eyebrow ctx={ctx} light={light}>
        {d.area}
      </Eyebrow>
      <h1 className={cn("tp-display max-w-[16ch] text-balance", size, "leading-[1.03]", light && "text-white")}>
        <DisplayText ctx={ctx} text={d.tagline} />
      </h1>
      <p lang="hi" className={cn("text-xl font-medium @3xl:text-2xl", light ? "text-white/90" : "text-[var(--t-accent)]")}>
        {d.taglineHi}
      </p>
      <p className={cn("max-w-[52ch] text-base leading-relaxed @3xl:text-xl", light ? "text-white/85" : "text-[var(--t-muted)]")}>{d.intro}</p>
      <div className={cn("flex flex-wrap gap-3 pt-2", center && "justify-center")}>
        <PrimaryButton ctx={ctx} className="min-h-14 px-7">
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

function StatBar({ ctx, light = false }: { ctx: Ctx; light?: boolean }) {
  const stats = ctx.t.demo.stats ?? [];
  if (stats.length === 0) return null;
  return (
    <dl className={cn("grid grid-cols-2 border-t @3xl:grid-cols-4", light ? "border-white/25 text-white" : "border-[var(--t-line)]")}>
      {stats.slice(0, 4).map((x) => (
        <div key={x.label} className="grid content-start gap-1 py-5 pr-4 @3xl:py-7">
          <dt className="sr-only">{x.label}</dt>
          <dd className="tp-display text-3xl leading-none text-balance @3xl:text-4xl">{x.value}</dd>
          <dd className={cn("tp-label text-xs tracking-wide uppercase @3xl:text-sm", light ? "text-white/70" : "text-[var(--t-muted)]")}>{x.label}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Small card that floats over hero artwork with one headline figure. */
function FloatingStat({ ctx, className }: { ctx: Ctx; className?: string }) {
  const stat = ctx.t.demo.stats?.[0];
  if (!stat) return null;
  return (
    <div className={cn("absolute hidden max-w-[14rem] gap-1 p-5 @lg:grid", cardClass(ctx), "bg-[var(--t-bg)]", className)}>
      <span className="tp-display text-4xl leading-none text-[var(--t-primary)]">{stat.value}</span>
      <span className="tp-label text-xs tracking-wide text-[var(--t-muted)] uppercase">{stat.label} · sample</span>
    </div>
  );
}

function Hero({ ctx }: { ctx: Ctx }) {
  const t = ctx.t;
  const d = t.demo;
  const art = (i: number) => d.gallery[i % d.gallery.length];
  switch (t.hero) {
    case "fullbleed":
      return (
        <section className="relative isolate">
          <Art ctx={ctx} icon={t.heroArt} className="absolute inset-0 -z-10 rounded-none" caption={false} background />
          <div className="absolute inset-0 -z-10 bg-gradient-to-t from-black/95 via-black/65 to-black/15 @4xl:bg-gradient-to-r @4xl:from-black/90 @4xl:via-black/60 @4xl:to-black/5" />
          <div className={PAD}>
            <div className={cn(WRAP, "flex min-h-[620px] flex-col justify-end pt-56 @4xl:min-h-[760px] @4xl:pt-24")}>
              <div className="min-w-0 pb-10 @4xl:max-w-[60%] @4xl:pb-16">
                <HeroText ctx={ctx} light />
              </div>
              <StatBar ctx={ctx} light />
            </div>
          </div>
        </section>
      );
    case "centered":
      return (
        <section className={cn("py-14 @3xl:py-24", PAD)}>
          <div className={WRAP}>
            <div className="mx-auto grid max-w-5xl justify-items-center">
              <HeroText ctx={ctx} center />
            </div>
            <div className="mt-12 grid grid-cols-2 gap-3 @3xl:mt-20 @3xl:grid-cols-4 @3xl:gap-6">
              {[0, 1, 2, 3].map((i) => (
                <Art key={i} ctx={ctx} icon={art(i).icon} label={art(i).label} tone={i} shape={i % 2 ? "rect" : "arch"} className={cn("aspect-[3/4]", i % 2 ? "@3xl:mt-14" : "")} />
              ))}
            </div>
          </div>
        </section>
      );
    case "editorial":
      return (
        <section className={cn("py-10 @3xl:py-16", PAD)}>
          <div className={WRAP}>
            <div className="template-hero-copy border-b border-[var(--t-text)] pb-8 @3xl:pb-12">
              <p className="tp-label text-sm tracking-[0.24em] text-[var(--t-muted)] uppercase">{d.area}</p>
              <h1 className="tp-display mt-5 text-[clamp(2.9rem,9.2cqw,10rem)] leading-[1] text-balance">
                <DisplayText ctx={ctx} text={d.tagline} />
              </h1>
              <p lang="hi" className="mt-5 text-xl text-[var(--t-accent)] @3xl:text-3xl">
                {d.taglineHi}
              </p>
            </div>
            <div className="mt-8 grid gap-8 @3xl:grid-cols-[0.8fr_1.2fr] @3xl:items-start @3xl:gap-14">
              <div className="grid gap-6">
                <p className="max-w-[46ch] text-lg leading-relaxed text-[var(--t-muted)] @3xl:text-xl">{d.intro}</p>
                <div className="flex flex-wrap gap-3">
                  <PrimaryButton ctx={ctx}>{d.primaryCta}</PrimaryButton>
                  <WhatsAppButton ctx={ctx} />
                </div>
                <StatBar ctx={ctx} />
              </div>
              <Art ctx={ctx} icon={t.heroArt} illustration className="aspect-[4/3] @3xl:aspect-[16/11]" />
            </div>
          </div>
        </section>
      );
    case "card":
      return (
        <section className="relative isolate">
          <Art ctx={ctx} icon={t.heroArt} className="absolute inset-0 -z-10 rounded-none" caption={false} tone={1} background />
          <div className="absolute inset-0 -z-10 bg-gradient-to-r from-black/90 via-black/65 to-black/25" />
          <div className={cn("py-16 @3xl:py-28", PAD)}>
            <div className={cn(WRAP, "grid gap-10 @4xl:grid-cols-[1.2fr_0.8fr] @4xl:items-center @4xl:gap-16")}>
              <HeroText ctx={ctx} light />
              <div className={cn("grid gap-5 bg-[var(--t-bg)] p-7 shadow-2xl @3xl:p-10", ctx.r.card)}>
                <p className="tp-display text-3xl">{d.primaryCta}</p>
                <DemoInput label="Your name" />
                <DemoInput label="Mobile number" />
                <PrimaryButton ctx={ctx} className="w-full">
                  Send enquiry
                </PrimaryButton>
                <p className="flex items-center gap-1.5 text-xs text-[var(--t-muted)]">
                  <SiteIcon name="clock" className="size-3.5" /> {d.hoursSummary}
                </p>
                <p className="text-[10px] text-[var(--t-muted)]">Demo form — not connected.</p>
              </div>
            </div>
          </div>
        </section>
      );
    case "arch":
      return (
        <section className={cn("py-12 @3xl:py-20", PAD)}>
          <div className={cn(WRAP, "grid gap-10 @4xl:grid-cols-[1.15fr_0.85fr] @4xl:items-center @4xl:gap-16")}>
            <div className="grid gap-10">
              <HeroText ctx={ctx} />
              <StatBar ctx={ctx} />
            </div>
            <div className="relative mx-auto w-full max-w-[34rem]">
              <Art ctx={ctx} icon={t.heroArt} illustration shape="arch" className="aspect-[3/4]" />
              <FloatingStat ctx={ctx} className="bottom-6 -left-3 @4xl:-left-10" />
            </div>
          </div>
        </section>
      );
    case "poster":
      return (
        <section className={cn("bg-[var(--t-primary)] py-14 text-[var(--t-on-primary)] @3xl:py-24", PAD)}>
          <div className={cn(WRAP, "template-hero-copy grid gap-10")}>
            <p className="tp-label flex flex-wrap items-center gap-3 text-sm font-semibold tracking-[0.22em] uppercase">
              <span className="h-px w-10 bg-current" aria-hidden />
              {d.area}
            </p>
            <h1 className="tp-display max-w-[18ch] text-[clamp(2.9rem,7.6cqw,8.5rem)] leading-[1.02] text-balance">
              <DisplayText ctx={ctx} text={d.tagline} />
            </h1>
            <div className="grid gap-10 @4xl:grid-cols-[1fr_auto] @4xl:items-center">
              <div className="grid max-w-2xl gap-5">
                <p lang="hi" className="text-2xl font-medium">
                  {d.taglineHi}
                </p>
                <p className="text-base leading-relaxed opacity-90 @3xl:text-xl">{d.intro}</p>
                <div className="flex flex-wrap gap-3">
                  <PrimaryButton ctx={ctx} className="bg-[var(--t-on-primary)] text-[var(--t-primary)]">
                    {d.primaryCta}
                  </PrimaryButton>
                  <a href={ctx.contactHref} className={cn("tp-label inline-flex min-h-12 items-center gap-2 border border-current px-5 font-semibold", ctx.r.button)}>
                    <MessageCircle className="size-4" aria-hidden />
                    WhatsApp
                  </a>
                </div>
              </div>
              <Art ctx={ctx} icon={t.heroArt} illustration shape="circle" className="mx-auto aspect-square w-full max-w-[26rem] @4xl:w-[26rem]" />
            </div>
          </div>
        </section>
      );
    case "mosaic":
      return (
        <section className={cn("py-10 @3xl:py-16", PAD)}>
          <div className={cn(WRAP, "grid gap-10 @4xl:grid-cols-2 @4xl:items-center @4xl:gap-14")}>
            <div className="grid gap-10">
              <HeroText ctx={ctx} />
              <StatBar ctx={ctx} />
            </div>
            <div className="grid grid-cols-2 gap-3 @3xl:gap-5">
              <Art ctx={ctx} icon={t.heroArt} illustration shape="arch" className="row-span-2 min-h-[24rem]" />
              <Art ctx={ctx} icon={art(0).icon} label={art(0).label} tone={1} className="aspect-square" />
              <Art ctx={ctx} icon={art(1).icon} label={art(1).label} tone={2} shape="circle" className="aspect-square" />
              <Art ctx={ctx} icon={art(2).icon} label={art(2).label} tone={3} className="col-span-2 aspect-[21/9]" />
            </div>
          </div>
        </section>
      );
    default:
      return (
        <section className={cn("py-10 @3xl:py-20", PAD)}>
          <div className={cn(WRAP, "grid gap-10 @4xl:grid-cols-[1.05fr_0.95fr] @4xl:items-center @4xl:gap-16")}>
            <div className="grid gap-10">
              <HeroText ctx={ctx} />
              <StatBar ctx={ctx} />
            </div>
            <div className="relative">
              <Art ctx={ctx} icon={t.heroArt} illustration className="aspect-[4/3] @4xl:aspect-[4/5]" />
              <FloatingStat ctx={ctx} className="-bottom-5 left-4 @4xl:-left-8" />
            </div>
          </div>
        </section>
      );
  }
}

const PAGE_HI: Record<ReturnType<typeof pageRole>, string> = {
  home: "मुख्य पृष्ठ", about: "हमारे बारे में", offer: "हमारी सेवाएँ", collection: "संग्रह", pricing: "कीमत", gallery: "गैलरी",
  team: "हमारी टीम", schedule: "समय", reviews: "ग्राहकों की राय", journal: "जानकारी", process: "काम कैसे होता है",
  faq: "अक्सर पूछे जाने वाले सवाल", info: "जानकारी", booking: "बुकिंग", contact: "संपर्क करें",
};

/** The large opening banner of every inner page. */
function PageBanner({ ctx }: { ctx: Ctx }) {
  const d = ctx.t.demo;
  const index = Math.max(0, ctx.t.pages.findIndex((p) => templatePageSlug(p) === templatePageSlug(ctx.page)));
  const art = d.gallery[index % d.gallery.length];
  return (
    <section className={cn("relative isolate overflow-hidden bg-[var(--t-band)] text-[var(--t-on-band)]", PAD)}>
      <div className={cn(WRAP, "template-hero-copy grid gap-10 py-14 @3xl:py-24 @4xl:grid-cols-[1.25fr_0.75fr] @4xl:items-center @4xl:gap-16")}>
        <div className="grid gap-5">
          <p className="tp-label text-xs font-semibold tracking-[0.22em] uppercase opacity-75">
            <a href={demoPagePath(ctx.t.slug, "Home")} className="underline underline-offset-4">
              Home
            </a>{" "}
            / {ctx.page}
          </p>
          <h1 className="tp-display text-[clamp(3rem,8.5cqw,8.5rem)] leading-[1.02] text-balance">
            <DisplayText ctx={ctx} text={ctx.page} />
          </h1>
          <p lang="hi" className="text-xl font-medium @3xl:text-3xl">
            {PAGE_HI[pageRole(ctx.page)]}
          </p>
          <p className="max-w-[52ch] text-base leading-relaxed opacity-85 @3xl:text-xl">{d.intro}</p>
          <div className="flex flex-wrap gap-3 pt-2">
            <PrimaryButton ctx={ctx}>{d.primaryCta}</PrimaryButton>
          </div>
        </div>
        <Art ctx={ctx} icon={art.icon} label={art.label} tone={index} shape={index % 3 === 0 ? "arch" : "rect"} className="aspect-[4/3] @4xl:aspect-square" />
      </div>
    </section>
  );
}

// ------------------------------------------------------------------ sections

function Highlights({ ctx, s }: SectionProps) {
  const items = ctx.t.demo.highlights;
  return (
    <>
      <SectionHead ctx={ctx} s={s} />
      {s.variant === "b" ? (
        <div className="grid border-y border-[var(--t-line)] @3xl:grid-cols-2 @5xl:grid-cols-4">
          {items.map((h) => (
            <div key={h.title} className="grid content-start gap-5 border-b border-[var(--t-line)] py-8 last:border-b-0 @3xl:border-r @3xl:px-8 @3xl:py-12 @3xl:last:border-r-0 @5xl:border-b-0">
              <SiteIcon name={h.icon} className="size-10 text-[var(--t-primary)]" />
              <p className="tp-display text-2xl @3xl:text-3xl">{h.title}</p>
              <p className="text-base leading-relaxed text-[var(--t-muted)] @3xl:text-lg">{h.text}</p>
            </div>
          ))}
        </div>
      ) : s.variant === "c" ? (
        <ol className="border-t border-[var(--t-text)]">
          {items.map((h, i) => (
            <li key={h.title} className="grid gap-3 border-b border-[var(--t-line)] py-8 @3xl:grid-cols-[8rem_1fr_1.3fr] @3xl:items-center @3xl:gap-10 @3xl:py-10">
              <span className="tp-display text-4xl text-[var(--t-primary)] @3xl:text-6xl">{pad(i + 1)}</span>
              <p className="tp-display text-2xl @3xl:text-4xl">{h.title}</p>
              <p className="max-w-[52ch] text-base leading-relaxed text-[var(--t-muted)] @3xl:text-lg">{h.text}</p>
            </li>
          ))}
        </ol>
      ) : (
        <div className="grid gap-5 @md:grid-cols-2 @5xl:grid-cols-4 @5xl:gap-6">
          {items.map((h) => (
            <div key={h.title} className={cardClass(ctx, "template-depth-card grid min-h-64 content-between gap-10 p-7 @3xl:p-9")}>
              <span className={cn("grid size-16 place-items-center bg-[var(--t-soft)] text-[var(--t-primary)]", ctx.r.pill)}>
                <SiteIcon name={h.icon} className="size-8" />
              </span>
              <div className="grid gap-3">
                <p className="tp-display text-2xl">{h.title}</p>
                <p className="text-base leading-relaxed text-[var(--t-muted)]">{h.text}</p>
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

function Points({ points, className }: { points: string[]; className?: string }) {
  return (
    <ul className={cn("grid gap-4", className)}>
      {points.map((p) => (
        <li key={p} className="flex items-start gap-3 text-base leading-relaxed @3xl:text-lg">
          <Check className="mt-1 size-5 shrink-0 text-[var(--t-primary)]" aria-hidden />
          {p}
        </li>
      ))}
    </ul>
  );
}

function About({ ctx, s }: SectionProps) {
  const about = ctx.t.demo.about;
  if (!about) return null;
  const art = (i: number) => ctx.t.demo.gallery[i % ctx.t.demo.gallery.length];
  if (s.variant === "c") {
    return (
      <>
        <SectionHead ctx={ctx} s={s} />
        <p className="tp-display max-w-[30ch] text-[clamp(1.8rem,4cqw,3.8rem)] leading-[1.2] text-balance">{about.text}</p>
        <div className="mt-12 grid gap-8 border-t border-[var(--t-line)] pt-10 @3xl:grid-cols-3">
          {about.points.map((p) => (
            <p key={p} className="text-base leading-relaxed text-[var(--t-muted)] @3xl:text-lg">
              {p}
            </p>
          ))}
        </div>
        <div className="mt-12 grid gap-4 @3xl:grid-cols-[1.4fr_1fr] @3xl:gap-6">
          <Art ctx={ctx} icon={art(1).icon} label={art(1).label} tone={1} className="aspect-[16/9]" />
          <Art ctx={ctx} icon={art(2).icon} label={art(2).label} tone={2} className="aspect-[16/9] @3xl:aspect-auto" />
        </div>
      </>
    );
  }
  const media =
    s.variant === "b" ? (
      <div className="grid grid-cols-2 gap-4">
        <Art ctx={ctx} icon={art(0).icon} label={art(0).label} tone={0} shape="arch" className="aspect-[3/5]" />
        <Art ctx={ctx} icon={art(3).icon} label={art(3).label} tone={3} className="mt-14 aspect-[3/5]" />
      </div>
    ) : (
      <Art ctx={ctx} icon={art(0).icon} label={art(0).label} tone={3} className="aspect-[4/5] w-full" />
    );
  return (
    <>
      <SectionHead ctx={ctx} s={s} />
      <div className={cn("grid gap-10 @3xl:items-center @3xl:gap-20", s.variant === "b" ? "@3xl:grid-cols-[1.1fr_0.9fr]" : "@3xl:grid-cols-2")}>
        {media}
        <div className="grid gap-8">
          <p className="text-2xl leading-relaxed @3xl:text-3xl">{about.text}</p>
          <Points points={about.points} className="border-t border-[var(--t-line)] pt-8" />
        </div>
      </div>
    </>
  );
}

function Services({ ctx, s }: SectionProps) {
  const all = ctx.t.demo.services ?? [];
  if (all.length === 0) return null;
  const items = limited(all, s);
  const more = <MoreLink ctx={ctx} s={s} label="See every service" />;
  if (s.variant === "b" || s.variant === "c") {
    return (
      <>
        <SectionHead ctx={ctx} s={s} />
        <ol className={cn("border-t border-[var(--t-text)]", s.variant === "c" && "grid @3xl:grid-cols-2 @3xl:gap-x-14")}>
          {items.map((it, i) => (
            <li key={it.name} className="grid gap-3 border-b border-[var(--t-line)] py-8 @3xl:grid-cols-[4rem_1fr_auto] @3xl:items-center @3xl:gap-8">
              <span className="tp-display text-3xl text-[var(--t-primary)] tabular-nums">{pad(i + 1)}</span>
              <div className="min-w-0">
                <p className={cn("tp-display", s.variant === "b" ? "text-3xl @3xl:text-5xl" : "text-2xl @3xl:text-3xl", "leading-tight")}>{it.name}</p>
                <p className="mt-2 max-w-[56ch] text-base leading-relaxed text-[var(--t-muted)]">{it.desc}</p>
              </div>
              <Price value={it.price} note={it.priceNote} />
            </li>
          ))}
        </ol>
        {more}
      </>
    );
  }
  const card = (it: (typeof items)[number], i: number, big = false) => (
    <article key={it.name} className={cardClass(ctx, cn("template-depth-card grid content-start overflow-hidden", big && "@3xl:col-span-2 @3xl:row-span-2"))}>
      <Art ctx={ctx} icon={it.icon} tone={i} className={cn("rounded-none", big ? "aspect-[4/3] @3xl:aspect-[16/11]" : "aspect-[16/11]")} caption={false} />
      <div className="grid gap-3 p-7 @3xl:p-9">
        <p className={cn("tp-display", big ? "text-3xl @3xl:text-5xl" : "text-2xl @3xl:text-3xl", "leading-tight")}>{it.name}</p>
        <p className="text-base leading-relaxed text-[var(--t-muted)] @3xl:text-lg">{it.desc}</p>
        <Price value={it.price} note={it.priceNote} />
      </div>
    </article>
  );
  return (
    <>
      <SectionHead ctx={ctx} s={s} />
      <div className="grid gap-5 @md:grid-cols-2 @5xl:grid-cols-3 @5xl:gap-8">{items.map((it, i) => card(it, i, s.variant === "d" && i === 0))}</div>
      {more}
    </>
  );
}

function Pricing({ ctx, s }: SectionProps) {
  const plans = ctx.t.demo.plans ?? [];
  if (plans.length === 0) return null;
  if (s.variant === "b") {
    return (
      <>
        <SectionHead ctx={ctx} s={s} />
        <div className={cardClass(ctx, "overflow-hidden")}>
          <table className="w-full text-left text-base @3xl:text-lg">
            <caption className="sr-only">{s.title} (sample prices)</caption>
            <thead className="tp-label bg-[var(--t-soft)] text-xs tracking-[0.14em] uppercase">
              <tr>
                <th scope="col" className="px-5 py-4 font-semibold @3xl:px-8">Item</th>
                <th scope="col" className="hidden px-5 py-4 font-semibold @xl:table-cell">Includes</th>
                <th scope="col" className="px-5 py-4 text-right font-semibold @3xl:px-8">Price</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--t-line)]">
              {plans.map((p) => (
                <tr key={p.name}>
                  <th scope="row" className="tp-display px-5 py-6 text-xl @3xl:px-8 @3xl:text-2xl">
                    {p.name}
                    <span className="tp-label mt-1 block text-xs font-normal text-[var(--t-muted)] @xl:hidden">{p.features.join(" · ")}</span>
                  </th>
                  <td className="hidden px-5 py-6 text-[var(--t-muted)] @xl:table-cell">{p.features.join(" · ")}</td>
                  <td className="px-5 py-6 text-right whitespace-nowrap @3xl:px-8">
                    <span className="tp-display text-2xl tabular-nums @3xl:text-3xl">{rupees(p.price)}</span>
                    {p.period && <span className="tp-label block text-xs text-[var(--t-muted)]">{p.period}</span>}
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
      <SectionHead ctx={ctx} s={s} />
      <div className="grid gap-6 @3xl:grid-cols-3 @3xl:items-stretch @3xl:gap-8">
        {plans.map((p) => (
          <div
            key={p.name}
            className={cn(
              "relative grid content-start gap-7 p-8 @3xl:p-10",
              p.featured ? cn("bg-[var(--t-primary)] text-[var(--t-on-primary)] shadow-2xl", ctx.r.card) : cardClass(ctx),
            )}
          >
            {p.featured && <span className="tp-label w-fit border border-current px-2.5 py-1 text-[0.68rem] font-bold tracking-[0.14em] uppercase">Most popular</span>}
            <p className="tp-display text-3xl">{p.name}</p>
            <p>
              <span className="tp-display text-5xl tabular-nums @3xl:text-6xl">{rupees(p.price)}</span>
              <span className="tp-label ml-2 text-base opacity-75">{p.period}</span>
            </p>
            <ul className="grid gap-3 border-t border-current/20 pt-6 text-base leading-relaxed">
              {p.features.map((f) => (
                <li key={f} className="flex items-start gap-2">
                  <Check className="mt-1 size-4 shrink-0" aria-hidden />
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
    <span className={cn("mt-1.5 inline-flex size-4 shrink-0 items-center justify-center border-2", veg ? "border-green-600" : "border-red-700")} role="img" aria-label={veg ? "Vegetarian" : "Non-vegetarian"}>
      <span className={cn("size-2 rounded-full", veg ? "bg-green-600" : "bg-red-700")} />
    </span>
  );
}

function Menu({ ctx, s }: SectionProps) {
  const all = ctx.t.demo.menu ?? [];
  if (all.length === 0) return null;
  const menu = limited(all, s);
  const footer = (
    <>
      <MoreLink ctx={ctx} s={s} label="See the full menu" />
      <SampleNote>Sample items and prices.</SampleNote>
    </>
  );
  if (s.variant === "b") {
    return (
      <>
        <SectionHead ctx={ctx} s={s} />
        <div className="grid gap-6 @3xl:grid-cols-3 @3xl:gap-8">
          {menu.map((group, i) => (
            <div key={group.section} className={cardClass(ctx, "overflow-hidden")}>
              <Art ctx={ctx} icon={ctx.t.demo.gallery[i % ctx.t.demo.gallery.length].icon} tone={i} className="aspect-[4/3] rounded-none" caption={false} />
              <div className="p-7 @3xl:p-9">
                <p className="tp-display mb-6 text-3xl">{group.section}</p>
                <ul className="grid gap-5 text-base @3xl:text-lg">
                  {group.items.map((it) => (
                    <li key={it.name} className="flex items-start justify-between gap-3 border-b border-[var(--t-line)] pb-4">
                      <span className="flex gap-2">
                        <VegMark veg={it.veg} />
                        {it.name}
                      </span>
                      {it.price !== undefined && <span className="tp-display whitespace-nowrap tabular-nums">{rupees(it.price)}</span>}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          ))}
        </div>
        {footer}
      </>
    );
  }
  return (
    <>
      <SectionHead ctx={ctx} s={s} />
      <div className="grid gap-14 @3xl:grid-cols-2 @3xl:gap-x-20">
        {menu.map((group) => (
          <div key={group.section}>
            <p className="tp-display mb-6 border-b border-[var(--t-text)] pb-4 text-3xl @3xl:text-4xl">{group.section}</p>
            <ul className="grid gap-7">
              {group.items.map((it) => (
                <li key={it.name} className="flex gap-3">
                  <VegMark veg={it.veg} />
                  <div className="min-w-0 flex-1">
                    <p className="flex items-baseline gap-2 text-lg @3xl:text-2xl">
                      <span className="font-semibold">{it.name}</span>
                      <span className="flex-1 -translate-y-1 border-b border-dotted border-[var(--t-line)]" aria-hidden />
                      {it.price !== undefined && <span className="tp-display whitespace-nowrap tabular-nums">{rupees(it.price)}</span>}
                    </p>
                    {it.desc && <p className="mt-1 text-base leading-relaxed text-[var(--t-muted)]">{it.desc}</p>}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      {footer}
    </>
  );
}

function Team({ ctx, s }: SectionProps) {
  const team = ctx.t.demo.team ?? [];
  if (team.length === 0) return null;
  const name = (m: (typeof team)[number]) => (
    <p className="tp-display text-2xl @3xl:text-3xl">
      {m.name} <span className="tp-label text-xs font-normal text-[var(--t-muted)]">(sample)</span>
    </p>
  );
  return (
    <>
      <SectionHead ctx={ctx} s={s} />
      {s.variant === "b" ? (
        <ul className="border-t border-[var(--t-text)]">
          {team.map((m, i) => (
            <li key={`${m.name}-${i}`} className="grid items-center gap-5 border-b border-[var(--t-line)] py-7 @xl:grid-cols-[6rem_1fr_1fr] @3xl:gap-10">
              <span className={cn("tp-display grid size-20 place-items-center bg-[var(--t-soft)] text-2xl text-[var(--t-primary)]", ctx.r.pill)}>{initials(m.name)}</span>
              <div>
                {name(m)}
                <p className="text-base text-[var(--t-accent)]">{m.role}</p>
              </div>
              {m.note && <p className="text-base leading-relaxed text-[var(--t-muted)]">{m.note}</p>}
            </li>
          ))}
        </ul>
      ) : (
        <div className="grid gap-6 @md:grid-cols-2 @3xl:grid-cols-3 @3xl:gap-8">
          {team.map((m, i) => (
            <div key={`${m.name}-${i}`} className="grid content-start gap-4">
              <div className="relative">
                <Art ctx={ctx} icon="users" tone={i + 1} shape={ctx.mood === "heritage" || ctx.mood === "soft" ? "arch" : "rect"} className="aspect-[4/5]" caption={false} />
                <span className={cn("tp-display absolute bottom-4 left-4 grid size-16 place-items-center bg-[var(--t-bg)] text-xl", ctx.r.pill)}>{initials(m.name)}</span>
              </div>
              <div className="grid gap-1">
                {name(m)}
                <p className="text-base text-[var(--t-accent)]">{m.role}</p>
                {m.note && <p className="text-sm text-[var(--t-muted)]">{m.note}</p>}
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

function Schedule({ ctx, s }: SectionProps) {
  const rows = ctx.t.demo.schedule ?? [];
  if (rows.length === 0) return null;
  return (
    <>
      <SectionHead ctx={ctx} s={s} />
      {s.variant === "b" ? (
        <div className="grid gap-4 @md:grid-cols-2 @3xl:grid-cols-4">
          {rows.map((r, i) => (
            <div key={r.label} className={cn("grid min-h-44 content-between gap-6 p-6", i % 2 ? cardClass(ctx) : cn("bg-[var(--t-primary)] text-[var(--t-on-primary)]", ctx.r.card))}>
              <p className="tp-label text-xs font-semibold tracking-[0.18em] uppercase">{r.label}</p>
              <p className="tp-display text-2xl">{r.value}</p>
            </div>
          ))}
        </div>
      ) : (
        <dl className="border-t border-[var(--t-text)]">
          {rows.map((r) => (
            <div key={r.label} className="grid gap-2 border-b border-[var(--t-line)] py-7 @xl:grid-cols-[1fr_1fr] @3xl:py-9">
              <dt className="tp-display text-2xl @3xl:text-4xl">{r.label}</dt>
              <dd className="self-center text-lg text-[var(--t-muted)] @3xl:text-right @3xl:text-xl">{r.value}</dd>
            </div>
          ))}
        </dl>
      )}
    </>
  );
}

function Gallery({ ctx, s }: SectionProps) {
  const items = limited(ctx.t.demo.gallery, s);
  const more = <MoreLink ctx={ctx} s={s} label="Open the gallery" />;
  let body: React.ReactNode;
  if (s.variant === "b") {
    body = (
      <div className="-mx-5 flex snap-x gap-4 overflow-x-auto px-5 pb-3 @3xl:mx-0 @3xl:px-0">
        {items.map((g, i) => (
          <Art key={g.label} ctx={ctx} icon={g.icon} label={g.label} tone={i} shape={i % 3 === 1 ? "arch" : "rect"} className="aspect-[3/4] w-64 shrink-0 snap-start @3xl:w-96" />
        ))}
      </div>
    );
  } else if (s.variant === "c") {
    const shapes = ["aspect-[3/4]", "aspect-square", "aspect-[4/5]", "aspect-[4/3]"];
    body = (
      <div className="columns-2 gap-4 @3xl:columns-3 @3xl:gap-6">
        {items.map((g, i) => (
          <Art key={g.label} ctx={ctx} icon={g.icon} label={g.label} tone={i} shape={i % 5 === 0 ? "arch" : "rect"} className={cn("mb-4 w-full break-inside-avoid @3xl:mb-6", shapes[i % shapes.length])} />
        ))}
      </div>
    );
  } else if (s.variant === "d") {
    body = (
      <div className="grid gap-4 @3xl:grid-cols-12 @3xl:gap-6">
        {items.map((g, i) => (
          <Art key={g.label} ctx={ctx} icon={g.icon} label={g.label} tone={i} className={cn("aspect-[4/3] @3xl:aspect-auto @3xl:h-[26rem]", i % 4 === 0 || i % 4 === 3 ? "@3xl:col-span-7" : "@3xl:col-span-5")} />
        ))}
      </div>
    );
  } else {
    body = (
      <div className="grid auto-rows-[190px] grid-cols-2 gap-4 @3xl:auto-rows-[300px] @3xl:grid-cols-4 @3xl:gap-6">
        {items.map((g, i) => (
          <Art key={g.label} ctx={ctx} icon={g.icon} label={g.label} tone={i} className={cn((i === 0 || i === 5) && "col-span-2 row-span-2", i === 3 && "@3xl:col-span-2")} />
        ))}
      </div>
    );
  }
  return (
    <>
      <SectionHead ctx={ctx} s={s} />
      {body}
      {more}
    </>
  );
}

function Stars() {
  return (
    <span className="flex gap-1 text-[var(--t-accent)]" aria-hidden>
      {Array.from({ length: 5 }).map((_, k) => (
        <Star key={k} className="size-4 fill-current" />
      ))}
    </span>
  );
}

function Testimonials({ ctx, s }: SectionProps) {
  const items = limited(ctx.t.demo.testimonials ?? [], s);
  if (items.length === 0) return null;
  const [first, ...rest] = items;
  return (
    <>
      <SectionHead ctx={ctx} s={s} />
      {s.variant === "b" ? (
        <div className="grid gap-10">
          <figure className="grid gap-7 border-y border-[var(--t-text)] py-12">
            <Stars />
            <blockquote className="tp-display max-w-[24ch] text-[clamp(2rem,5cqw,4.5rem)] leading-[1.12] text-balance">“{first.quote}”</blockquote>
            <figcaption className="tp-label text-base text-[var(--t-muted)]">
              {first.name} · {first.context}
            </figcaption>
          </figure>
          {rest.length > 0 && (
            <div className="grid gap-8 @3xl:grid-cols-3">
              {rest.map((q, i) => (
                <figure key={i} className="grid content-start gap-4">
                  <blockquote className="text-lg leading-relaxed">“{q.quote}”</blockquote>
                  <figcaption className="text-sm text-[var(--t-muted)]">
                    {q.name} · {q.context}
                  </figcaption>
                </figure>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="grid gap-6 @3xl:grid-cols-2 @3xl:gap-8">
          {items.map((q, i) => (
            <figure key={i} className={cardClass(ctx, "grid content-between gap-10 p-8 @3xl:p-12")}>
              <Quote className="size-10 text-[var(--t-primary)]" aria-hidden />
              <blockquote className="tp-display text-2xl leading-snug @3xl:text-3xl">“{q.quote}”</blockquote>
              <figcaption className="flex flex-wrap items-center gap-3 text-base text-[var(--t-muted)]">
                <Stars />
                {q.name} · {q.context}
              </figcaption>
            </figure>
          ))}
        </div>
      )}
      <MoreLink ctx={ctx} s={s} label="Read more" />
      <SampleNote>Illustrative sample reviews — real reviews are added only with the customer&apos;s permission.</SampleNote>
    </>
  );
}

function Faq({ ctx, s }: SectionProps) {
  const items = ctx.t.demo.faqs ?? [];
  if (items.length === 0) return null;
  const list = (
    <div className={cn("grid content-start", s.variant === "b" ? "gap-5 @3xl:grid-cols-2" : "border-t border-[var(--t-text)]")}>
      {items.map((f, i) => (
        <details key={f.q} open={i === 0} className={cn("group", s.variant === "b" ? cardClass(ctx, "p-7 @3xl:p-9") : "border-b border-[var(--t-line)] py-6 @3xl:py-8")}>
          <summary className="cursor-pointer list-none marker:hidden">
            <span className="tp-display flex items-center justify-between gap-4 text-xl @3xl:text-2xl">
              {f.q}
              <Plus className="size-6 shrink-0 text-[var(--t-primary)] transition-transform group-open:rotate-45" aria-hidden />
            </span>
          </summary>
          <p className="mt-4 max-w-[60ch] text-base leading-relaxed text-[var(--t-muted)] @3xl:text-lg">{f.a}</p>
        </details>
      ))}
    </div>
  );
  if (s.variant === "b") {
    return (
      <>
        <SectionHead ctx={ctx} s={s} />
        {list}
      </>
    );
  }
  return (
    <>
      <SectionHead ctx={ctx} s={s} />
      <div className="grid gap-10 @4xl:grid-cols-[0.7fr_1.3fr] @4xl:gap-20">
        <div className={cn("grid h-fit gap-4 p-8", cardClass(ctx))}>
          <p className="tp-display text-2xl">Still not sure?</p>
          <p className="text-base text-[var(--t-muted)]">Send your question and we will reply during opening hours.</p>
          <PrimaryButton ctx={ctx}>Ask us</PrimaryButton>
        </div>
        {list}
      </div>
    </>
  );
}

function Stats({ ctx, s }: SectionProps) {
  const stats = ctx.t.demo.stats ?? [];
  if (stats.length === 0) return null;
  const banded = s.variant === "b";
  return (
    <>
      <SectionHead ctx={ctx} s={s} />
      <div className={cn("grid @md:grid-cols-2 @4xl:grid-cols-4", banded ? cn("bg-[var(--t-band)] text-[var(--t-on-band)]", ctx.r.card) : "border-l border-t border-[var(--t-line)]")}>
        {stats.map((x) => (
          <div key={x.label} className={cn("grid min-h-52 content-between gap-6 p-7 @3xl:p-10", !banded && "border-r border-b border-[var(--t-line)]")}>
            <p className="tp-display text-[clamp(3rem,6cqw,5.5rem)] leading-none">{x.value}</p>
            <p className="tp-label text-sm font-semibold tracking-[0.14em] uppercase opacity-75">{x.label}</p>
          </div>
        ))}
      </div>
      <SampleNote>Sample figures for demonstration only.</SampleNote>
    </>
  );
}

function Process({ ctx, s }: SectionProps) {
  const steps = ctx.t.demo.process ?? [];
  if (steps.length === 0) return null;
  return (
    <>
      <SectionHead ctx={ctx} s={s} />
      {s.variant === "b" ? (
        <ol className="grid gap-5">
          {steps.map((x, i) => (
            <li key={x.title} className={cardClass(ctx, "grid gap-4 p-8 @3xl:grid-cols-[10rem_1fr_1.2fr] @3xl:items-center @3xl:p-12")}>
              <span className="tp-display text-6xl leading-none text-[var(--t-primary)] @3xl:text-8xl">{pad(i + 1)}</span>
              <p className="tp-display text-3xl">{x.title}</p>
              <p className="text-base leading-relaxed text-[var(--t-muted)] @3xl:text-lg">{x.text}</p>
            </li>
          ))}
        </ol>
      ) : (
        <ol className="grid gap-10 @md:grid-cols-2 @5xl:grid-cols-4 @5xl:gap-8">
          {steps.map((x, i) => (
            <li key={x.title} className="grid content-start gap-4 border-t-2 border-[var(--t-text)] pt-6">
              <span className={cn("tp-display grid size-14 place-items-center bg-[var(--t-primary)] text-xl text-[var(--t-on-primary)]", ctx.r.pill)}>{i + 1}</span>
              <p className="tp-display text-2xl @3xl:text-3xl">{x.title}</p>
              <p className="text-base leading-relaxed text-[var(--t-muted)] @3xl:text-lg">{x.text}</p>
            </li>
          ))}
        </ol>
      )}
    </>
  );
}

function Journal({ ctx, s }: SectionProps) {
  const posts = ctx.t.demo.journal ?? [];
  if (posts.length === 0) return null;
  const art = (i: number) => ctx.t.demo.gallery[(i + 4) % ctx.t.demo.gallery.length];
  const meta = (p: (typeof posts)[number]) => (
    <p className="tp-label flex flex-wrap gap-3 text-xs font-semibold tracking-[0.16em] uppercase">
      <span className="text-[var(--t-primary)]">{p.tag}</span>
      <span className="text-[var(--t-muted)]">{p.meta}</span>
    </p>
  );
  return (
    <>
      <SectionHead ctx={ctx} s={s} />
      {s.variant === "b" ? (
        <div className="border-t border-[var(--t-text)]">
          {posts.map((p, i) => (
            <article key={p.title} className="grid gap-6 border-b border-[var(--t-line)] py-8 @3xl:grid-cols-[18rem_1fr] @3xl:items-center @3xl:gap-12">
              <Art ctx={ctx} icon={art(i).icon} tone={i} caption={false} className="aspect-[4/3]" />
              <div className="grid gap-3">
                {meta(p)}
                <p className="tp-display text-3xl @3xl:text-4xl">{p.title}</p>
                <p className="max-w-[56ch] text-base leading-relaxed text-[var(--t-muted)] @3xl:text-lg">{p.excerpt}</p>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="grid gap-10 @3xl:grid-cols-3 @3xl:gap-8">
          {posts.map((p, i) => (
            <article key={p.title} className="grid content-start gap-4">
              <Art ctx={ctx} icon={art(i).icon} tone={i + 1} caption={false} className="aspect-[4/3]" />
              {meta(p)}
              <p className="tp-display text-2xl leading-tight @3xl:text-3xl">{p.title}</p>
              <p className="text-base leading-relaxed text-[var(--t-muted)]">{p.excerpt}</p>
            </article>
          ))}
        </div>
      )}
      <SampleNote>Sample articles.</SampleNote>
    </>
  );
}

function QuoteBand({ ctx, s }: SectionProps) {
  const q = ctx.t.demo.quote;
  if (!q) return null;
  return (
    <figure className={cn("bg-[var(--t-band)] py-20 text-center text-[var(--t-on-band)] @3xl:py-32", PAD)}>
      <div className={cn(WRAP, "grid justify-items-center gap-8")}>
        <Ornament />
        <p className="tp-label text-xs font-semibold tracking-[0.24em] uppercase opacity-75">{s.title}</p>
        <blockquote className="tp-display max-w-[26ch] text-[clamp(2rem,4.8cqw,4.6rem)] leading-[1.15] text-balance">“{q.text}”</blockquote>
        <figcaption className="tp-label text-sm opacity-75">
          {q.by} · {q.role}
        </figcaption>
      </div>
    </figure>
  );
}

function Ticker({ ctx }: SectionProps) {
  const words = ctx.t.demo.ticker ?? [];
  if (words.length === 0) return null;
  const run = (hidden: boolean) => (
    <ul className="flex shrink-0 items-center gap-10 pr-10" aria-hidden={hidden || undefined}>
      {words.map((w) => (
        <li key={w} className="tp-display flex shrink-0 items-center gap-10 text-3xl whitespace-nowrap @3xl:text-5xl">
          {w}
          <Star className="size-5 fill-current opacity-60" aria-hidden />
        </li>
      ))}
    </ul>
  );
  return (
    <div className="overflow-hidden bg-[var(--t-primary)] py-5 text-[var(--t-on-primary)] @3xl:py-7">
      <div className="tp-marquee flex w-max">
        {run(false)}
        {run(true)}
      </div>
    </div>
  );
}

function Cta({ ctx, s }: SectionProps) {
  return (
    <div className={cn("relative isolate overflow-hidden bg-[var(--t-primary)] py-20 text-[var(--t-on-primary)] @3xl:py-32", PAD)}>
      <span className="tp-grain pointer-events-none absolute inset-0 -z-10 opacity-40" aria-hidden />
      <SiteIcon name={ctx.t.heroArt} className="absolute -right-10 -bottom-16 -z-10 size-72 opacity-10 @3xl:size-[28rem]" strokeWidth={1} />
      <div className={cn(WRAP, "grid gap-8")}>
        <h2 className="tp-display max-w-[16ch] text-[clamp(2.8rem,8cqw,8rem)] leading-[1.04] text-balance">{s.title}</h2>
        {s.titleHi && (
          <p lang="hi" className="text-2xl font-medium opacity-90">
            {s.titleHi}
          </p>
        )}
        <div className="flex flex-wrap gap-3">
          <a href={ctx.contactHref} className={cn("tp-label inline-flex min-h-14 items-center gap-2 bg-[var(--t-on-primary)] px-7 text-base font-bold text-[var(--t-primary)]", ctx.r.button)}>
            <Phone className="size-4" aria-hidden />
            Call
          </a>
          <a href={ctx.contactHref} className={cn("tp-label inline-flex min-h-14 items-center gap-2 bg-[#106b40] px-7 text-base font-bold text-white", ctx.r.button)}>
            <MessageCircle className="size-4" aria-hidden />
            WhatsApp
          </a>
        </div>
      </div>
    </div>
  );
}

function ActionChip({ ctx, icon, label }: { ctx: Ctx; icon: React.ReactNode; label: string }) {
  return (
    <a href={ctx.contactHref} className={cn("tp-label inline-flex min-h-12 items-center gap-3 border border-[var(--t-line)] bg-[var(--t-bg)] px-5 text-base font-semibold", ctx.r.button)}>
      {icon}
      {label}
    </a>
  );
}

function Contact({ ctx, s }: SectionProps) {
  const d = ctx.t.demo;
  const info = (
    <div className="grid content-start gap-8">
      <div className="flex gap-4">
        <MapPin className="mt-1 size-7 shrink-0 text-[var(--t-primary)]" aria-hidden />
        <div>
          <p className="tp-display text-2xl @3xl:text-3xl">{d.area}</p>
          <p className="mt-2 max-w-xl text-base leading-relaxed text-[var(--t-muted)]">Fictional sample location — the real address and Google Maps link are added from the client&apos;s details.</p>
        </div>
      </div>
      <div className="flex gap-4">
        <SiteIcon name="clock" className="mt-1 size-7 shrink-0 text-[var(--t-primary)]" />
        <p className="text-lg leading-relaxed">{d.hoursSummary}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <ActionChip ctx={ctx} icon={<Phone className="size-4" aria-hidden />} label="Call" />
        <ActionChip ctx={ctx} icon={<MessageCircle className="size-4 text-[#25D366]" aria-hidden />} label="WhatsApp" />
        <ActionChip ctx={ctx} icon={<MapPin className="size-4" aria-hidden />} label="Directions" />
      </div>
      <MapArt ctx={ctx} className="aspect-[16/10]" />
    </div>
  );
  const form = (
    <form className={cardClass(ctx, "grid content-start gap-7 p-7 @3xl:p-12")} aria-label="Demo enquiry form (not connected)">
      <p className="tp-display text-3xl">Send an enquiry</p>
      <DemoInput label="Your name" />
      <DemoInput label="Mobile number" />
      <DemoInput label="Message" textarea />
      <button type="button" disabled className={cn("tp-label min-h-14 bg-[var(--t-primary)] text-base font-bold text-[var(--t-on-primary)]", ctx.r.button)}>
        Send enquiry
      </button>
      <p className="text-xs text-[var(--t-muted)]">Demo form — not connected. Nothing you type here is sent.</p>
    </form>
  );
  return (
    <>
      <SectionHead ctx={ctx} s={s} />
      <div className="grid gap-10 @3xl:grid-cols-2 @3xl:gap-16">
        {s.variant === "b" ? (
          <>
            {form}
            {info}
          </>
        ) : (
          <>
            {info}
            {form}
          </>
        )}
      </div>
    </>
  );
}

const SECTION_COMPONENTS: Record<SectionConfig["kind"], (p: SectionProps) => React.ReactNode> = {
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
  stats: Stats,
  process: Process,
  journal: Journal,
  quote: QuoteBand,
  ticker: Ticker,
};

/** These draw their own full-width band, without the usual section padding. */
const FULL_BLEED: SectionConfig["kind"][] = ["ticker", "cta", "quote"];

export function SampleBanner() {
  return (
    <div className="tp-label bg-[var(--t-text)] px-4 py-2 text-center text-xs font-medium text-[var(--t-bg)]">
      SAMPLE DESIGN · <span lang="hi">नमूना डिज़ाइन</span> · Fictional business, prices and contact details.
    </div>
  );
}

function Footer({ ctx }: { ctx: Ctx }) {
  const t = ctx.t;
  const d = t.demo;
  return (
    <footer className={cn("overflow-hidden bg-[var(--t-band)] pt-16 pb-10 text-[var(--t-on-band)] @3xl:pt-24", PAD)}>
      <div className={WRAP}>
        <div className="grid gap-12 @3xl:grid-cols-[1.3fr_1fr_1fr]">
          <div className="grid content-start justify-items-start gap-5">
            <p className="tp-display text-3xl @3xl:text-4xl">{d.businessName} (sample)</p>
            <p className="max-w-[40ch] text-base leading-relaxed opacity-80">{d.intro}</p>
            <PrimaryButton ctx={ctx}>{d.primaryCta}</PrimaryButton>
          </div>
          <div>
            <p className="tp-label mb-4 text-xs font-bold tracking-[0.2em] uppercase opacity-70">Pages</p>
            <ul className="grid grid-cols-2 gap-x-6">
              {t.pages.map((page) => (
                <li key={page}>
                  <a href={pageHref(ctx, page)} className="tp-label inline-flex min-h-10 items-center text-base hover:underline">
                    {page}
                  </a>
                </li>
              ))}
            </ul>
          </div>
          <div className="grid content-start gap-3 text-base">
            <p className="tp-label text-xs font-bold tracking-[0.2em] uppercase opacity-70">Visit</p>
            <p>{d.area}</p>
            <p className="opacity-80">{d.hoursSummary}</p>
          </div>
        </div>
        <p className="tp-display mt-16 text-[clamp(2.6rem,11cqw,11rem)] leading-[1.05] text-balance opacity-20" aria-hidden>
          {d.businessName}
        </p>
        <p className="mt-6 border-t border-current/20 pt-6 text-sm leading-relaxed opacity-70">
          Fictional demo content for design preview. Not a real business. Design: {t.name} · v{t.version}
        </p>
      </div>
    </footer>
  );
}

/**
 * @param mode "full" renders the whole page; "thumbnail" renders nav and hero
 *   only (for gallery cards and device mockups).
 */
export function SiteRenderer({ template, mode = "full", className, page = template.pages[0] }: { template: SiteTemplate; mode?: "full" | "thumbnail"; className?: string; page?: string }) {
  const ctx = makeCtx(template, page, contactPath(template, page));
  const home = template.pageMode !== "multi" || templatePageSlug(page) === "home";
  // Thumbnails show only what fits in a card (nav + hero); the rest would be cropped anyway.
  const sections = mode === "thumbnail" ? [] : template.pageMode === "multi" ? sectionsForPage(template, page) : template.sections;

  return (
    <div
      className={cn("tp-root @container overflow-hidden bg-[var(--t-bg)] text-[var(--t-text)] antialiased [overflow-wrap:anywhere]", className)}
      style={themeVars(template, ctx)}
      data-template={template.id}
      data-visual-look={template.visualLook ?? ""}
      data-mood={ctx.mood}
      data-heading={template.theme.headingCase}
      data-motion="depth"
    >
      {mode === "full" && <SampleBanner />}
      <Nav ctx={ctx} />
      {home ? <Hero ctx={ctx} /> : <PageBanner ctx={ctx} />}
      {sections.map((s, i) => {
        const Section = SECTION_COMPONENTS[s.kind];
        const full = FULL_BLEED.includes(s.kind);
        return (
          <section
            key={`${s.kind}-${i}`}
            id={s.kind}
            className={cn("template-scroll-reveal scroll-mt-8", !full && cn("py-16 @3xl:py-24 @5xl:py-32", PAD, i % 2 === 0 ? "bg-[var(--t-surface)]" : "bg-[var(--t-bg)]"))}
          >
            <div className={full ? undefined : WRAP}>
              <Section ctx={{ ...ctx, index: i + 1 }} s={s} />
            </div>
          </section>
        );
      })}
      {mode === "full" && <Footer ctx={ctx} />}
    </div>
  );
}

function contactPath(template: SiteTemplate, page: string) {
  if (template.pageMode !== "multi") return "#contact";
  const target = template.sections.find((s) => s.kind === "contact")?.page ?? template.pages.at(-1);
  return !target || templatePageSlug(target) === templatePageSlug(page) ? "#contact" : demoPagePath(template.slug, target) + "#contact";
}

/** Every design is composed with a page on each section (see enrich.ts). */
function sectionsForPage(template: SiteTemplate, page: string): SectionConfig[] {
  return template.sections.filter((section) => !section.page || templatePageSlug(section.page) === templatePageSlug(page));
}
