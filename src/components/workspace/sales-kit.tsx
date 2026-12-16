"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, ClipboardPaste, Copy, ExternalLink, Loader2, MapPin, MessageCircle, Save, Lightbulb } from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { CATEGORY_LABELS, type BusinessCategory } from "@/lib/domain/page-templates";
import {
  CALL_SCRIPT,
  DAILY_PLAN,
  FIND_STEPS,
  MAPS_PLAYBOOK,
  MORE_BUSINESS_IDEAS,
  MESSAGE_LABELS,
  OBJECTIONS,
  PROSPECT_TYPES,
  mapsSearchUrl,
  whatsappMessage,
  type KitLang,
  type MessageKind,
} from "@/lib/domain/sales-kit";
import { bulkSaveNumbersAction, quickSaveNumberAction } from "@/app/(app)/find-clients/actions";

const field = "h-12 w-full min-w-0 rounded-xl border bg-background/60 px-3.5 text-base transition outline-none placeholder:text-muted-foreground/60 hover:border-primary/40 focus:border-primary focus:ring-4 focus:ring-primary/15";

function TypeSelect({ value, onChange, id }: { value: string; onChange: (v: string) => void; id: string }) {
  return (
    <select id={id} value={value} onChange={(e) => onChange(e.target.value)} className={field}>
      <option value="">Business type (optional) · बिज़नेस का प्रकार</option>
      {PROSPECT_TYPES.map((t) => (
        <option key={t.category} value={t.category}>
          {CATEGORY_LABELS[t.category]} · {t.hi}
        </option>
      ))}
      <option value="other">Other · अन्य</option>
    </select>
  );
}

/**
 * Shown wherever a list of business types appears, so nobody is stuck when
 * their customer's business is not in it.
 */
export function NotListedHint({ where }: { where: "find" | "register" | "design" }) {
  const lines = {
    find: { en: "Your customer's business is not in the list? Type any business below, for example “tent house” or “dental clinic”. Google Maps will find it.", hi: "लिस्ट में बिज़नेस नहीं है? नीचे कोई भी बिज़नेस लिखें, Google Maps ढूँढ देगा।" },
    register: { en: "Business not in the list? Choose “Other” and write what kind of business it is. You can still register the customer.", hi: "लिस्ट में नहीं है? “Other” चुनें और बिज़नेस का नाम लिखें। ग्राहक फिर भी रजिस्टर होगा।" },
    design: { en: "No design matches this business? Choose “Custom design” on the design page. Any business can have one.", hi: "कोई डिज़ाइन मेल नहीं खाता? डिज़ाइन पेज पर “Custom design” चुनें। किसी भी बिज़नेस के लिए बन सकता है।" },
  }[where];
  return (
    <p role="note" className="flex gap-2.5 rounded-xl border border-sky-400/30 bg-sky-400/[0.07] p-3 text-sm">
      <Lightbulb className="mt-0.5 size-4 shrink-0 text-sky-300" aria-hidden />
      <span className="grid gap-0.5">
        <span>{lines.en}</span>
        <span className="text-muted-foreground">{lines.hi}</span>
      </span>
    </p>
  );
}

const STATUSES = [
  { value: "not_called", en: "Not called yet", hi: "अभी कॉल नहीं किया" },
  { value: "interested", en: "Interested", hi: "रुचि है" },
  { value: "not_interested", en: "Not interested", hi: "रुचि नहीं है" },
  { value: "call_later", en: "Call later", hi: "बाद में कॉल करें" },
] as const;

