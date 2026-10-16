import { z } from "zod";
import { BUSINESS_CATEGORIES, MAX_PAGE_NAME, MAX_PAGES } from "@/lib/domain/page-templates";
import { isSafeHttpsUrl } from "@/lib/domain/urls";
import { MAX_AMOUNT_SUBUNITS } from "@/lib/domain/money";

export const PRIORITIES = ["low", "normal", "high", "urgent"] as const;
export type Priority = (typeof PRIORITIES)[number];
export const PRIORITY_LABELS: Record<Priority, string> = {
  low: "Low",
  normal: "Normal",
  high: "High",
  urgent: "Urgent",
};

const optionalText = (max: number, label: string) =>
  z
    .string()
    .trim()
    .max(max, `${label} must be ${max} characters or fewer.`)
    .optional()
    .transform((v) => (v ? v : ""));

const optionalHttpsUrl = z
  .string()
  .trim()
  .optional()
  .transform((v) => v ?? "")
  .refine((v) => v === "" || isSafeHttpsUrl(v), "Enter a full link starting with https:// (for example https://example.com).");

export const phoneSchema = z
  .string()
  .trim()
  .min(1, "Phone number is required.")
  .regex(/^\+?[0-9][0-9 ()-]{6,19}$/, "Enter a valid phone number (digits, spaces, + and - only).");

export const clientSchema = z.object({
  contactName: z.string().trim().min(1, "Contact person's name is required.").max(120, "Name is too long."),
  phone: phoneSchema,
  email: z
    .string()
    .trim()
    .optional()
    .transform((v) => v ?? "")
    .refine((v) => v === "" || z.email().safeParse(v).success, "Enter a valid email address or leave it empty."),
  businessName: z.string().trim().min(1, "Business name is required.").max(160, "Business name is too long."),
  category: z.enum(BUSINESS_CATEGORIES, { error: "Choose a business category." }),
  city: optionalText(120, "City"),
  referenceUrl: optionalHttpsUrl,
});

export const pageSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Page name cannot be empty.")
    .max(MAX_PAGE_NAME, `Page names must be ${MAX_PAGE_NAME} characters or fewer.`),
  isDefault: z.boolean(),
});

export const pagesSchema = z.object({
  pageMode: z.enum(["default", "custom"]),
  pages: z
    .array(pageSchema)
    .min(1, "Select at least one page.")
    .max(MAX_PAGES, `A project can have at most ${MAX_PAGES} pages.`),
});

function todayIso(): string {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

export const detailsSchema = z.object({
  deadline: z
    .string()
    .min(1, "Choose a requested deadline.")
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a valid date.")
    .refine((v) => v >= todayIso(), "The deadline cannot be in the past."),
  priority: z.enum(PRIORITIES),
  packageName: optionalText(120, "Package"),
  budgetEstimate: z
    .number()
    .int()
    .min(0)
    .max(MAX_AMOUNT_SUBUNITS, "Budget is too large.")
    .nullable(),
  referenceUrls: z
    .array(z.string().trim().refine(isSafeHttpsUrl, "Each reference link must start with https://"))
    .max(10, "Add at most 10 reference links."),
  requirements: optionalText(5000, "Additional requirements"),
});

export const confirmationSchema = z.object({
  confirmed: z.literal(true, { error: "Please confirm you have checked the required details." }),
});

/** Full submission: every step must be valid. */
export const intakeSubmitSchema = clientSchema.extend(pagesSchema.shape).extend(detailsSchema.shape).extend(confirmationSchema.shape);
export type IntakeSubmit = z.infer<typeof intakeSubmitSchema>;

/**
 * Drafts only need enough to identify the client; everything else may be
 * incomplete but must still be well-formed if present.
 */
export const intakeDraftSchema = z.object({
  contactName: z.string().trim().max(120).default(""),
  phone: z.string().trim().max(25).default(""),
  email: z.string().trim().max(254).default(""),
  businessName: z.string().trim().min(1, "Enter at least the business name to save a draft.").max(160),
  category: z.enum(BUSINESS_CATEGORIES, { error: "Choose a business category." }),
  city: z.string().trim().max(120).default(""),
  referenceUrl: z.string().trim().max(2048).default(""),
  pageMode: z.enum(["default", "custom"]).default("default"),
  pages: z.array(pageSchema).max(MAX_PAGES).default([]),
  deadline: z.string().regex(/^(\d{4}-\d{2}-\d{2})?$/).default(""),
  priority: z.enum(PRIORITIES).default("normal"),
  packageName: z.string().trim().max(120).default(""),
  budgetEstimate: z.number().int().min(0).max(MAX_AMOUNT_SUBUNITS).nullable().default(null),
  referenceUrls: z.array(z.string().trim().max(2048)).max(10).default([]),
  requirements: z.string().trim().max(5000).default(""),
  confirmed: z.boolean().default(false),
});
export type IntakeDraft = z.infer<typeof intakeDraftSchema>;

export const STEP_SCHEMAS = [clientSchema, pagesSchema, detailsSchema] as const;

/** Turn a validated intake payload into the JSON shape the database RPCs expect. */
export function toRpcPayload(input: IntakeDraft) {
  return {
    client: {
      contact_name: input.contactName,
      phone: input.phone,
      email: input.email,
      business_name: input.businessName,
      category: input.category,
      city: input.city,
      reference_url: input.referenceUrl,
    },
    project: {
      deadline: input.deadline || null,
      priority: input.priority,
      package_name: input.packageName,
      budget_estimate: input.budgetEstimate,
      reference_urls: input.referenceUrls.filter(Boolean),
      requirements: input.requirements,
      page_mode: input.pageMode,
      confirmed: input.confirmed,
    },
    pages: input.pages.map((p) => ({ name: p.name, is_default: p.isDefault })),
  };
}

/** Flatten zod issues into { field: message } for forms. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "form";
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}
