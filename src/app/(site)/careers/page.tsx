import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowDown,
  ArrowRight,
  BadgeIndianRupee,
  Bug,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Code2,
  Eye,
  FileCode2,
  Handshake,
  Home,
  IndianRupee,
  Languages,
  LayoutTemplate,
  ListChecks,
  type LucideIcon,
  Megaphone,
  MessageSquareText,
  MonitorSmartphone,
  PhoneCall,
  RefreshCw,
  Rocket,
  Search,
  ShieldCheck,
  Sparkles,
  Target,
  TrendingUp,
  UserCheck,
  Users,
  Wallet,
} from "lucide-react";
import { cn } from "cn";
import { formatPackagePrice, getWebsitePackage } from "@/lib/domain/website-packages";
import { CareerApplicationForm } from "./application-form";
import { CAREERS_COPY, isLang, type CareersCopy, type Lang } from "./copy";

export const metadata: Metadata = {
  title: "Careers — Sales Executive and Web Developer",
  description: "Remote, project-based work with ZEP Tech Solution: Sales Executive (commission-based) and Web Developer (fixed payment per website). English and Hindi.",
  alternates: { canonical: "/careers" },
};

const SALES_ICONS: LucideIcon[] = [Megaphone, Target, Search, PhoneCall, ClipboardList, BadgeIndianRupee, LayoutTemplate, CalendarClock, Handshake, Wallet, TrendingUp, ShieldCheck, Home, IndianRupee, MessageSquareText];
const DEV_ICONS: LucideIcon[] = [ClipboardList, Search, MonitorSmartphone, FileCode2, CalendarClock, Eye, RefreshCw, Bug, Rocket, IndianRupee, Users, CalendarClock, ShieldCheck, Target, Handshake, TrendingUp];

function one(v: string | string[] | undefined) {
  return Array.isArray(v) ? v[0] : v;
}

