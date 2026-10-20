import type { LeadService } from "@/lib/domain/leads";

/** Public offer during payment-provider review. Re-enable checkout only after approval. */
export const PUBLIC_ONLINE_CHECKOUT_ENABLED = false;

export const PUBLIC_ENQUIRY_SERVICES = ["website", "redesign"] as const satisfies readonly LeadService[];

export const PUBLIC_ENQUIRY_SERVICE_OPTIONS = [
  { value: "website", label: "Informational business website" },
  { value: "redesign", label: "Website redesign" },
] as const;

export const PUBLIC_PAYMENT_NOTICE =
  "Online orders and payment collection are temporarily unavailable. You can still request a written quote; sending an enquiry does not require payment.";

export const PUBLIC_HANDOVER_TEXT =
  "Website handover checklist and publication guidance. Any third-party account or provider fees are arranged and paid for by the client.";
