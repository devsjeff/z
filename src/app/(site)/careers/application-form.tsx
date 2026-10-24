"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Code2, Info, KeyRound, LogIn, PhoneCall, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { applyForCareer, type CareerFormState } from "./actions";
import type { FormCopy } from "./copy";

const input = "h-12 w-full rounded-xl border border-white/15 bg-[#120a22] px-4 text-base text-white outline-none focus:border-violet-400 focus:ring-3 focus:ring-violet-400/25";

type RoleId = "business_development_associate" | "web_developer";

function Field({ label, name, error, hint, children }: { label: string; name: string; error?: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="grid gap-1.5 text-sm font-semibold text-white">
      {label}
      {children}
      {hint && !error && <span className="text-xs font-normal text-white/50">{hint}</span>}
      {error && (
        <span id={`${name}-error`} className="font-normal text-red-300">
          {error}
        </span>
      )}
    </label>
  );
}

function Result({ state, copy, lang }: { state: CareerFormState; copy: FormCopy; lang: string }) {
  const done = state.outcome === "created";
  const team = state.outcome === "member" || state.outcome === "approved";
  const title = done ? copy.createdTitle : team ? copy.memberTitle : copy.duplicateTitle;
  const text = done ? copy.createdText : team ? copy.memberText : copy.duplicateText;
  return (
    <div role="status" lang={lang} className="grid justify-items-center gap-4 rounded-3xl border border-emerald-300/30 bg-emerald-400/10 p-8 text-center sm:p-10">
      {team ? <LogIn className="size-12 text-emerald-300" aria-hidden /> : done ? <CheckCircle2 className="size-12 text-emerald-300" aria-hidden /> : <Info className="size-12 text-emerald-300" aria-hidden />}
      <h3 className="text-2xl font-black">{title}</h3>
      <p className="max-w-lg text-base text-white/80">{text}</p>
      {state.reference && (
        <p className="rounded-xl bg-white/10 px-4 py-2 text-sm">
          {copy.reference}: <strong className="font-mono text-base">{state.reference}</strong>
        </p>
      )}
      <div className="flex flex-wrap justify-center gap-3">
        <Link href="/login" className="inline-flex min-h-12 items-center gap-2 rounded-full bg-primary px-6 font-bold text-black">
          <LogIn className="size-5" aria-hidden /> {copy.signIn}
        </Link>
        {(team || done) && (
          <Link href="/forgot-password" className="inline-flex min-h-12 items-center gap-2 rounded-full border border-white/25 px-6 font-bold">
            <KeyRound className="size-5" aria-hidden /> {copy.resetPassword}
          </Link>
        )}
      </div>
    </div>
  );
}

