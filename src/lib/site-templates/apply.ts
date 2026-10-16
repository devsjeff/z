import type { IntakeFormValues } from "@/app/(app)/projects/intake-wizard";
import { getTemplate, isTemplateAllowedFor, templatePageEntries } from "./catalog";

/**
 * Apply a template chosen in the gallery (?template=<id>) to the intake form.
 * Unknown ids are ignored. If the template belongs to another category, the
 * category follows the chosen design (except for "Other" businesses, which may
 * use any design). Nothing is saved until the user saves the form.
 */
export function applyTemplateChoice(values: IntakeFormValues, templateParam: string | string[] | undefined): IntakeFormValues {
  const id = Array.isArray(templateParam) ? templateParam[0] : templateParam;
  const template = getTemplate(id);
  if (!template) return values;
  const category = values.category && isTemplateAllowedFor(template, values.category) ? values.category : template.category;
  return {
    ...values,
    category,
    designMode: "template",
    templateId: template.id,
    pageMode: "default",
    pages: values.pageMode === "custom" && values.pages.length > 0 ? values.pages : templatePageEntries(template),
  };
}
