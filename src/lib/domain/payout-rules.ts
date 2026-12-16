import type { DestinationStatus } from "@/lib/domain/upi";
import { COMMISSION_SPLIT } from "@/lib/domain/upi";
import type { Role } from "@/lib/domain/roles";
import { formatMoney } from "@/lib/domain/money";

/**
 * How people get paid, in plain words. The numbers come from the frozen split
 * (30 / 30 / 25 / 15) and the founder's payout settings. Shown next to the UPI
 * ID so nobody is surprised by a held or late payout.
 */

export interface PayoutSettings {
  /** Days a credited amount waits before it can be paid out (refund window). */
  holdDays: number;
  /** Smallest payout, in paise. */
  minAmount: number;
  /** Hours payouts wait after a UPI ID is changed. */
  coolingHours: number;
}

export const DEFAULT_PAYOUT_SETTINGS: PayoutSettings = { holdDays: 7, minAmount: 10000, coolingHours: 24 };

/** A number from a settings value, or the default when it is missing or not a sensible number. */
export function settingNumber(value: unknown, fallback: number): number {
  const n = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

export interface PayoutRule {
  en: string;
  hi: string;
}

const ROLE_SHARE: Record<Exclude<Role, "client">, { percent: number; en: string; hi: string; when: PayoutRule }> = {
  sales: {
    percent: COMMISSION_SPLIT.sales,
    en: "of every payment your customers make",
    hi: "आपके ग्राहकों के हर पेमेंट का",
    when: { en: "Credited as soon as Razorpay confirms the payment.", hi: "Razorpay से पेमेंट पक्का होते ही जुड़ जाता है।" },
  },
  developer: {
    percent: COMMISSION_SPLIT.developer,
    en: "of the payments on websites you build",
    hi: "आपकी बनाई वेबसाइट के पेमेंट का",
    when: { en: "Credited when the manager approves the finished website, then topped up when the final payment arrives.", hi: "मैनेजर के वेबसाइट पास करते ही जुड़ता है, फ़ाइनल पेमेंट पर बाक़ी भी जुड़ता है।" },
  },
  manager: {
    percent: COMMISSION_SPLIT.manager,
    en: "of the payments on projects you manage",
    hi: "आपके मैनेज किए प्रोजेक्ट के पेमेंट का",
    when: { en: "Credited when you approve the finished website, then topped up when the final payment arrives.", hi: "वेबसाइट पास करते ही जुड़ता है, फ़ाइनल पेमेंट पर बाक़ी भी जुड़ता है।" },
  },
  founder: {
    percent: COMMISSION_SPLIT.founder,
    en: "of every confirmed payment",
    hi: "हर पक्के पेमेंट का",
    when: { en: "Credited as soon as Razorpay confirms the payment.", hi: "Razorpay से पेमेंट पक्का होते ही जुड़ जाता है।" },
  },
};

/** The rules for one role, most important first. */
export function payoutRulesFor(role: Role, settings: PayoutSettings = DEFAULT_PAYOUT_SETTINGS): PayoutRule[] {
  if (role === "client") return [];
  const share = ROLE_SHARE[role];
  return [
    { en: `You earn ${share.percent}% ${share.en}.`, hi: `आपको ${share.hi} ${share.percent}% मिलता है।` },
    share.when,
    {
      en: `Money waits ${settings.holdDays} days before it can be paid out, in case the customer is refunded.`,
      hi: `ग्राहक का रिफ़ंड हो सकता है, इसलिए पैसा ${settings.holdDays} दिन रुककर मिलता है।`,
    },
    {
      en: `A payout starts from ${formatMoney(settings.minAmount)}. Smaller amounts wait and add up.`,
      hi: `पेआउट ${formatMoney(settings.minAmount)} से शुरू होता है। कम रक़म जुड़ती रहती है।`,
    },
    {
      en: "A manager or the founder checks the payout, then the founder sends it to your UPI ID.",
      hi: "मैनेजर या फ़ाउंडर जाँचते हैं, फिर फ़ाउंडर आपकी UPI ID पर भेजते हैं।",
    },
    {
      en: `Use your own UPI ID, and one UPI ID can be on one ZEP account only. If you change it, payouts wait ${settings.coolingHours} hours.`,
      hi: `अपनी ही UPI ID डालें; एक UPI ID सिर्फ़ एक ZEP अकाउंट पर चलती है। बदलने पर पेआउट ${settings.coolingHours} घंटे रुकता है।`,
    },
    {
      en: "Customers never pay you or your UPI ID. They pay only on ZEP's payment page.",
      hi: "ग्राहक आपको या आपकी UPI ID पर कभी पेमेंट नहीं करते। वे सिर्फ़ ZEP के पेमेंट पेज पर देते हैं।",
    },
  ];
}

/**
 * Sales cannot register customers until a UPI ID is added: customers
 * registered without one lead to held money and arguments about who is owed
 * what. A UPI ID that is added and waiting for the founder is enough.
 */
export function registrationBlockedByUpi(role: Role, status: DestinationStatus): boolean {
  return role === "sales" && (status === "missing" || status === "rejected");
}

export const UPI_REQUIRED_MESSAGE =
  "Add your UPI ID first. You cannot register customers until it is added, so your earnings can reach you. Open Settings → Payout details. · पहले अपनी UPI ID जोड़ें। UPI ID जोड़े बिना ग्राहक रजिस्टर नहीं हो सकते।";

export const UPI_REJECTED_MESSAGE =
  "Your UPI ID was rejected. Add a correct one first. You cannot register customers until then. Open Settings → Payout details. · आपकी UPI ID रिजेक्ट हुई है। सही UPI ID जोड़ें।";
