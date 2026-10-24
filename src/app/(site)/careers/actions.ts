"use server";

import { createHash } from "node:crypto";
import { headers } from "next/headers";
import { z } from "zod";
import { submitCareerApplication } from "@/lib/queries/submit-career-application";

const schema = z.object({
  role: z.enum(["web_developer", "business_development_associate"]),
  fullName: z.string().trim().min(2, "Enter your full name.").max(120),
  email: z.email("Enter a valid email address.").max(254),
  phone: z.string().trim().regex(/^\+?[0-9][0-9 ()-]{6,19}$/, "Enter a valid phone or WhatsApp number."),
  city: z.string().trim().min(1, "Enter your city.").max(120),
  education: z.string().trim().min(2, "Add your education or current study.").max(240),
  age: z.string().optional(),
  gender: z.string().max(40).optional(),
  experience: z.string().max(1600).optional(),
  resumeUrl: z.union([z.literal(""), z.url().max(500)]).optional(),
  consent: z.literal("on", { error: "Please agree to the privacy notice." }),
});

export type CareerFormState = {
  ok?: boolean;
  /** created = saved; duplicate = this person already applied; member = already on the team. */
  outcome?: "created" | "duplicate" | "approved" | "member";
  reference?: string;
  error?: string;
  fieldErrors?: Record<string, string>;
};

export async function applyForCareer(_previous: CareerFormState, formData: FormData): Promise<CareerFormState> {
  if (String(formData.get("website") ?? "").trim()) return { ok: true, outcome: "created" };
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { fieldErrors: Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), i.message])) };
  const value = parsed.data;
  const age = value.age?.trim() ? Number(value.age) : null;
  if (age !== null && (!Number.isInteger(age) || age < 18 || age > 100)) return { fieldErrors: { age: "Enter an age from 18 to 100, or leave it blank." } };
  try {
    const forwarded = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? "";
    const hashSecret = process.env.CAREER_IP_HASH_SECRET;
    const ipHash = forwarded && hashSecret ? createHash("sha256").update(`${hashSecret}:${forwarded}`).digest("hex") : null;
    const result = await submitCareerApplication({ ...value, age, gender: value.gender ?? "", experience: value.experience ?? "", resumeUrl: value.resumeUrl ?? "", ipHash });
    if (result.error) return { error: result.error.message || "We could not submit your application. Please try again." };
    // Older databases return just the reference text.
    const data = result.data as { outcome?: CareerFormState["outcome"]; reference?: string } | string | null;
    if (typeof data === "string") return { ok: true, outcome: "created", reference: data };
    return { ok: true, outcome: data?.outcome ?? "created", reference: data?.reference };
  } catch {
    return { error: "We could not submit your application right now. Please try again shortly." };
  }
}
