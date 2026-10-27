import { z } from "zod";
import { BUSINESS_CATEGORIES, MAX_PAGE_NAME, MAX_PAGES, type BusinessCategory } from "@/lib/domain/page-templates";
import { isSafeHttpsUrl } from "@/lib/domain/urls";
import { MAX_AMOUNT_SUBUNITS } from "@/lib/domain/money";
import { INDIAN_STATES, parsePhone, PHONE_HELP, PINCODE_PATTERN } from "@/lib/domain/contact";
import {
  buildTemplateSnapshot,
  getTemplate,
  isTemplateAllowedFor,
  resolveTemplateSelection,
  templateTier,
  TEMPLATE_ID_PATTERN,
} from "@/lib/site-templates/catalog";

const WEBSITE_PACKAGES = ["Basic", "Standard", "Premium", "Custom", "Starter", "Business"] as const;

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
  .refine((v) => parsePhone(v) !== null, PHONE_HELP);

const stateSchema = z
  .string()
  .trim()
  .optional()
  .transform((v) => v ?? "")
  .refine((v) => v === "" || (INDIAN_STATES as readonly string[]).includes(v), "Choose a state from the list.");

const pincodeSchema = z
  .string()
  .trim()
  .optional()
  .transform((v) => v ?? "")
  .refine((v) => v === "" || PINCODE_PATTERN.test(v), "Enter a valid 6-digit PIN code, or leave it empty.");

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
  state: stateSchema,
  pincode: pincodeSchema,
  address: optionalText(300, "Address"),
  referenceUrl: optionalHttpsUrl,
});

const requiredClientEmailSchema = z
  .string()
  .trim()
  .min(1, "Client email is required for account setup and project updates.")
  .max(254, "Email is too long.")
  .pipe(z.email("Enter a valid email address."));

/** Details required to create a project; corrections can still update legacy clients without an email. */
export const projectClientSchema = clientSchema.extend({ email: requiredClientEmailSchema });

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
  quoteAmount: z.number().int().min(0).max(MAX_AMOUNT_SUBUNITS).nullable(),
  referenceUrls: z
    .array(z.string().trim().refine(isSafeHttpsUrl, "Each reference link must start with https://"))
    .max(10, "Add at most 10 reference links."),
  requirements: optionalText(5000, "Additional requirements"),
});

export const confirmationSchema = z.object({
  confirmed: z.literal(true, { error: "Please confirm you have checked the required details." }),
});

// ---------------------------------------------------------------- design

const designFields = {
  designMode: z.enum(["template", "custom", ""]).default(""),
  templateId: z.string().trim().max(80).default(""),
  /** True when re-saving the template that is already stored on the project. */
  keepTemplateSnapshot: z.boolean().default(false),
};

interface DesignInput {
  category?: BusinessCategory | "";
  designMode: "template" | "custom" | "";
  templateId: string;
  keepTemplateSnapshot: boolean;
}

/** Shared check used by the wizard step, drafts and full submissions. */
export function checkDesign(v: DesignInput, ctx: z.RefinementCtx, required: boolean) {
  if (!v.designMode) {
    if (required) ctx.addIssue({ code: "custom", path: ["designMode"], message: "Choose a design template or “Custom design”." });
    return;
  }
  if (v.designMode === "custom") return;
  if (v.keepTemplateSnapshot) {
    // The stored snapshot is kept; the database verifies it matches this project.
    if (!TEMPLATE_ID_PATTERN.test(v.templateId)) ctx.addIssue({ code: "custom", path: ["templateId"], message: "Choose a design template." });
    const t = getTemplate(v.templateId);
    if (t && !isTemplateAllowedFor(t, v.category)) {
      ctx.addIssue({ code: "custom", path: ["templateId"], message: "The chosen design is for a different business category. Choose a matching design." });
    }
    return;
  }
  const result = resolveTemplateSelection({ designMode: v.designMode, templateId: v.templateId, category: v.category });
  if (!result.ok) ctx.addIssue({ code: "custom", path: ["templateId"], message: result.error });
}

export const designSchema = z
  .object({ category: z.enum(BUSINESS_CATEGORIES).optional(), packageName: z.string().trim().max(120).default(""), ...designFields })
  .superRefine((v, ctx) => {
    checkDesign(v, ctx, true);
    if (!(WEBSITE_PACKAGES as readonly string[]).includes(v.packageName)) {
      ctx.addIssue({ code: "custom", path: ["packageName"], message: "Choose Basic, Standard, Premium or Custom." });
      return;
    }
    const normalized = v.packageName.toLowerCase() === "starter" ? "basic" : v.packageName.toLowerCase() === "business" ? "standard" : v.packageName.toLowerCase();
    if (normalized === "custom" && v.designMode !== "custom") {
      ctx.addIssue({ code: "custom", path: ["designMode"], message: "Choose Custom design for the Custom website package." });
    } else if (normalized !== "custom" && v.designMode === "custom") {
      ctx.addIssue({ code: "custom", path: ["designMode"], message: "Choose the matching package for this Custom design, or select a template." });
    } else if (v.designMode === "template") {
      const template = getTemplate(v.templateId);
      if (template && templateTier(template) !== normalized) {
        ctx.addIssue({ code: "custom", path: ["templateId"], message: `Choose a ${normalized} design for the selected package.` });
      }
    }
  });