/** Save one number in a few seconds: business, phone, optional note. */
export function QuickSaveCard({ defaultCity = "" }: { defaultCity?: string }) {
  const [business, setBusiness] = useState("");
  const [owner, setOwner] = useState("");
  const [phone, setPhone] = useState("");
  const [category, setCategory] = useState("");
  const [customType, setCustomType] = useState("");
  const [city, setCity] = useState(defaultCity);
  const [note, setNote] = useState("");
  const [status, setStatus] = useState<(typeof STATUSES)[number]["value"]>("not_called");
  const [more, setMore] = useState(false);
  const [saved, setSaved] = useState<{ id: string; name: string } | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-3">
      {saved && (
        <div role="status" className="grid gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3">
          <p className="flex items-center gap-2 font-semibold">
            <Check className="size-5 text-emerald-500" /> {saved.name} registered · रजिस्टर हो गया
          </p>
          <div className="flex flex-wrap gap-2">
            <a href={`/leads/${saved.id}`} className="inline-flex min-h-11 items-center gap-1 rounded-xl border-2 px-3 text-sm font-bold">
              Open customer <ExternalLink className="size-3.5" />
            </a>
          </div>
        </div>
      )}
    <form
      className="grid grid-cols-[minmax(0,1fr)] gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const res = await quickSaveNumberAction({ business, owner, phone, category: category as BusinessCategory | "", customType: category === "other" ? customType : "", city, note, status });
          if (res.ok) {
            toast.success(res.message ?? "Saved");
            if (res.data) setSaved({ id: res.data.id, name: business.trim() });
            setBusiness("");
            setOwner("");
            setPhone("");
            setNote("");
            setCustomType("");
            setStatus("not_called");
            router.refresh();
          } else toast.error(res.error);
        });
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1.5 text-sm font-semibold">
          Business name · बिज़नेस का नाम
          <input className={field} value={business} onChange={(e) => setBusiness(e.target.value)} maxLength={160} required placeholder="Power Gym" />
        </label>
        <label className="grid gap-1.5 text-sm font-semibold">
          Phone number · फ़ोन नंबर
          <input className={field} value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={30} required type="tel" inputMode="tel" placeholder="98765 43210" />
        </label>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" role="radiogroup" aria-label="What did the customer say?">
        {STATUSES.map((s) => (
          <button
            key={s.value}
            type="button"
            role="radio"
            aria-checked={status === s.value}
            onClick={() => setStatus(s.value)}
            className={cn(
              "min-h-14 rounded-xl border px-1 text-xs leading-tight font-semibold transition sm:text-sm",
              status === s.value ? "border-primary bg-primary/15 text-primary ring-2 ring-primary/20" : "border-border hover:border-primary/40",
            )}
          >
            {s.en}
            <span className="block font-semibold opacity-80">{s.hi}</span>
          </button>
        ))}
      </div>
      {more ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <TypeSelect id="qs-type" value={category} onChange={setCategory} />
          {category === "other" && (
            <input className={field} value={customType} onChange={(e) => setCustomType(e.target.value)} maxLength={80} placeholder="What kind of business? · कौन सा बिज़नेस?" aria-label="What kind of business is it?" />
          )}
          <input className={field} value={city} onChange={(e) => setCity(e.target.value)} maxLength={120} placeholder="City · शहर" aria-label="City" />
          <input className={field} value={owner} onChange={(e) => setOwner(e.target.value)} maxLength={120} placeholder="Owner name (optional) · मालिक का नाम" aria-label="Owner name" />
          <input className={field} value={note} onChange={(e) => setNote(e.target.value.slice(0, 500))} maxLength={500} placeholder="Note (optional) · नोट" aria-label="Note" />
        </div>
      ) : (
        <button type="button" onClick={() => setMore(true)} className="justify-self-start text-sm font-bold text-primary hover:underline">
          + Type, city, owner name, note (optional) · और जानकारी
        </button>
      )}
      {more && <NotListedHint where="register" />}
      <Button type="submit" size="lg" className="h-auto min-h-13 rounded-xl py-2.5 text-center text-base leading-tight font-semibold whitespace-normal" disabled={pending || business.trim().length < 2 || phone.trim().length < 6}>
        {pending ? <Loader2 className="animate-spin" /> : <Save />} Register customer · ग्राहक रजिस्टर करें
      </Button>
    </form>
    </div>
  );
}

