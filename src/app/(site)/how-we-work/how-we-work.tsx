import Link from "next/link";
import { ArrowRight, BriefcaseBusiness, Languages, MapPinned, PhoneCall, ShieldCheck, Users } from "lucide-react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { CALL_TIPS, PAYMENT_PROMISES, ROLE_GUIDES, WORK_FLOW, type GuideLang } from "@/lib/domain/role-guides";
import { DAILY_PLAN, MAPS_PLAYBOOK, mapsSearchUrl, MORE_BUSINESS_IDEAS, PROSPECT_TYPES } from "@/lib/domain/sales-kit";

const COPY = {
  en: {
    eyebrow: "How we work",
    title: "From first call to a live website",
    text: "A simple, open process for our clients and our team. Every step is tracked in the ZEP dashboard, and every payment goes through a secure link.",
    flow: "A website in 8 steps",
    flowNote: "Clients who order directly on our website start at step 5.",
    find: "How our team finds clients",
    findText: "Our sales team works with local businesses that need to be found online. This is the exact routine they follow.",
    types: "Where to look on Google Maps",
    typesText: "Tap a business type to open Google Maps near you.",
    tips: "Good calling habits",
    day: "A sales person's day",
    roles: "Who does what",
    rolesText: "Each person sees only their own work in the dashboard, with big buttons for the next step.",
    safe: "Your payment is safe",
    join: "Join the team",
    start: "Get your website",
    login: "Team & client login",
  },
  hi: {
    eyebrow: "हम कैसे काम करते हैं",
    title: "पहली कॉल से लाइव वेबसाइट तक",
    text: "क्लाइंट और टीम दोनों के लिए आसान और साफ़ तरीक़ा। हर कदम ZEP डैशबोर्ड में दर्ज होता है, और हर पेमेंट सुरक्षित लिंक से होता है।",
    flow: "8 कदम में वेबसाइट",
    flowNote: "जो क्लाइंट सीधे हमारी वेबसाइट से ऑर्डर करते हैं, वो कदम 5 से शुरू करते हैं।",
    find: "हमारी टीम क्लाइंट कैसे ढूँढती है",
    findText: "हमारी सेल्स टीम उन लोकल बिज़नेस के साथ काम करती है जिन्हें ऑनलाइन दिखना है। यही उनका रोज़ का तरीक़ा है।",
    types: "Google Maps पर कहाँ ढूँढें",
    typesText: "बिज़नेस टाइप दबाएँ, आपके पास का Google Maps खुलेगा।",
    tips: "कॉल करने के अच्छे तरीक़े",
    day: "सेल्स वाले का दिन",
    roles: "कौन क्या करता है",
    rolesText: "हर व्यक्ति डैशबोर्ड में सिर्फ़ अपना काम देखता है, अगले कदम के बड़े बटन के साथ।",
    safe: "आपका पेमेंट सुरक्षित है",
    join: "टीम से जुड़ें",
    start: "अपनी वेबसाइट बनवाएँ",
    login: "टीम और क्लाइंट लॉगिन",
  },
} as const;

const ROLE_ICONS = { sales: PhoneCall, manager: Users, developer: BriefcaseBusiness, founder: ShieldCheck, client: MapPinned } as const;