export default async function CareersPage({ searchParams }: PageProps<"/careers">) {
  const sp = await searchParams;
  const lang: Lang = isLang(one(sp.lang)) ? (one(sp.lang) as Lang) : "en";
  const role = one(sp.role) === "developer" ? "web_developer" : "business_development_associate";
  const t = CAREERS_COPY[lang];
  const q = (extra: Record<string, string> = {}) => {
    const p = new URLSearchParams({ ...(lang === "hi" ? { lang } : {}), ...extra });
    const s = p.toString();
    return s ? `/careers?${s}` : "/careers";
  };

  return (
    <div lang={lang} className="mx-auto grid max-w-6xl gap-14 px-4 py-10 sm:gap-20 sm:py-16">
      <LanguageSwitch lang={lang} />

      {/* Hero */}
      <section className="relative overflow-hidden rounded-[2rem] border border-white/10 bg-gradient-to-br from-violet-950 via-[#1c1331] to-[#120a22] p-6 sm:p-12">
        <p className="mb-3 text-sm font-bold tracking-[.15em] text-primary uppercase">{t.hero.eyebrow}</p>
        <h1 className="text-4xl font-black tracking-tight text-balance sm:text-6xl">
          {t.hero.title}
          <br />
          <span className="text-primary">{t.hero.highlight}</span>
        </h1>
        <p className="mt-5 max-w-3xl text-lg text-white/75">{t.hero.text}</p>
        <div className="mt-5 flex max-w-3xl items-start gap-3 rounded-2xl border border-primary/35 bg-primary/10 p-4 text-white">
          <BadgeIndianRupee className="mt-0.5 size-6 shrink-0 text-primary" aria-hidden />
          <div className="grid gap-1">
            <p className="font-extrabold">{t.hero.earningTitle}</p>
            <p className="text-sm leading-relaxed text-white/80">{t.hero.earningExample}</p>
          </div>
        </div>
      </section>

      {/* Two roles side by side: the pay difference is visible immediately */}
      <section className="grid gap-5" aria-labelledby="compare-title">
        <h2 id="compare-title" className="text-3xl font-black sm:text-4xl">
          {t.compare.title}
        </h2>
        <div className="grid gap-4 md:grid-cols-2">
          <RoleCard icon={PhoneCall} title={t.sales.title} pay={t.compare.salesPay} line={t.compare.salesLine} readHref="#sales" read={t.compare.read} applyHref={`${q({ role: "sales" })}#apply`} apply={t.sales.apply} tone="lime" />
          <RoleCard icon={Code2} title={t.dev.title} pay={t.compare.devPay} line={t.compare.devLine} readHref="#developer" read={t.compare.read} applyHref={`${q({ role: "developer" })}#apply`} apply={t.dev.apply} tone="violet" />
        </div>
      </section>

      <RoleSection id="sales" copy={t.sales} icons={SALES_ICONS} icon={PhoneCall} applyHref={`${q({ role: "sales" })}#apply`} tone="lime" />
      <RoleSection id="developer" copy={t.dev} icons={DEV_ICONS} icon={Code2} applyHref={`${q({ role: "developer" })}#apply`} tone="violet" tech={{ title: t.dev.techTitle, items: t.dev.tech }} />

      <Packages copy={t} />
      <Process copy={t} />

      <section className="grid gap-5 rounded-3xl border-2 border-primary/40 bg-primary/5 p-6 sm:p-8" aria-labelledby="next-title">
        <h2 id="next-title" className="flex items-center gap-3 text-3xl font-black">
          <Sparkles className="size-7 text-primary" aria-hidden /> {t.next.title}
        </h2>
        <ol className="grid gap-3">
          {t.next.items.map((item, i) => (
            <li key={i} className="flex gap-3 text-base text-white/85">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-black text-black">{i + 1}</span>
              <span className="pt-1">{item}</span>
            </li>
          ))}
        </ol>
      </section>

      <section className="grid gap-5" aria-labelledby="feedback-title">
        <div>
          <h2 id="feedback-title" className="flex items-center gap-3 text-3xl font-black">
            <ListChecks className="size-7 text-primary" aria-hidden /> {t.feedback.title}
          </h2>
          <p className="mt-2 max-w-3xl text-white/70">{t.feedback.intro}</p>
        </div>
        <ul className="grid gap-3 sm:grid-cols-2">
          {t.feedback.items.map((item) => (
            <li key={item} className="flex items-start gap-3 rounded-2xl border border-white/10 bg-white/[.04] p-4 text-base font-semibold">
              <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden /> {item}
            </li>
          ))}
        </ul>
        <p className="text-sm text-white/60">{t.feedback.note}</p>
      </section>

      <section className="grid gap-5" aria-labelledby="faq-title">
        <h2 id="faq-title" className="text-3xl font-black">
          {t.faq.title}
        </h2>
        <div className="grid gap-2">
          {t.faq.items.map((f, i) => (
            <details key={f.q} className="group rounded-2xl border border-white/10 bg-white/[.04] p-4 open:border-primary/40">
              <summary className="cursor-pointer list-none text-base font-bold marker:hidden">
                <span className="flex items-center justify-between gap-3">
                  {f.q}
                  <ArrowDown className="size-4 shrink-0 transition-transform group-open:rotate-180" aria-hidden />
                </span>
              </summary>
              <p className="mt-3 text-white/75">
                {f.a}{" "}
                {i === t.faq.items.length - 1 && (
                  <Link href="/refund-policy" className="font-semibold text-primary underline">
                    {t.faq.refundLink}
                  </Link>
                )}
              </p>
            </details>
          ))}
        </div>
      </section>

      <section className="grid scroll-mt-24 gap-8 lg:grid-cols-[.7fr_1.3fr]" id="apply">
        <div className="grid content-start gap-4">
          <p className="text-sm font-bold tracking-widest text-primary uppercase">{t.apply.eyebrow}</p>
          <h2 className="text-3xl font-black sm:text-4xl">{t.apply.title}</h2>
          <p className="text-base text-white/75">{t.apply.text}</p>
          <p className="text-sm text-white/55">{t.apply.required}</p>
          <Link href="/privacy" className="text-sm text-violet-300 underline">
            {t.apply.privacy}
          </Link>
        </div>
        <CareerApplicationForm key={`${lang}-${role}`} copy={t.form} lang={lang} defaultRole={role} />
      </section>
    </div>
  );
}

function LanguageSwitch({ lang }: { lang: Lang }) {
  const link = (l: Lang, label: string) => (
    <Link
      href={l === "hi" ? "/careers?lang=hi" : "/careers"}
      hrefLang={l}
      aria-current={lang === l ? "true" : undefined}
      className={cn(
        "min-h-11 rounded-full px-5 py-2.5 text-base font-bold transition",
        lang === l ? "bg-primary text-black" : "text-white/80 hover:bg-white/10",
      )}
    >
      {label}
    </Link>
  );
  return (
    <nav aria-label="Language / भाषा" className="flex items-center justify-end gap-2">
      <Languages className="size-5 text-white/60" aria-hidden />
      <div className="flex rounded-full border border-white/15 bg-white/5 p-1">
        {link("en", "English")}
        {link("hi", "हिंदी")}
      </div>
    </nav>
  );
}

