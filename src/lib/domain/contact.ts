/**
 * Indian contact details: phone validation and plain click-to-chat / call /
 * directions links. No Maps API key or paid service is used — only the public
 * wa.me and Google Maps URL formats.
 */

export interface PhoneInfo {
  kind: "in_mobile" | "in_landline" | "international";
  /** E.164, e.g. +919876543210 */
  e164: string;
  display: string;
}

/**
 * Accepts:
 *  - Indian mobiles: 98765 43210, 098765 43210, +91 98765 43210, 91-9876543210
 *  - Indian landlines with STD code: 020 2612 3456, +91 20 2612 3456
 *  - International numbers starting with + (8–15 digits)
 */
export function parsePhone(input: string | null | undefined): PhoneInfo | null {
  const raw = (input ?? "").trim();
  if (!raw || !/^\+?[0-9][0-9\s()-]*$/.test(raw)) return null;
  const digits = raw.replace(/\D/g, "");
  const plus = raw.startsWith("+");

  let national: string | null = null;
  if (!plus && digits.length === 10) national = digits;
  else if (!plus && digits.length === 11 && digits.startsWith("0")) national = digits.slice(1);
  else if (digits.length === 12 && digits.startsWith("91")) national = digits.slice(2);

  if (national) {
    if (/^[6-9]\d{9}$/.test(national)) {
      return { kind: "in_mobile", e164: `+91${national}`, display: `+91 ${national.slice(0, 5)} ${national.slice(5)}` };
    }
    if (/^[1-5]\d{9}$/.test(national) && (digits.startsWith("0") || digits.startsWith("91"))) {
      return { kind: "in_landline", e164: `+91${national}`, display: `+91 ${national}` };
    }
    return null;
  }
  if (plus && !digits.startsWith("91") && digits.length >= 8 && digits.length <= 15) {
    return { kind: "international", e164: `+${digits}`, display: `+${digits}` };
  }
  return null;
}

export const PHONE_HELP =
  "Enter a 10-digit Indian mobile (e.g. 98765 43210), a landline with STD code (e.g. 020 2612 3456), or an international number starting with +.";

export function telLink(phone: string | null | undefined): string | null {
  const p = parsePhone(phone);
  return p ? `tel:${p.e164}` : null;
}

/** WhatsApp click-to-chat. Only for mobiles/international numbers, never landlines. */
export function whatsappLink(phone: string | null | undefined, message?: string): string | null {
  const p = parsePhone(phone);
  if (!p || p.kind === "in_landline") return null;
  const base = `https://wa.me/${p.e164.slice(1)}`;
  return message ? `${base}?text=${encodeURIComponent(message.slice(0, 500))}` : base;
}

/** Google Maps directions link — only when an actual street address is supplied. */
export function mapsDirectionsLink(place: { address?: string | null; city?: string | null; state?: string | null; pincode?: string | null }): string | null {
  const address = (place.address ?? "").trim();
  if (address.length < 5) return null;
  const parts = [address, place.city, place.state, place.pincode].map((p) => (p ?? "").trim()).filter(Boolean);
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(parts.join(", "))}`;
}

export const PINCODE_PATTERN = /^[1-9][0-9]{5}$/;

export const INDIAN_STATES = [
  "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chhattisgarh", "Goa", "Gujarat", "Haryana", "Himachal Pradesh",
  "Jharkhand", "Karnataka", "Kerala", "Madhya Pradesh", "Maharashtra", "Manipur", "Meghalaya", "Mizoram", "Nagaland",
  "Odisha", "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu", "Telangana", "Tripura", "Uttar Pradesh", "Uttarakhand",
  "West Bengal",
  "Andaman and Nicobar Islands", "Chandigarh", "Dadra and Nagar Haveli and Daman and Diu", "Delhi", "Jammu and Kashmir",
  "Ladakh", "Lakshadweep", "Puducherry",
] as const;

/**
 * First password of a client account created by Sales: the client's phone number as digits only.
 * Indian numbers use the 10-digit national number (e.g. 9876543210, no +91 or leading 0);
 * international numbers use all digits without the +. Returns null when the phone is not valid.
 * The client is asked to change it after the first sign-in.
 */
export function defaultClientPassword(phone: string | null | undefined): string | null {
  const parsed = parsePhone(phone);
  if (!parsed) return null;
  return parsed.kind === "international" ? parsed.e164.slice(1) : parsed.e164.slice(3);
}

export const DEFAULT_PASSWORD_HELP =
  "First sign-in: your password is your phone number, digits only (10-digit Indian mobile, e.g. 9876543210, without +91 or 0). Change it after you sign in.";