/** Public: the ZEP process, the sales routine (Google Maps → call → save), roles and payment safety. */
export function HowWeWork({ lang }: { lang: GuideLang }) {
  const t = COPY[lang];
  return (
    <div lang={lang} className="mx-auto grid max-w-6xl gap-14 px-4 py-10 sm:gap-20 sm:py-16">
      <nav aria-label="Language / भाषा" className="flex items-center justify-end gap-2">
        <Languages className="size-5 text-white/60" aria-hidden />
        <div className="flex rounded-full border border-white/15 bg-white/5 p-1">
          {(["en", "hi"] as const).map((l) => (
            <Link
              key={l}
              href={l === "hi" ? "/how-we-work/hi" : "/how-we-work"}
              hrefLang={l}
              aria-current={lang === l ? "true" : undefined}
              className={cn("min-h-11 rounded-full px-5 py-2.5 text-base font-bold transition", lang === l ? "bg-primary text-black" : "text-white/80 hover:bg-white/10")}
            >
              {l === "hi" ? "हिंदी" : "English"}
            </Link>
          ))}
        </div>
      </nav>

      <section className="rounded-[2rem] border border-white/10 bg-gradient-to-br from-violet-950 via-[#1c1331] to-[#120a22] p-6 sm:p-12">
        <p className="mb-3 text-sm font-bold tracking-[.15em] text-primary uppercase">{t.eyebrow}</p>
        <h1 className="text-4xl font-black tracking-tight text-balance sm:text-6xl">{t.title}</h1>
        <p className="mt-5 max-w-3xl text-lg text-white/75">{t.text}</p>
        <div className="mt-7 flex flex-wrap gap-3">
          <Button asChild size="lg" className="h-12 rounded-full px-7">
            <Link href="/contact">
              {t.start} <ArrowRight />
            </Link>
          </Button>
          <Button asChild size="lg" variant="outline" className="h-12 rounded-full border-white/20 bg-white/5 px-7 text-white hover:bg-white/10 hover:text-white">
            <Link href={lang === "hi" ? "/careers?lang=hi" : "/careers"}>{t.join}</Link>
          </Button>
        </div>
      </section>

      <section aria-labelledby="flow" className="grid gap-6">
        <h2 id="flow" className="text-3xl font-black">{t.flow}</h2>
        <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {WORK_FLOW.map((s, i) => (
            <li key={s.title.en} className="grid content-start gap-2 rounded-3xl border border-white/10 bg-[#1c1331] p-5">
              <span className="flex items-center gap-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary text-lg font-black text-black">{i + 1}</span>
                <span className="text-xs font-bold tracking-wide text-primary uppercase">{s.who[lang]}</span>
              </span>
              <h3 className="text-lg font-extrabold">{s.title[lang]}</h3>
              <p className="text-sm text-white/70">{s.text[lang]}</p>
            </li>
          ))}
        </ol>
        <p className="text-sm text-white/60">{t.flowNote}</p>
      </section>

      <section aria-labelledby="find" className="grid gap-6">
        <div className="grid gap-2">
          <h2 id="find" className="text-3xl font-black">{t.find}</h2>
          <p className="max-w-3xl text-white/70">{t.findText}</p>
        </div>
        <ol className="grid gap-3">
          {MAPS_PLAYBOOK[lang].map((s, i) => (
            <li key={s.title} className="flex items-start gap-4 rounded-2xl border border-white/10 bg-white/5 p-4">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full border-2 border-primary text-base font-black text-primary">{i + 1}</span>
              <span className="grid gap-1">
                <span className="text-base font-extrabold">{s.title}</span>
                <span className="text-sm text-white/70">{s.text}</span>
                {s.say && <code className="w-fit rounded-lg bg-white/10 px-2 py-1 text-sm font-bold text-primary">{s.say}</code>}
              </span>
            </li>
          ))}
        </ol>
        <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
          <div className="grid content-start gap-3 rounded-3xl border border-white/10 bg-[#1c1331] p-5">
            <h3 className="flex items-center gap-2 text-xl font-extrabold">
              <MapPinned className="size-6 text-red-400" /> {t.types}
            </h3>
            <p className="text-sm text-white/60">{t.typesText}</p>
            <ul className="flex flex-wrap gap-2">
              {[...PROSPECT_TYPES, ...MORE_BUSINESS_IDEAS].map((p) => (
                <li key={p.search}>
                  <a
                    href={mapsSearchUrl(p.search, "")}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-11 items-center rounded-full border border-white/15 bg-white/5 px-4 text-sm font-bold hover:border-primary/60"
                  >
                    {p[lang]}
                  </a>
                </li>
              ))}
            </ul>
          </div>
          <div className="grid content-start gap-3 rounded-3xl border border-white/10 bg-[#1c1331] p-5">
            <h3 className="flex items-center gap-2 text-xl font-extrabold">
              <PhoneCall className="size-6 text-emerald-400" /> {t.tips}
            </h3>
            <ul className="grid gap-2 text-sm text-white/75">
              {CALL_TIPS.map((tip) => (
                <li key={tip.en} className="flex gap-2">
                  <span aria-hidden className="text-primary">
                    •
                  </span>
                  {tip[lang]}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <section aria-labelledby="day" className="grid gap-4">
        <h2 id="day" className="text-3xl font-black">{t.day}</h2>
        <ul className="grid gap-2">
          {DAILY_PLAN[lang].map((d) => (
            <li key={d.time} className="grid gap-1 rounded-2xl border border-white/10 bg-[#1c1331] p-4 sm:grid-cols-[10rem_1fr] sm:gap-4">
              <span className="font-black tabular-nums text-primary">{d.time}</span>
              <span className="text-sm text-white/75">{d.task}</span>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="roles" className="grid gap-6">
        <div className="grid gap-2">
          <h2 id="roles" className="text-3xl font-black">{t.roles}</h2>
          <p className="max-w-3xl text-white/70">{t.rolesText}</p>
        </div>
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {ROLE_GUIDES.map((g) => {
            const Icon = ROLE_ICONS[g.role];
            return (
              <li key={g.role} className="grid content-start gap-3 rounded-3xl border border-white/10 bg-[#1c1331] p-5">
                <h3 className="flex items-center gap-3 text-xl font-extrabold">
                  <span className="flex size-11 items-center justify-center rounded-2xl bg-[#8b5cf6]/20 text-[#c4b5fd]">
                    <Icon className="size-6" />
                  </span>
                  {g.name[lang]}
                </h3>
                <p className="text-sm text-white/75">{g.who[lang]}</p>
                <ul className="grid gap-1.5 text-sm text-white/60">
                  {g.day.slice(0, 3).map((d) => (
                    <li key={d.en} className="flex gap-2">
                      <span aria-hidden className="text-primary">
                        ✓
                      </span>
                      {d[lang]}
                    </li>
                  ))}
                </ul>
              </li>
            );
          })}
        </ul>
      </section>

      <section aria-labelledby="safe" className="grid gap-4 rounded-3xl border border-emerald-500/30 bg-emerald-500/5 p-6 sm:p-8">
        <h2 id="safe" className="flex items-center gap-3 text-2xl font-black">
          <ShieldCheck className="size-7 text-emerald-400" /> {t.safe}
        </h2>
        <ul className="grid gap-2 sm:grid-cols-2">
          {PAYMENT_PROMISES.map((p) => (
            <li key={p.en} className="rounded-2xl border border-white/10 bg-white/5 p-4 text-sm text-white/80">
              {p[lang]}
            </li>
          ))}
        </ul>
      </section>

      <div className="flex flex-wrap justify-center gap-3">
        <Button asChild size="lg" className="h-12 rounded-full px-7">
          <Link href="/contact">
            {t.start} <ArrowRight />
          </Link>
        </Button>
        <Button asChild size="lg" variant="outline" className="h-12 rounded-full border-white/20 bg-white/5 px-7 text-white hover:bg-white/10 hover:text-white">
          <Link href={lang === "hi" ? "/careers?lang=hi" : "/careers"}>{t.join}</Link>
        </Button>
        <Button asChild size="lg" variant="ghost" className="h-12 rounded-full px-7 text-white/80 hover:bg-white/10 hover:text-white">
          <Link href="/login">{t.login}</Link>
        </Button>
      </div>
    </div>
  );
}