const TONE = {
  lime: { ring: "border-primary/50", icon: "bg-primary text-black", pay: "bg-primary text-black" },
  violet: { ring: "border-violet-400/50", icon: "bg-violet-500 text-white", pay: "bg-violet-500 text-white" },
} as const;

function RoleCard(props: { icon: LucideIcon; title: string; pay: string; line: string; readHref: string; read: string; applyHref: string; apply: string; tone: keyof typeof TONE }) {
  const tone = TONE[props.tone];
  const Icon = props.icon;
  return (
    <article className={cn("grid content-start gap-4 rounded-3xl border-2 bg-white/[.04] p-6", tone.ring)}>
      <div className="flex items-center gap-3">
        <span className={cn("flex size-14 shrink-0 items-center justify-center rounded-2xl", tone.icon)}>
          <Icon className="size-7" aria-hidden />
        </span>
        <h3 className="text-2xl font-black">{props.title}</h3>
      </div>
      <p className={cn("w-fit rounded-full px-4 py-1.5 text-base font-black", tone.pay)}>{props.pay}</p>
      <p className="text-base text-white/80">{props.line}</p>
      <div className="flex flex-wrap gap-3">
        <Link href={props.applyHref} className="inline-flex min-h-12 items-center gap-2 rounded-full bg-white px-5 font-bold text-black">
          {props.apply} <ArrowRight className="size-4" aria-hidden />
        </Link>
        <a href={props.readHref} className="inline-flex min-h-12 items-center rounded-full border border-white/25 px-5 font-bold">
          {props.read}
        </a>
      </div>
    </article>
  );
}

function Workflow({ steps, note }: { steps: string[]; note: string }) {
  return (
    <div className="grid gap-3">
      <ol className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
        {steps.map((s, i) => (
          <li key={s} className="relative flex min-h-16 items-center gap-2 rounded-2xl border border-white/10 bg-[#120a22] p-3">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-black text-black">{i + 1}</span>
            <span className="text-sm leading-tight font-bold">{s}</span>
          </li>
        ))}
      </ol>
      <p className="flex items-start gap-2 text-sm text-white/70">
        <ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden /> {note}
      </p>
    </div>
  );
}

