import type { BusinessCategory, PageEntry } from "@/lib/domain/page-templates";
import type { Priority } from "@/lib/validation/intake";

/**
 * Form values of the client-request wizard. Kept outside the "use client"
 * wizard module on purpose: a server component that imports a constant from a
 * client module receives a client reference, not the object, so spreading
 * `EMPTY_INTAKE` there produced a form without fields (the New request crash).
 */
export interface IntakeFormValues {
  contactName: string;
  phone: string;
  email: string;
  businessName: string;
  category: BusinessCategory | "";
  city: string;
  state: string;
  pincode: string;
  address: string;
  referenceUrl: string;
  designMode: "template" | "custom" | "";
  templateId: string;
  pageMode: "default" | "custom";
  pages: PageEntry[];
  deadline: string;
  priority: Priority;
  packageName: string;
  budgetText: string;
  quoteText: string;
  referenceUrlsText: string;
  requirements: string;
  confirmed: boolean;
}

export const EMPTY_INTAKE: IntakeFormValues = {
  contactName: "",
  phone: "",
  email: "",
  businessName: "",
  category: "",
  city: "",
  state: "",
  pincode: "",
  address: "",
  referenceUrl: "",
  designMode: "",
  templateId: "",
  pageMode: "default",
  pages: [],
  deadline: "",
  priority: "normal",
  packageName: "",
  budgetText: "",
  quoteText: "",
  referenceUrlsText: "",
  requirements: "",
  confirmed: false,
};
