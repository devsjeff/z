"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Code2, PhoneCall, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { applyForCareer, type CareerFormState } from "./actions";

const input = "h-12 w-full rounded-xl border border-white/15 bg-[#120a22] px-4 text-base text-white outline-none focus:border-violet-400 focus:ring-3 focus:ring-violet-400/25";
const roles = [
  {
    id: "web_developer",
    title: "Tech",
    jobTitle: "Web Developer",
    subtitle: "Build and improve websites with our team.",
    details:
      "Work with HTML and CSS, JavaScript or TypeScript, React, Next.js, Node.js, and basic Supabase or Firebase. Standard working knowledge is welcome; advanced expertise is not required.",
    icon: Code2,
  },
  {
    id: "business_development_associate",
    title: "Sales",
    jobTitle: "Business Development Associate",
    subtitle: "Find businesses that may need a website.",
    details:
      "Remote, part-time outreach with training provided. This is commission-only: 30% of confirmed client payments for referred projects, with no fixed monthly salary or guaranteed earnings. Written terms are confirmed before starting.",
    icon: PhoneCall,
  },
] as const;

function Field({ label, name, error, children }: { label: string; name: string; error?: string; children: React.ReactNode }) {
  return <label className="grid gap-1.5 text-sm font-semibold text-white">{label}{children}{error && <span id={`${name}-error`} className="font-normal text-red-300">{error}</span>}</label>;
}

export function CareerApplicationForm() {
  const [state, action, pending] = useActionState<CareerFormState, FormData>(applyForCareer, {});
  const [selectedRole, setSelectedRole] = useState<(typeof roles)[number]["id"]>("web_developer");
  const errors = state.fieldErrors ?? {};
  const selectedRoleInfo = roles.find((role) => role.id === selectedRole) ?? roles[0];
  if (state.ok) return <div role="status" className="grid justify-items-center gap-4 rounded-3xl border border-emerald-300/20 bg-emerald-400/10 p-10 text-center"><CheckCircle2 className="size-12 text-emerald-300"/><h3 className="text-2xl font-bold">Thank you for applying.</h3><p className="max-w-lg text-white/75">We’ve received your application. A manager or founder will review it and contact you. If approved, you’ll receive a team invitation at your email. You can sign in or set a password after your account is created.</p><Link href="/login" className="font-semibold text-violet-300 underline underline-offset-4">Go to team sign in</Link></div>;
  return <form action={action} className="grid gap-6 rounded-3xl border border-white/10 bg-[#1c1331] p-6 shadow-2xl sm:p-8">
    <fieldset className="grid gap-3">
      <legend className="text-xl font-bold">Choose Tech or Sales</legend>
      <div className="grid gap-3 sm:grid-cols-2">
        {roles.map((role) => {
          const Icon = role.icon;
          return (
            <label key={role.id} className="flex cursor-pointer gap-3 rounded-2xl border border-white/15 bg-white/[.03] p-4 has-[:checked]:border-violet-400 has-[:checked]:bg-violet-400/10">
              <input
                type="radio"
                name="role"
                value={role.id}
                checked={selectedRole === role.id}
                onChange={() => setSelectedRole(role.id)}
                className="mt-1 accent-violet-400"
              />
              <Icon className="mt-0.5 size-5 shrink-0 text-violet-300" aria-hidden="true" />
              <span>
                <strong className="block">{role.title}</strong>
                <span className="mt-1 block text-sm font-medium text-white/80">{role.jobTitle}</span>
                <span className="mt-1 block text-sm text-white/60">{role.subtitle}</span>
              </span>
            </label>
          );
        })}
      </div>
      <div className="rounded-xl border border-white/10 bg-[#120a22]/70 p-4" aria-live="polite">
        <h4 className="font-semibold">About the {selectedRoleInfo.title} role</h4>
        <p className="mt-1 text-sm leading-6 text-white/70">{selectedRoleInfo.details}</p>
      </div>
      {errors.role && <span className="text-sm text-red-300">{errors.role}</span>}
    </fieldset>
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Full name" name="fullName" error={errors.fullName}><input className={input} name="fullName" autoComplete="name" required maxLength={120} aria-describedby={errors.fullName ? "fullName-error" : undefined}/></Field>
      <Field label="Email address" name="email" error={errors.email}><input className={input} name="email" type="email" autoComplete="email" required maxLength={254} aria-describedby={errors.email ? "email-error" : undefined}/></Field>
      <Field label="Mobile / WhatsApp number" name="phone" error={errors.phone}><input className={input} name="phone" type="tel" autoComplete="tel" required maxLength={24} placeholder="Include country code" aria-describedby={errors.phone ? "phone-error" : undefined}/></Field>
      <Field label="City and country" name="city" error={errors.city}><input className={input} name="city" autoComplete="address-level2" required maxLength={120} placeholder="For example, Agra, India" aria-describedby={errors.city ? "city-error" : undefined}/></Field>
      <Field label="Education" name="education" error={errors.education}><input className={input} name="education" required maxLength={240} placeholder="Highest qualification or current study" aria-describedby={errors.education ? "education-error" : undefined}/></Field>
      <Field label="Age (optional)" name="age" error={errors.age}><input className={input} name="age" type="number" min={18} max={100} inputMode="numeric" aria-describedby={errors.age ? "age-error" : undefined}/></Field>
      <Field label="Gender (optional)" name="gender" error={errors.gender}><select className={input} name="gender" defaultValue=""><option value="">Prefer not to say</option><option>Woman</option><option>Man</option><option>Non-binary</option><option>Self describe</option></select></Field>
      <Field label="Resume / portfolio link (optional)" name="resumeUrl" error={errors.resumeUrl}><input className={input} name="resumeUrl" type="url" maxLength={500} placeholder="https://…" aria-describedby={errors.resumeUrl ? "resumeUrl-error" : undefined}/></Field>
    </div>
    <Field label="Relevant experience or a short introduction (optional)" name="experience" error={errors.experience}><textarea className={`${input} h-28 py-3`} name="experience" maxLength={1600} placeholder="Tell us briefly about your skills, availability or experience." aria-describedby={errors.experience ? "experience-error" : undefined}/></Field>
    <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden"><label>Leave this empty<input name="website" tabIndex={-1} autoComplete="off"/></label></div>
    {state.error && <p role="alert" className="rounded-xl border border-red-400/30 bg-red-950/40 p-3 text-sm text-red-200">{state.error}</p>}
    <label className="flex items-start gap-3 text-sm text-white/75"><input type="checkbox" name="consent" required className="mt-1 size-4 accent-violet-400"/><span>I agree that ZEP Tech Solution may use these details to review my application and contact me about this role. See our <a className="text-violet-300 underline" href="/privacy">Privacy Policy</a>.</span></label>
    {errors.consent && <p className="text-sm text-red-300">{errors.consent}</p>}
    <Button type="submit" size="lg" disabled={pending} className="h-13 rounded-full text-base">{pending ? "Sending application…" : <><Send/>Submit application</>}</Button>
  </form>;
}