export function CareerApplicationForm({ copy, lang, defaultRole = "business_development_associate" }: { copy: FormCopy; lang: "en" | "hi"; defaultRole?: RoleId }) {
  const [state, action, pending] = useActionState<CareerFormState, FormData>(applyForCareer, {});
  const [selectedRole, setSelectedRole] = useState<RoleId>(defaultRole);
  const errors = state.fieldErrors ?? {};
  if (state.ok) return <Result state={state} copy={copy} lang={lang} />;

  const roles = [
    { id: "business_development_associate" as const, title: copy.salesRole, hint: copy.salesRoleHint, icon: PhoneCall },
    { id: "web_developer" as const, title: copy.devRole, hint: copy.devRoleHint, icon: Code2 },
  ];
  const opt = (label: string) => `${label} (${copy.optional})`;

  return (
    <form action={action} lang={lang} className="relative grid gap-6 rounded-3xl border border-white/10 bg-[#1c1331] p-5 shadow-2xl sm:p-8">
      <fieldset className="grid gap-3">
        <legend className="mb-3 text-xl font-black">{copy.chooseRole}</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          {roles.map((role) => {
            const Icon = role.icon;
            return (
              <label
                key={role.id}
                className="flex min-h-20 cursor-pointer gap-3 rounded-2xl border-2 border-white/15 bg-white/[.03] p-4 has-[:checked]:border-primary has-[:checked]:bg-primary/10"
              >
                <input type="radio" name="role" value={role.id} checked={selectedRole === role.id} onChange={() => setSelectedRole(role.id)} className="mt-1 size-5 accent-[#c6f432]" />
                <Icon className="mt-0.5 size-6 shrink-0 text-primary" aria-hidden />
                <span>
                  <strong className="block text-lg">{role.title}</strong>
                  <span className="mt-1 block text-sm text-white/70">{role.hint}</span>
                </span>
              </label>
            );
          })}
        </div>
        <div className="rounded-xl border border-white/10 bg-[#120a22]/70 p-4" aria-live="polite">
          <h4 className="font-bold">{copy.aboutRole}</h4>
          <p className="mt-1 text-sm leading-6 text-white/75">{selectedRole === "web_developer" ? copy.devAbout : copy.salesAbout}</p>
        </div>
        {errors.role && <span className="text-sm text-red-300">{errors.role}</span>}
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={copy.fullName} name="fullName" error={errors.fullName}>
          <input className={input} name="fullName" autoComplete="name" required maxLength={120} aria-describedby={errors.fullName ? "fullName-error" : undefined} />
        </Field>
        <Field label={copy.email} name="email" error={errors.email}>
          <input className={input} name="email" type="email" autoComplete="email" required maxLength={254} aria-describedby={errors.email ? "email-error" : undefined} />
        </Field>
        <Field label={copy.phone} name="phone" error={errors.phone} hint={copy.phoneHint}>
          <input className={input} name="phone" type="tel" inputMode="tel" autoComplete="tel" required maxLength={24} aria-describedby={errors.phone ? "phone-error" : undefined} />
        </Field>
        <Field label={copy.city} name="city" error={errors.city} hint={copy.cityHint}>
          <input className={input} name="city" autoComplete="address-level2" required maxLength={120} aria-describedby={errors.city ? "city-error" : undefined} />
        </Field>
        <Field label={copy.education} name="education" error={errors.education} hint={copy.educationHint}>
          <input className={input} name="education" required maxLength={240} aria-describedby={errors.education ? "education-error" : undefined} />
        </Field>
        <Field label={opt(copy.age)} name="age" error={errors.age}>
          <input className={input} name="age" type="number" min={18} max={100} inputMode="numeric" aria-describedby={errors.age ? "age-error" : undefined} />
        </Field>
        <Field label={opt(copy.gender)} name="gender" error={errors.gender}>
          <select className={input} name="gender" defaultValue="">
            {copy.genderOptions.map((g) => (
              <option key={g.value || "none"} value={g.value}>
                {g.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label={opt(copy.resume)} name="resumeUrl" error={errors.resumeUrl}>
          <input className={input} name="resumeUrl" type="url" maxLength={500} placeholder="https://…" aria-describedby={errors.resumeUrl ? "resumeUrl-error" : undefined} />
        </Field>
      </div>
      <Field label={opt(copy.experience)} name="experience" error={errors.experience} hint={copy.experienceHint}>
        <textarea className={`${input} h-28 py-3`} name="experience" maxLength={1600} aria-describedby={errors.experience ? "experience-error" : undefined} />
      </Field>
      <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label>
          Leave this empty
          <input name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      {state.error && (
        <p role="alert" className="rounded-xl border border-red-400/30 bg-red-950/40 p-3 text-sm text-red-200">
          {state.error}
        </p>
      )}
      <label className="flex items-start gap-3 text-sm text-white/80">
        <input type="checkbox" name="consent" required className="mt-0.5 size-5 shrink-0 accent-[#c6f432]" />
        <span>
          {copy.consent}{" "}
          <a className="text-violet-300 underline" href="/privacy">
            {copy.privacy}
          </a>
        </span>
      </label>
      {errors.consent && <p className="text-sm text-red-300">{errors.consent}</p>}
      <Button type="submit" size="lg" disabled={pending} className="h-14 rounded-full text-lg font-extrabold">
        {pending ? (
          copy.sending
        ) : (
          <>
            <Send /> {copy.submit}
          </>
        )}
      </Button>
    </form>
  );
}