/**
 * The sales person's own designs link. Anyone who sends the form through it
 * is saved as their client automatically — no typing needed.
 */
export function ShareLinkCard({ link, me }: { link: string; me: string }) {
  const text = whatsappMessage("designs", { me, link });
  return (
    <div className="grid gap-3">
      <code className="truncate rounded-xl border-2 bg-muted/40 px-3 py-3 text-sm">{link}</code>
      <div className="grid grid-cols-2 gap-2">
        <a
          href={`https://wa.me/?text=${encodeURIComponent(text)}`}
          target="_blank"
          rel="noopener noreferrer"
          className="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#25d366] font-extrabold text-[#062b14]"
        >
          <MessageCircle className="size-5" /> Share on WhatsApp
        </a>
        <CopyButton text={link} label="Copy link" />
      </div>
      <p className="text-sm text-muted-foreground">
        Clients who open this link and send the form are saved as <strong>your</strong> clients automatically, even if they pay later.
        <span className="block">इस लिंक से फ़ॉर्म भरने वाला क्लाइंट अपने-आप आपके नाम से सेव होता है।</span>
      </p>
    </div>
  );
}

/** Paste many "Name - number" lines at once (copied from Google Maps notes). */
export function PasteListCard({ defaultCity = "" }: { defaultCity?: string }) {
  const [text, setText] = useState("");
  const [category, setCategory] = useState("");
  const [city, setCity] = useState(defaultCity);
  const [skipped, setSkipped] = useState<string[]>([]);
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <form
      className="grid gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const res = await bulkSaveNumbersAction({ text, category: category as BusinessCategory | "", city });
          if (res.ok) {
            toast.success(res.message ?? "Saved");
            setSkipped(res.data.skipped);
            if (res.data.saved > 0) setText("");
            router.refresh();
          } else toast.error(res.error);
        });
      }}
    >
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value.slice(0, 5000))}
        rows={5}
        className="rounded-xl border-2 bg-background p-3 text-base"
        placeholder={"Power Gym - 98765 43210\nFit Zone 91234 56780\n(one per line · हर लाइन में एक)"}
        aria-label="Numbers, one per line"
      />
      <div className="grid gap-3 sm:grid-cols-2">
        <TypeSelect id="pl-type" value={category} onChange={setCategory} />
        <input className={field} value={city} onChange={(e) => setCity(e.target.value)} maxLength={120} placeholder="City · शहर" aria-label="City" />
      </div>
      <Button type="submit" size="lg" variant="outline" className="h-12 rounded-xl border-2 text-base font-bold" disabled={pending || !text.trim()}>
        {pending ? <Loader2 className="animate-spin" /> : <ClipboardPaste />} Save all (max 25) · सभी सेव करें
      </Button>
      {skipped.length > 0 && (
        <p className="rounded-xl border border-amber-400/50 bg-amber-400/10 p-3 text-sm">
          Not saved (already with ZEP or wrong number): {skipped.join(", ")}
        </p>
      )}
    </form>
  );
}

