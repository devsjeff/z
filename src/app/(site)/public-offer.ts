import type { LeadService } from "@/lib/domain/leads";

/** Razorpay has approved online collection for website-development projects. */
export const PUBLIC_ONLINE_CHECKOUT_ENABLED = true;

export const PUBLIC_ENQUIRY_SERVICES = ["website", "redesign"] as const satisfies readonly LeadService[];

export const PUBLIC_ENQUIRY_SERVICE_OPTIONS = [
  { value: "website", label: "Informational business website" },
  { value: "redesign", label: "Website redesign" },
] as const;

export const PUBLIC_PAYMENT_NOTICE =
  "Online package orders are available. Secure payment links appear after any required review, and payments are confirmed only after the payment provider verifies them.";

export const PUBLIC_HANDOVER_TEXT =
  "Website handover checklist and publication guidance. Any third-party account or provider fees are arranged and paid for by the client.";
