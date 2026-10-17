import { z } from "zod";
import { parsePhone, PHONE_HELP } from "@/lib/domain/contact";
import { BUSINESS_CATEGORIES } from "@/lib/domain/page-templates";

/** Contact fields shared by the public quote form and the online checkout. */
export const enquiryContactFields = {
  name: z.string().trim().min(1, "Please enter your name.").max(120),
  phone: z.string().trim().min(1, "Please enter your phone number.").refine((v) => parsePhone(v) !== null, PHONE_HELP),
  email: z
    .string()
    .trim()
    .max(254)
    .refine((v) => v === "" || z.email().safeParse(v).success, "Enter a valid email or leave it empty."),
  businessName: z.string().trim().max(160),
  category: z.union([z.enum(BUSINESS_CATEGORIES), z.literal("")]),
  city: z.string().trim().max(120),
  message: z.string().trim().max(2000, "Please keep the message under 2000 characters."),
  consent: z.literal("on", { error: "Please allow us to contact you about this request." }),
};

/** First message per field, for showing next to the inputs. */
export function fieldErrorsOf(error: z.ZodError): Record<string, string> {
  const fieldErrors: Record<string, string> = {};
  for (const issue of error.issues) fieldErrors[String(issue.path[0])] ??= issue.message;
  return fieldErrors;
}

/** Custom-project details are added to the message the team receives. */
export function composeEnquiryMessage(v: { message: string; referenceSites: string; budget: string; deadline: string }): string {
  const extra = [
    v.referenceSites && `Reference websites: ${v.referenceSites}`,
    v.budget && `Budget range: ${v.budget}`,
    v.deadline && `Wanted by: ${v.deadline}`,
  ].filter(Boolean);
  return [v.message, extra.join("\n")].filter(Boolean).join("\n\n").slice(0, 2000);
}