/** City box + one button per business type, each opening a Google Maps search. */
export function MapsLauncher({ defaultCity = "" }: { defaultCity?: string }) {
  const [city, setCity] = useState(defaultCity);
  const [custom, setCustom] = useState("");
  const chip = (key: string, search: string, en: string, hi: string) => (
    <li key={key}>
      <a
        href={mapsSearchUrl(search, city)}
        target="_blank"
        rel="noopener noreferrer"
        className="flex min-h-14 items-center gap-2 rounded-xl border bg-card/60 px-3 text-sm font-semibold transition hover:border-primary hover:bg-primary/5 active:scale-[0.98]"
      >
        <MapPin className="size-5 shrink-0 text-red-400" aria-hidden />
        <span className="min-w-0">
          {en}
          <span className="block text-xs font-semibold text-muted-foreground">{hi}</span>
        </span>
        <ExternalLink className="ml-auto size-4 shrink-0 text-muted-foreground" aria-hidden />
      </a>
    </li>
  );
  return (
    <div className="grid gap-3">
      <label className="grid gap-1.5 text-sm font-semibold">
        Your city or area · आपका शहर या इलाका
        <input className={field} value={city} onChange={(e) => setCity(e.target.value)} maxLength={80} placeholder="Indore" />
      </label>
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">{PROSPECT_TYPES.map((t) => chip(t.category, t.search, t.en, t.hi))}</ul>
      <form
        className="grid gap-2 rounded-xl border border-dashed p-3 sm:grid-cols-[1fr_auto]"
        onSubmit={(e) => {
          e.preventDefault();
          if (custom.trim().length >= 2) window.open(mapsSearchUrl(custom.trim(), city), "_blank", "noopener,noreferrer");
        }}
      >
        <div className="sm:col-span-2">
          <NotListedHint where="find" />
        </div>
        <label className="text-sm font-semibold sm:col-span-2" htmlFor="maps-custom">
          Any other business · कोई भी और बिज़नेस
        </label>
        <input id="maps-custom" className={field} value={custom} onChange={(e) => setCustom(e.target.value)} maxLength={60} placeholder="dental clinic" />
        <Button type="submit" size="lg" className="h-12 rounded-xl font-semibold" disabled={custom.trim().length < 2}>
          <MapPin /> Search on Maps
        </Button>
      </form>
      <details className="group">
        <summary className="cursor-pointer list-none text-sm font-bold text-primary marker:hidden">
          + {MORE_BUSINESS_IDEAS.length} more business ideas · और बिज़नेस आइडिया
        </summary>
        <p className="mt-2 text-xs text-muted-foreground">Save these with business type “Other”. Any design can be adapted for them.</p>
        <ul className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">{MORE_BUSINESS_IDEAS.map((t) => chip(t.search, t.search, t.en, t.hi))}</ul>
      </details>
    </div>
  );
}

function CopyButton({ text, label }: { text: string; label: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setDone(true);
          setTimeout(() => setDone(false), 1500);
        } catch {
          toast.error("Could not copy. Select the text and copy it.");
        }
      }}
      className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border-2 px-3 text-sm font-bold hover:border-primary"
    >
      {done ? <Check className="size-4" /> : <Copy className="size-4" />} {done ? "Copied" : label}
    </button>
  );
}

/** What to say on the call, answers to common replies, and ready WhatsApp messages. */
export function ScriptCard({ fromPrice, me, shareLink }: { fromPrice: string; me: string; shareLink: string | null }) {
  const [lang, setLang] = useState<KitLang>("hi");
  const fill = (s: string) => s.replace("{from}", fromPrice).replace("{me}", me).replace("{business}", lang === "hi" ? "आपके बिज़नेस" : "your business");
  return (
    <div className="grid gap-4">
      <div className="flex gap-2" role="tablist" aria-label="Language">
        {(["hi", "en"] as const).map((l) => (
          <button
            key={l}
            type="button"
            role="tab"
            aria-selected={lang === l}
            onClick={() => setLang(l)}
            className={cn("min-h-11 rounded-full px-5 text-base font-bold", lang === l ? "bg-primary text-primary-foreground" : "border-2")}
          >
            {l === "hi" ? "हिंदी" : "English"}
          </button>
        ))}
      </div>
      <ol className="grid gap-2" lang={lang}>
        {CALL_SCRIPT[lang].map((s, i) => (
          <li key={s.step} className="flex gap-3 rounded-xl border-2 bg-card p-3">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-black text-primary-foreground">{i + 1}</span>
            <span>
              <span className="block text-sm font-extrabold">{s.step}</span>
              <span className="block text-base">{fill(s.say)}</span>
            </span>
          </li>
        ))}
      </ol>
      <div className="grid gap-2" lang={lang}>
        <p className="text-base font-extrabold">{lang === "hi" ? "अगर ग्राहक कहे…" : "If they say…"}</p>
        <ul className="grid gap-2 sm:grid-cols-2">
          {OBJECTIONS[lang].map((o) => (
            <li key={o.they} className="rounded-xl border-2 bg-card p-3 text-sm">
              <strong className="block">{o.they}</strong>
              {o.you}
            </li>
          ))}
        </ul>
      </div>
      <div className="grid gap-2">
        <p className="flex items-center gap-2 text-base font-extrabold">
          <MessageCircle className="size-5 text-[#25d366]" /> {lang === "hi" ? "तैयार WhatsApp मैसेज" : "Ready WhatsApp messages"}
        </p>
        <ul className="grid gap-2">
          {(Object.keys(MESSAGE_LABELS) as MessageKind[]).map((k) => {
            const text = whatsappMessage(k, { me, link: k === "designs" ? shareLink : null });
            return (
              <li key={k} className="grid gap-2 rounded-xl border-2 bg-card p-3">
                <span className="text-sm font-extrabold">
                  {MESSAGE_LABELS[k].en} · {MESSAGE_LABELS[k].hi}
                </span>
                <p className="text-sm whitespace-pre-line text-muted-foreground">{text}</p>
                <CopyButton text={text} label="Copy message" />
              </li>
            );
          })}
        </ul>
        <p className="text-xs text-muted-foreground">On a client&apos;s call card, the WhatsApp button already opens the right message for them.</p>
      </div>
    </div>
  );
}