function RoleSection({
  id,
  copy,
  icons,
  icon: Icon,
  applyHref,
  tone,
  tech,
}: {
  id: string;
  copy: CareersCopy["sales"];
  icons: LucideIcon[];
  icon: LucideIcon;
  applyHref: string;
  tone: keyof typeof TONE;
  tech?: { title: string; items: string[] };
}) {
  const look = TONE[tone];
  return (
    <section id={id} className={cn("grid scroll-mt-24 gap-8 rounded-[2rem] border-2 bg-white/[.025] p-5 sm:p-10", look.ring)} aria-labelledby={`${id}-title`}>
      <header className="grid gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <span className={cn("flex size-14 shrink-0 items-center justify-center rounded-2xl", look.icon)}>
            <Icon className="size-7" aria-hidden />
          </span>
          <div>
            <h2 id={`${id}-title`} className="text-3xl font-black sm:text-4xl">
              {copy.title}
            </h2>
            <p className="text-base text-white/65">{copy.model}</p>
          </div>
        </div>
        <p className="max-w-3xl text-lg text-white/80">{copy.summary}</p>
        <p className="flex max-w-3xl items-start gap-3 rounded-2xl border border-white/12 bg-white/[.04] p-4 text-base text-white/85">
          <IndianRupee className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden /> {copy.disclosure}
        </p>
      </header>

      <div className="grid gap-8 lg:grid-cols-2">
        <div className="grid content-start gap-3">
          <h3 className="text-xl font-black">{copy.responsibilitiesTitle}</h3>
          <ul className="grid gap-2">
            {copy.responsibilities.map((r) => (
              <li key={r} className="flex items-start gap-2 text-base text-white/80">
                <CheckCircle2 className="mt-1 size-4 shrink-0 text-primary" aria-hidden /> {r}
              </li>
            ))}
          </ul>
          {tech && (
            <div className="mt-2 grid gap-2">
              <h4 className="font-bold">{tech.title}</h4>
              <div className="flex flex-wrap gap-2">
                {tech.items.map((x) => (
                  <span key={x} className="rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-sm">
                    {x}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
        <div className="grid content-start gap-6">
          <div className={cn("grid gap-3 rounded-2xl border-2 p-5", look.ring)}>
            <h3 className="flex items-center gap-2 text-xl font-black">
              <IndianRupee className="size-5 text-primary" aria-hidden /> {copy.payTitle}
            </h3>
            <ul className="grid gap-2">
              {copy.pay.map((p) => (
                <li key={p} className="flex items-start gap-2 text-base text-white/85">
                  <span className="mt-2 size-2 shrink-0 rounded-full bg-primary" aria-hidden /> {p}
                </li>
              ))}
            </ul>
          </div>
          <div className="grid gap-3">
            <h3 className="flex items-center gap-2 text-xl font-black">
              <UserCheck className="size-5 text-primary" aria-hidden /> {copy.expectTitle}
            </h3>
            <ul className="grid gap-2">
              {copy.expectations.map((e) => (
                <li key={e} className="flex items-start gap-2 text-base text-white/80">
                  <CheckCircle2 className="mt-1 size-4 shrink-0 text-primary" aria-hidden /> {e}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      <div className="grid gap-3">
        <h3 className="text-xl font-black">{copy.workflowTitle}</h3>
        <Workflow steps={copy.workflow} note={copy.workflowNote} />
      </div>

      <div className="grid gap-3">
        <h3 className="text-xl font-black">{copy.highlightsTitle}</h3>
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
          {copy.highlights.map((h, i) => {
            const HIcon = icons[i % icons.length];
            return (
              <li key={h.title} className="grid content-start gap-2 rounded-2xl border border-white/10 bg-[#120a22] p-3">
                <span className="flex items-center gap-2">
                  <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-black text-black">{i + 1}</span>
                  <HIcon className="size-5 text-violet-300" aria-hidden />
                </span>
                <span className="text-sm leading-tight font-extrabold">{h.title}</span>
                <span className="text-xs text-white/65">{h.text}</span>
              </li>
            );
          })}
        </ul>
      </div>

      <Link href={applyHref} className="inline-flex min-h-14 w-fit items-center gap-2 rounded-full bg-primary px-7 text-lg font-extrabold text-black">
        {copy.apply} <ArrowRight className="size-5" aria-hidden />
      </Link>
    </section>
  );
}

function Packages({ copy }: { copy: CareersCopy }) {
  const t = copy.packages;
  return (
    <section className="grid gap-5" aria-labelledby="packages-title">
      <div>
        <h2 id="packages-title" className="text-3xl font-black">
          {t.title}
        </h2>
        <p className="mt-2 text-white/70">{t.intro}</p>
      </div>
      <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {t.items.map((item) => {
          const pkg = getWebsitePackage(item.slug);
          if (!pkg) return null;
          const price = formatPackagePrice(pkg.price);
          return (
            <li key={item.slug} className="grid content-start gap-2 rounded-2xl border border-white/10 bg-white/[.04] p-4">
              <span className="text-sm font-bold text-white/80">{item.label}</span>
              <span className="text-2xl font-black text-primary tabular-nums">
                {item.upTo ? (copy === CAREERS_COPY.hi ? `${price} ${t.upTo}` : `${t.upTo} ${price}`) : price}
              </span>
            </li>
          );
        })}
      </ul>
      <p className="max-w-3xl text-sm text-white/65">{t.note}</p>
    </section>
  );
}

function Process({ copy }: { copy: CareersCopy }) {
  const t = copy.process;
  const owner = (i: number) => (i <= 1 ? t.teams.sales : i === 3 || i === 4 || i === 8 ? t.teams.payments : i === 6 || i === 7 ? t.teams.dev : null);
  return (
    <section className="grid gap-5" aria-labelledby="process-title">
      <div>
        <h2 id="process-title" className="text-3xl font-black">
          {t.title}
        </h2>
        <p className="mt-2 text-white/70">{t.intro}</p>
      </div>
      <ol className="grid gap-2 md:grid-cols-2">
        {t.steps.map((s, i) => (
          <li key={s} className="flex items-start gap-3 rounded-2xl border border-white/10 bg-white/[.04] p-4">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary font-black text-black">{i + 1}</span>
            <span className="grid gap-1">
              <span className="text-base font-semibold">{s}</span>
              {owner(i) && <span className="w-fit rounded-full bg-white/10 px-2 py-0.5 text-xs font-bold text-white/75">{owner(i)}</span>}
            </span>
          </li>
        ))}
      </ol>
      <p className="flex max-w-4xl items-start gap-3 rounded-2xl border border-violet-400/40 bg-violet-500/10 p-4 text-base">
        <ShieldCheck className="mt-0.5 size-5 shrink-0 text-violet-300" aria-hidden /> {t.separate}
      </p>
    </section>
  );
}