// ---------------------------------------------------------------- full / draft

const submitBase = projectClientSchema
  .extend(pagesSchema.shape)
  .extend(detailsSchema.shape)
  .extend(confirmationSchema.shape)
  .extend(designFields);

/** Full submission: every step must be valid. */
export const intakeSubmitSchema = submitBase.superRefine((v, ctx) => {
  checkDesign(v, ctx, true);
  if (!(WEBSITE_PACKAGES as readonly string[]).includes(v.packageName)) {
    ctx.addIssue({ code: "custom", path: ["packageName"], message: "Choose a website package before submitting." });
  }
});
export type IntakeSubmit = z.infer<typeof intakeSubmitSchema>;

/**
 * Drafts only need enough to identify the client; everything else may be
 * incomplete but must still be well-formed if present.
 */
export const intakeDraftSchema = z
  .object({
    contactName: z.string().trim().max(120).default(""),
    phone: z.string().trim().max(25).default(""),
    email: z.string().trim().max(254).default(""),
    businessName: z.string().trim().min(1, "Enter at least the business name to save a draft.").max(160),
    category: z.enum(BUSINESS_CATEGORIES, { error: "Choose a business category." }),
    city: z.string().trim().max(120).default(""),
    state: z
      .string()
      .trim()
      .default("")
      .refine((v) => v === "" || (INDIAN_STATES as readonly string[]).includes(v), "Choose a state from the list."),
    pincode: z
      .string()
      .trim()
      .default("")
      .refine((v) => v === "" || PINCODE_PATTERN.test(v), "Enter a valid 6-digit PIN code, or leave it empty."),
    address: z.string().trim().max(300, "Address must be 300 characters or fewer.").default(""),
    referenceUrl: z.string().trim().max(2048).default(""),
    pageMode: z.enum(["default", "custom"]).default("default"),
    pages: z.array(pageSchema).max(MAX_PAGES).default([]),
    deadline: z.string().regex(/^(\d{4}-\d{2}-\d{2})?$/).default(""),
    priority: z.enum(PRIORITIES).default("normal"),
    packageName: z.string().trim().max(120).default(""),
    budgetEstimate: z.number().int().min(0).max(MAX_AMOUNT_SUBUNITS).nullable().default(null),
    quoteAmount: z.number().int().min(0).max(MAX_AMOUNT_SUBUNITS).nullable().default(null),
    referenceUrls: z.array(z.string().trim().max(2048)).max(10).default([]),
    requirements: z.string().trim().max(5000).default(""),
    confirmed: z.boolean().default(false),
    ...designFields,
  })
  .superRefine((v, ctx) => checkDesign(v, ctx, false));
export type IntakeDraft = z.infer<typeof intakeDraftSchema>;

export const STEP_SCHEMAS = [clientSchema, pagesSchema, detailsSchema] as const;

/** Design fields for the database. Snapshots are always built here, from the catalog. */
function designPayload(input: IntakeDraft) {
  if (input.designMode === "custom") return { design_mode: "custom" };
  if (input.designMode !== "template") return { design_mode: null };
  if (input.keepTemplateSnapshot) return { design_mode: "template", template_id: input.templateId, template_keep: true };
  const template = getTemplate(input.templateId);
  if (!template) throw new Error("Unknown template — validate with intakeDraftSchema first");
  return {
    design_mode: "template",
    template_id: template.id,
    template_version: template.version,
    template_snapshot: buildTemplateSnapshot(template),
  };
}

/** Turn a validated intake payload into the JSON shape the database RPCs expect. */
export function toRpcPayload(input: IntakeDraft) {
  return {
    client: {
      contact_name: input.contactName,
      phone: parsePhone(input.phone)?.display ?? input.phone,
      email: input.email,
      business_name: input.businessName,
      category: input.category,
      city: input.city,
      state: input.state,
      pincode: input.pincode,
      address: input.address,
      reference_url: input.referenceUrl,
    },
    project: {
      deadline: input.deadline || null,
      priority: input.priority,
      package_name: input.packageName,
      budget_estimate: input.budgetEstimate,
      quote_amount: input.quoteAmount,
      reference_urls: input.referenceUrls.filter(Boolean),
      requirements: input.requirements,
      page_mode: input.pageMode,
      confirmed: input.confirmed,
      ...designPayload(input),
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