export function FindSteps({ lang = "hi" }: { lang?: KitLang }) {
  return (
    <ol className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5" lang={lang}>
      {FIND_STEPS[lang].map((s, i) => (
        <li key={s.title} className="grid content-start gap-1 rounded-xl border-2 bg-card p-3">
          <span className="flex size-8 items-center justify-center rounded-full bg-primary text-sm font-black text-primary-foreground">{i + 1}</span>
          <span className="text-sm font-extrabold">{s.title}</span>
          <span className="text-xs text-muted-foreground">{s.text}</span>
        </li>
      ))}
    </ol>
  );
}

/** The full Google Maps routine word by word, plus a simple working day. Hindi first. */
export function MapsPlaybook() {
  const [lang, setLang] = useState<KitLang>("hi");
  return (
    <div className="grid gap-4" lang={lang}>
      <div className="flex gap-2" role="tablist" aria-label="Language">
        {(["hi", "en"] as const).map((l) => (
          <button
            key={l}
            type="button"
            role="tab"
            aria-selected={lang === l}
            onClick={() => setLang(l)}
            className={cn("min-h-11 rounded-full px-5 text-sm font-extrabold", lang === l ? "bg-primary text-primary-foreground" : "border-2")}
          >
            {l === "hi" ? "हिंदी" : "English"}
          </button>
        ))}
      </div>
      <ol className="grid gap-2">
        {MAPS_PLAYBOOK[lang].map((s, i) => (
          <li key={s.title} className="flex gap-3 rounded-xl border-2 bg-card p-3">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-black text-primary-foreground">{i + 1}</span>
            <span className="grid gap-1">
              <span className="text-base font-extrabold">{s.title}</span>
              <span className="text-sm text-muted-foreground">{s.text}</span>
              {s.say && <code className="w-fit rounded-lg bg-muted px-2 py-1 text-sm font-bold">{s.say}</code>}
            </span>
          </li>
        ))}
      </ol>
      <div className="grid gap-2">
        <p className="text-base font-extrabold">{lang === "hi" ? "आपका दिन" : "Your working day"}</p>
        <ul className="grid gap-1.5">
          {DAILY_PLAN[lang].map((d) => (
            <li key={d.time} className="grid gap-0.5 rounded-xl bg-muted/40 p-3 sm:grid-cols-[9rem_1fr] sm:gap-3">
              <span className="text-sm font-black tabular-nums text-primary">{d.time}</span>
              <span className="text-sm">{d.task}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
