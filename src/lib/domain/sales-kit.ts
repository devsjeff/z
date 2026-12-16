import type { BusinessCategory } from "@/lib/domain/page-templates";
import { parsePhone } from "@/lib/domain/contact";
import { bookingRuleDescription } from "@/lib/domain/payments";

/**
 * The sales kit: where to find clients, what to say, and ready-made WhatsApp
 * messages, in English and simple Hindi. Pure data — safe on the server, the
 * client and the public website.
 */

export type KitLang = "en" | "hi";

export interface ProspectType {
  category: BusinessCategory;
  en: string;
  hi: string;
  /** What to type into Google Maps (English works best). */
  search: string;
}

export const PROSPECT_TYPES: ProspectType[] = [
  { category: "gym_fitness", en: "Gyms", hi: "जिम", search: "gym" },
  { category: "salon_spa", en: "Salons & spas", hi: "सैलून / स्पा", search: "salon" },
  { category: "restaurant", en: "Restaurants & cafes", hi: "रेस्टोरेंट / कैफ़े", search: "restaurant" },
  { category: "hospital_clinic", en: "Clinics & hospitals", hi: "क्लिनिक / अस्पताल", search: "clinic" },
  { category: "coaching_education", en: "Coaching & schools", hi: "कोचिंग / स्कूल", search: "coaching centre" },
  { category: "hotel_travel", en: "Hotels & travel", hi: "होटल / ट्रैवल", search: "hotel" },
  { category: "retail_shop", en: "Shops", hi: "दुकानें", search: "shop" },
  { category: "real_estate", en: "Real estate", hi: "प्रॉपर्टी डीलर", search: "real estate agent" },
  { category: "automobile", en: "Garages & car dealers", hi: "गैराज / कार डीलर", search: "car service centre" },
  { category: "event_planner", en: "Event & wedding planners", hi: "इवेंट / वेडिंग प्लानर", search: "wedding planner" },
  { category: "photography", en: "Photo studios", hi: "फ़ोटो स्टूडियो", search: "photo studio" },
  { category: "interior_design", en: "Interior designers", hi: "इंटीरियर डिज़ाइनर", search: "interior designer" },
  { category: "jewellery_shop", en: "Jewellers", hi: "ज्वेलर्स / सर्राफ़", search: "jewellers" },
  { category: "sweets_bakery", en: "Sweet shops & bakeries", hi: "मिठाई / बेकरी", search: "sweet shop" },
  { category: "boutique_tailor", en: "Boutiques & tailors", hi: "बुटीक / टेलर", search: "boutique" },
  { category: "agri_store", en: "Seeds & fertiliser shops", hi: "बीज / खाद की दुकान", search: "fertilizer shop" },
  { category: "banquet_hall", en: "Marriage gardens & halls", hi: "मैरिज गार्डन / हॉल", search: "marriage garden" },
];

/** Google Maps search for a business type in a city (opens the app on phones). */
export function mapsSearchUrl(search: string, city: string): string {
  const where = city.trim() ? ` in ${city.trim()}` : " near me";
  return `https://www.google.com/maps/search/${encodeURIComponent(`${search}${where}`)}`;
}

/** Steps to collect numbers from Google Maps. */
export const FIND_STEPS: Record<KitLang, { title: string; text: string }[]> = {
  en: [
    { title: "Search on Google Maps", text: "Type the business and your city, for example “gym in Indore”. Use the buttons below." },
    { title: "Pick the right shops", text: "Choose businesses with no website, an old website, or few photos. Good reviews mean they care about customers." },
    { title: "Register the customer", text: "Copy the business name and phone number into “Register customer”. Paste many at once if you like." },
    { title: "Call or WhatsApp", text: "Call when they are less busy (late morning or afternoon). Use the script below." },
    { title: "Tap what happened", text: "After every call, tap Interested, Call back, No answer or Not interested. The app reminds you when to call again." },
  ],
  hi: [
    { title: "Google Maps पर खोजें", text: "बिज़नेस और अपना शहर लिखें, जैसे “gym in Indore”। नीचे के बटन इस्तेमाल करें।" },
    { title: "सही दुकानें चुनें", text: "जिनकी वेबसाइट नहीं है, पुरानी है, या फ़ोटो कम हैं — उन्हें चुनें। अच्छे रिव्यू का मतलब है वे ग्राहकों का ध्यान रखते हैं।" },
    { title: "ग्राहक रजिस्टर करें", text: "बिज़नेस का नाम और फ़ोन नंबर “ग्राहक रजिस्टर करें” में डालें। चाहें तो कई नंबर एक साथ पेस्ट करें।" },
    { title: "कॉल या WhatsApp करें", text: "जब वे कम व्यस्त हों (दोपहर से पहले या शाम से पहले) तब कॉल करें। नीचे की स्क्रिप्ट इस्तेमाल करें।" },
    { title: "जो हुआ वो दबाएँ", text: "हर कॉल के बाद दबाएँ: Interested, Call back, No answer या Not interested। ऐप दोबारा कॉल का समय याद दिलाएगा।" },
  ],
};

/** A short, polite call script. `{from}` is replaced with the lowest package price. */
export const CALL_SCRIPT: Record<KitLang, { step: string; say: string }[]> = {
  en: [
    { step: "Greet", say: "Namaste, am I speaking with the owner of {business}? I'm {me} from ZEP Tech Solution." },
    { step: "Ask", say: "Do customers find you on Google? Do you have a website now?" },
    { step: "Explain", say: "We make simple, mobile-friendly websites for businesses like yours, with your photos, timings and a WhatsApp button. Websites start from {from}." },
    { step: "Offer", say: "Can I send you a few sample designs on WhatsApp? You can see them in one minute." },
    { step: "Close", say: "If you like one, I'll help you fill the details. You pay ZEP directly through a secure link — about 30%, rounded to the nearest ₹500, before work starts; the exact remaining balance is due after preview approval." },
  ],
  hi: [
    { step: "नमस्ते", say: "नमस्ते, क्या मैं {business} के मालिक से बात कर रहा/रही हूँ? मैं ZEP Tech Solution से {me} बोल रहा/रही हूँ।" },
    { step: "पूछें", say: "क्या ग्राहक आपको Google पर ढूँढ पाते हैं? क्या अभी आपकी वेबसाइट है?" },
    { step: "समझाएँ", say: "हम आप जैसे बिज़नेस के लिए आसान, मोबाइल पर चलने वाली वेबसाइट बनाते हैं — आपकी फ़ोटो, समय और WhatsApp बटन के साथ। वेबसाइट {from} से शुरू होती है।" },
    { step: "ऑफ़र", say: "क्या मैं आपको WhatsApp पर कुछ सैंपल डिज़ाइन भेजूँ? एक मिनट में देख लेंगे।" },
    { step: "बात पक्की", say: "कोई पसंद आए तो मैं जानकारी भरने में मदद करूँगा/करूँगी। पेमेंट आप सीधे ZEP के सुरक्षित लिंक से करेंगे — काम शुरू होने से पहले लगभग 30%, ₹500 के नज़दीकी चरण में; बाकी सटीक राशि प्रीव्यू मंज़ूर होने के बाद।" },
  ],
};

export const OBJECTIONS: Record<KitLang, { they: string; you: string }[]> = {
  en: [
    { they: "“It's too costly.”", you: "Start with the basic website. You can add more pages later." },
    { they: "“I have Instagram / Facebook.”", you: "Good! A website shows on Google search and Maps, and looks more trusted." },
    { they: "“Call me later.”", you: "Sure — ask a good time, then tap Call back and pick that time." },
    { they: "“Not interested.”", you: "Thank them politely and tap Not interested. Never argue." },
  ],
  hi: [
    { they: "“बहुत महँगा है।”", you: "बेसिक वेबसाइट से शुरू करें। बाद में और पेज जोड़ सकते हैं।" },
    { they: "“मेरे पास Instagram / Facebook है।”", you: "बहुत अच्छा! वेबसाइट Google सर्च और Maps पर दिखती है और ज़्यादा भरोसेमंद लगती है।" },
    { they: "“बाद में कॉल करना।”", you: "ज़रूर — अच्छा समय पूछें, फिर Call back दबाकर वो समय चुनें।" },
    { they: "“इंटरेस्ट नहीं है।”", you: "शिष्टता से धन्यवाद कहें और Not interested दबाएँ। कभी बहस न करें।" },
  ],
};

export type MessageKind = "intro" | "designs" | "followup" | "payment";

export const MESSAGE_LABELS: Record<MessageKind, { en: string; hi: string }> = {
  intro: { en: "Introduce ZEP", hi: "परिचय भेजें" },
  designs: { en: "Send designs", hi: "डिज़ाइन भेजें" },
  followup: { en: "Follow up", hi: "फ़ॉलो-अप" },
  payment: { en: "Payment reminder", hi: "पेमेंट याद दिलाएँ" },
};

/**
 * Ready WhatsApp messages in Hinglish-friendly simple English plus Hindi, so
 * the client can read whichever they prefer. Payments always go to ZEP's
 * secure link — never to a person.
 */
export function whatsappMessage(kind: MessageKind, v: { name?: string; me?: string; link?: string | null; finalPayment?: boolean; amount?: string; projectReference?: string; portalLink?: string | null; login?: ClientLogin | null }): string {
  const hi = v.name ? `Namaste ${v.name} ji,` : "Namaste,";
  const me = v.me ? `${v.me} from ZEP Tech Solution` : "ZEP Tech Solution";
  const link = v.link ? `\n${v.link}` : "";
  const amount = v.amount ? `\nAmount due: ${v.amount}` : "";
  const reference = v.projectReference ? `\nProject reference: ${v.projectReference}` : "";
  const portal = v.portalLink
    ? `\nIf your ZEP client account is active, sign in with the email and password provided by ZEP to track progress: ${v.portalLink}\nNeed account access? Reply here and our team can help.`
    : "";
  switch (kind) {
    case "intro":
      return `${hi}\nI'm ${me}. We make mobile-friendly websites for local businesses so customers find you on Google. Can I send you some sample designs?\n\nमैं ZEP Tech Solution से हूँ। हम लोकल बिज़नेस के लिए वेबसाइट बनाते हैं ताकि ग्राहक आपको Google पर ढूँढ सकें। क्या मैं कुछ सैंपल डिज़ाइन भेजूँ?`;
    case "designs":
      return `${hi}\nHere are our website designs. Choose one you like and send me its name:${link}\n\nये हमारे वेबसाइट डिज़ाइन हैं। जो पसंद आए उसका नाम भेजें।`;
    case "followup":
      return `${hi}\nJust checking — did you get time to see the website designs? Happy to answer any question.\n\nक्या आपने वेबसाइट डिज़ाइन देखे? कोई सवाल हो तो पूछिए।`;
    case "payment":
      if (v.finalPayment) {
        return `${hi}\nThe website preview is approved. Please pay the remaining balance through ZEP’s secure payment page.${amount}${reference}\nSecure ZEP link: ${v.link ?? ""}${portal}\nWe will hand over the website after the payment provider confirms it.\n\nआपकी वेबसाइट का प्रीव्यू मंज़ूर हो गया है। कृपया बाकी पेमेंट सिर्फ़ ZEP के सुरक्षित लिंक से करें। पेमेंट की पुष्टि के बाद वेबसाइट सौंपी जाएगी।`;
      }
      return `${hi}\nYour order is ready. Please pay the booking amount only through ZEP’s secure payment page.${amount}${reference}\nSecure ZEP link: ${v.link ?? ""}\nAfter the payment provider confirms your booking, management receives the order and arranges the work. Never pay a person or a personal account.${v.login ? "" : portal}\n\nबुकिंग पेमेंट सिर्फ़ ZEP के सुरक्षित लिंक से करें। पेमेंट की पुष्टि के बाद हमारी टीम काम की व्यवस्था करेगी।${v.login ? `\n\n${clientLoginMessage(v.login)}` : ""}`;
  }
}

/** Which message fits a client's stage best. */
export function suggestedMessage(status: string, lastOutcome?: string | null): MessageKind {
  if (status === "new" && !lastOutcome) return "intro";
  if (status === "qualified") return "designs";
  if (status === "quote_sent") return "payment";
  return "followup";
}

export function whatsappUrl(phone: string, text: string): string {
  const digits = phone.replace(/\D/g, "");
  const to = digits.length === 10 ? `91${digits}` : digits;
  return `https://wa.me/${to}?text=${encodeURIComponent(text)}`;
}

/** Short client-facing payment message. Never include commission or discount. */
/** Portal sign-in details for a client whose first password is their phone number. */
export interface ClientLogin {
  email: string;
  /** The first password: the phone number, digits only. */
  password: string;
  loginUrl: string;
}

/** "Here is your login…" lines for WhatsApp (English + Hindi). */
export function clientLoginMessage(login: ClientLogin, businessName?: string): string {
  const business = businessName?.trim();
  return [
    `Your ZEP client login${business ? ` for ${business}` : ""} — sign in to track your website status and payments:`,
    `Login: ${login.loginUrl}`,
    `Email: ${login.email}`,
    `Password: ${login.password} (your phone number)`,
    "Here you can see your project status and pay. Once you pay the booking of around 30%, we start working on your website.",
    "",
    "आपका ZEP क्लाइंट लॉगिन — वेबसाइट का स्टेटस और पेमेंट देखने के लिए साइन इन करें:",
    `ईमेल: ${login.email}`,
    `पासवर्ड: ${login.password} (आपका फ़ोन नंबर)`,
    "यहाँ आप प्रोजेक्ट का स्टेटस देख सकते हैं और पेमेंट कर सकते हैं। लगभग 30% बुकिंग पेमेंट होते ही हम काम शुरू कर देंगे।",
  ].join("\n");
}

export function bookingShareMessage(v: {
  businessName: string;
  amount: string;
  url: string;
  kind?: "advance" | "final" | "milestone" | "other";
  total?: string;
  remaining?: string;
  bookingRule?: 1 | 2 | 3;
  /** When set, the client's portal sign-in details are added at the end. */
  login?: ClientLogin;
}): string {
  const business = v.businessName.trim() || "your business";
  const kind = v.kind ?? "advance";
  const amountDescription = kind === "advance"
    ? `Booking payment (${bookingRuleDescription(v.bookingRule ?? 3)})`
    : kind === "final" ? "Final balance (exact remaining amount)"
    : kind === "milestone" ? "Project milestone payment"
    : "Project payment";
  const totalLine = v.total ? `Agreed project total: ${v.total}.` : "";
  const remainingLine = kind === "advance" && v.remaining
    ? `The final payment will be the exact remaining balance: ${v.remaining} (not rounded).`
    : "";
  const opening = kind === "final" ? "Final payment for" : kind === "advance" ? "Website booking for" : "Project payment for";
  const payment = `Namaste, ${opening} ${business} is ready.\n${amountDescription}: ${v.amount}\n${totalLine}\n${remainingLine}\nPay only on this secure ZEP link:\n${v.url}\nNever pay a person, UPI ID or QR code.\n\nनमस्ते, ${business} की वेबसाइट पेमेंट तैयार है। राशि: ${v.amount}\nपेमेंट सिर्फ़ इस सुरक्षित ZEP लिंक से करें:\n${v.url}`;
  return v.login ? `${payment}\n\n${clientLoginMessage(v.login)}` : payment;
}

/**
 * WhatsApp click-to-chat. 10-digit local numbers get India 91.
 * With no usable phone, opens the share sheet so sales can pick a chat.
 */
export function bookingWhatsAppUrl(phone: string | null | undefined, text: string): string {
  const parsed = parsePhone(phone);
  if (parsed && parsed.kind !== "in_landline") {
    return `https://wa.me/${parsed.e164.slice(1)}?text=${encodeURIComponent(text)}`;
  }
  const digits = (phone ?? "").replace(/\D/g, "");
  if (digits.length === 10) return whatsappUrl(digits, text);
  if (digits.length >= 11) return whatsappUrl(digits, text);
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

/**
 * "Name - 98765 43210" lines (also "98765 43210 Name", commas or tabs) →
 * { name, phone }. Lines without a 10-digit Indian number are skipped.
 */
export function parseNumberList(text: string, limit = 25): { name: string; phone: string }[] {
  const out: { name: string; phone: string }[] = [];
  const seen = new Set<string>();
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const match = line.match(/(\+?91[\s-]?)?([6-9]\d{4})[\s-]?(\d{5})/);
    if (!match) continue;
    const phone = `${match[2]}${match[3]}`;
    if (seen.has(phone)) continue;
    seen.add(phone);
    const name = line.replace(match[0], " ").replace(/[\s,;:|\t-]+/g, " ").trim().slice(0, 120);
    out.push({ name: name || "Business owner", phone });
    if (out.length >= limit) break;
  }
  return out;
}

export type SalesStepKey = "call" | "send_designs" | "fill_request" | "finish_brief" | "wait_price" | "send_payment" | "payment_link_help" | "paid" | "closed";

export interface SalesStep {
  key: SalesStepKey;
  title: Record<KitLang, string>;
  text: Record<KitLang, string>;
  /** Ready WhatsApp message for this step, if any. */
  message?: MessageKind;
}

/**
 * The one thing a sales person should do next for a client, from the client's
 * status, the project's status and its payment stage. Pure, so it is tested.
 */
export function salesNextStep(v: { leadStatus: string; projectStatus?: string | null; paymentStage?: string | null; hasPayLink?: boolean }): SalesStep {
  const paid = v.paymentStage === "booking_paid" || v.paymentStage === "fully_paid" || v.paymentStage === "paid" || v.paymentStage === "part_paid";
  if (v.leadStatus === "lost" || v.projectStatus === "cancelled") {
    return { key: "closed", title: { en: "Closed", hi: "बंद" }, text: { en: "This client said no. Move on to the next number.", hi: "क्लाइंट ने मना किया। अगले नंबर पर जाएँ।" } };
  }
  if (v.paymentStage === "link_pending") {
    return {
      key: "payment_link_help",
      title: { en: "Payment link not ready", hi: "पेमेंट लिंक अभी तैयार नहीं है" },
      text: { en: "Ask the Manager or Founder to check the payment issue. Do not ask the client to pay until the official ZEP link is ready.", hi: "मैनेजर या फ़ाउंडर से पेमेंट की समस्या जाँचने को कहें। ZEP का आधिकारिक लिंक तैयार होने से पहले क्लाइंट से पेमेंट न माँगें।" },
    };
  }
  if (v.projectStatus === "ready_for_delivery") {
    if (v.paymentStage === "fully_paid" || v.paymentStage === "paid") {
      return { key: "paid", title: { en: "Paid in full — handover next", hi: "पूरा पेमेंट — वेबसाइट सौंपना बाकी" }, text: { en: "The team can hand over the approved website now.", hi: "टीम अब मंज़ूर वेबसाइट सौंप सकती है।" } };
    }
    return {
      key: "send_payment",
      title: { en: "Preview ready — final payment due", hi: "प्रीव्यू तैयार — बाकी पेमेंट बाकी है" },
      text: { en: "Share the secure final payment link. The website is handed over after the payment is confirmed.", hi: "सुरक्षित फाइनल पेमेंट लिंक भेजें। पेमेंट की पुष्टि के बाद वेबसाइट सौंपी जाएगी।" },
      message: "payment",
    };
  }
  if (paid) {
    return {
      key: "paid",
      title: { en: "Booking paid — well done!", hi: "बुकिंग पेमेंट हो गया — शाबाश!" },
      text: { en: "The booking is verified and the request has gone to the team. A developer starts after the project is assigned. Your earnings update from confirmed payments.", hi: "बुकिंग की पुष्टि हो गई और रिक्वेस्ट टीम के पास है। डेवलपर असाइन होने के बाद काम शुरू होगा। पुष्टि किए गए पेमेंट के बाद आपकी कमाई अपडेट होगी।" },
    };
  }
  if (v.projectStatus) {
    if (v.hasPayLink || v.paymentStage === "link_sent") {
      return {
        key: "send_payment",
        title: { en: "Booking payment due", hi: "बुकिंग पेमेंट बाकी है" },
        text: { en: "Send the fixed-price ZEP booking link. Work starts only after the payment provider confirms the payment.", hi: "तय कीमत वाला ZEP बुकिंग लिंक भेजें। पेमेंट सेवा से पुष्टि मिलने के बाद ही काम शुरू होगा।" },
        message: "payment",
      };
    }
    if (v.projectStatus === "draft") {
      return {
        key: "finish_brief",
        title: { en: "Finish the website details", hi: "वेबसाइट की जानकारी पूरी करें" },
        text: { en: "Add the pages, selected design and any logo or photos. The design has a fixed package price; submit to create its secure booking link.", hi: "पेज, चुना हुआ डिज़ाइन और लोगो या फ़ोटो डालें। डिज़ाइन की कीमत तय है; सुरक्षित बुकिंग लिंक बनाने के लिए सबमिट करें।" },
      };
    }
    return {
      key: "wait_price",
      title: { en: "The team is reviewing the project", hi: "टीम प्रोजेक्ट देख रही है" },
      text: { en: "The fixed-price booking is confirmed. Management will review the details and assign a developer.", hi: "तय कीमत वाली बुकिंग की पुष्टि हो गई है। मैनेजमेंट जानकारी देखकर डेवलपर असाइन करेगा।" },
      message: "followup",
    };
  }
  if (v.leadStatus === "qualified" || v.leadStatus === "quote_sent") {
    return {
      key: "fill_request",
      title: { en: "Client is interested — send designs, then fill the request", hi: "क्लाइंट इंटरेस्टेड है — डिज़ाइन भेजें, फिर रिक्वेस्ट भरें" },
      text: { en: "Send your designs link. When they pick one, press “Fill website request”.", hi: "अपना डिज़ाइन लिंक भेजें। पसंद आने पर “Fill website request” दबाएँ।" },
      message: "designs",
    };
  }
  if (v.leadStatus === "contacted") {
    return {
      key: "send_designs",
      title: { en: "Call again and send designs", hi: "दोबारा कॉल करें और डिज़ाइन भेजें" },
      text: { en: "Follow up and share your designs link. Tap what happened after the call.", hi: "फ़ॉलो-अप करें और डिज़ाइन लिंक भेजें। कॉल के बाद जो हुआ वो दबाएँ।" },
      message: "designs",
    };
  }
  return {
    key: "call",
    title: { en: "Call this client", hi: "इस क्लाइंट को कॉल करें" },
    text: { en: "Introduce ZEP with the script. If they don't pick up, send the intro on WhatsApp.", hi: "स्क्रिप्ट से ZEP का परिचय दें। फ़ोन न उठे तो WhatsApp पर परिचय भेजें।" },
    message: "intro",
  };
}

/**
 * Word-for-word Google Maps routine for a new sales person: what to tap, what
 * to type and what to copy. `say` holds the exact words to type.
 */
export const MAPS_PLAYBOOK: Record<KitLang, { title: string; text: string; say?: string }[]> = {
  en: [
    { title: "Open the Google Maps app", text: "On your phone, open Google Maps (the map pin icon). Make sure location is on." },
    { title: "Type the exact words", text: "Tap the search bar at the top and type the business type + your city. Then tap Search.", say: "gym in Indore · sweet shop in Rewa · boutique near me" },
    { title: "Open the list", text: "Swipe the bottom panel up to see the list. Tap one business to open its page." },
    { title: "Check the Website button", text: "No “Website” button = best client. An old, broken or Facebook-only website = also a good client. A modern website = skip it." },
    { title: "Check that the shop is active", text: "Look for 10+ reviews, recent photos and opening hours. These shops have customers and money to spend." },
    { title: "Copy the phone number", text: "Press and hold the phone number → Copy. Also note the business name and area." },
    { title: "Register it in ZEP", text: "Open ZEP → Register customer. Paste the number, type the business name, tap Register. It is now your customer." },
    { title: "Repeat 20 times", text: "Do 20 numbers in about 30 minutes, then start calling. Try 2–3 business types a day." },
    { title: "Call, then tap the result", text: "Call from Today's calls. After every call tap Interested, Call back, No answer or Not interested." },
    { title: "Let them register themselves", text: "Interested? Send your designs link on WhatsApp. When they fill the form from your link, they are saved under your name automatically." },
  ],
  hi: [
    { title: "Google Maps ऐप खोलें", text: "फ़ोन में Google Maps (लाल पिन वाला आइकन) खोलें। लोकेशन चालू रखें।" },
    { title: "ठीक यही शब्द लिखें", text: "ऊपर सर्च बार दबाएँ और बिज़नेस का प्रकार + अपना शहर लिखें। फिर Search दबाएँ।", say: "gym in Indore · sweet shop in Rewa · boutique near me" },
    { title: "लिस्ट खोलें", text: "नीचे का पैनल ऊपर खिसकाएँ, लिस्ट दिखेगी। किसी एक दुकान पर दबाएँ।" },
    { title: "Website बटन देखें", text: "“Website” बटन नहीं है = सबसे अच्छा क्लाइंट। पुरानी, ख़राब या सिर्फ़ Facebook वाली वेबसाइट = भी अच्छा क्लाइंट। नई अच्छी वेबसाइट = छोड़ दें।" },
    { title: "दुकान चालू है, ये देखें", text: "10 से ज़्यादा रिव्यू, नई फ़ोटो और खुलने का समय देखें। ऐसी दुकानों में ग्राहक और पैसा दोनों होते हैं।" },
    { title: "फ़ोन नंबर कॉपी करें", text: "फ़ोन नंबर को दबाकर रखें → Copy। दुकान का नाम और इलाका भी नोट करें।" },
    { title: "ZEP में रजिस्टर करें", text: "ZEP → ग्राहक रजिस्टर करें खोलें। नंबर पेस्ट करें, दुकान का नाम लिखें, रजिस्टर दबाएँ। अब ये आपका ग्राहक है।" },
    { title: "20 बार दोहराएँ", text: "लगभग 30 मिनट में 20 ग्राहक रजिस्टर करें, फिर कॉल शुरू करें। रोज़ 2–3 तरह के बिज़नेस आज़माएँ।" },
    { title: "कॉल करें, फिर नतीजा दबाएँ", text: "Today's calls से कॉल करें। हर कॉल के बाद Interested, Call back, No answer या Not interested दबाएँ।" },
    { title: "क्लाइंट ख़ुद रजिस्टर करें", text: "इंटरेस्टेड हैं? WhatsApp पर अपना डिज़ाइन लिंक भेजें। आपके लिंक से फ़ॉर्म भरते ही वो आपके नाम से अपने-आप सेव हो जाते हैं।" },
  ],
};

/** A simple working day for sales. */
export const DAILY_PLAN: Record<KitLang, { time: string; task: string }[]> = {
  en: [
    { time: "10:00 – 10:30", task: "Read announcements and tasks. Find and save 20 numbers on Google Maps." },
    { time: "11:00 – 1:00", task: "Call everyone on Today's calls. Tap the result after every call." },
    { time: "1:00 – 3:00", task: "Lunch. Shops are busy — send WhatsApp designs instead of calling." },
    { time: "3:00 – 6:00", task: "Call-backs and follow-ups. Fill the website request for clients who chose a design." },
    { time: "6:00 – 6:30", task: "Send payment links that are ready. Check your earnings." },
  ],
  hi: [
    { time: "10:00 – 10:30", task: "घोषणाएँ और टास्क पढ़ें। Google Maps से 20 नंबर ढूँढकर सेव करें।" },
    { time: "11:00 – 1:00", task: "Today's calls में सबको कॉल करें। हर कॉल के बाद नतीजा दबाएँ।" },
    { time: "1:00 – 3:00", task: "लंच। दुकानें व्यस्त होती हैं — कॉल की जगह WhatsApp पर डिज़ाइन भेजें।" },
    { time: "3:00 – 6:00", task: "कॉल-बैक और फ़ॉलो-अप। जिन्होंने डिज़ाइन चुना, उनकी वेबसाइट रिक्वेस्ट भरें।" },
    { time: "6:00 – 6:30", task: "तैयार पेमेंट लिंक भेजें। अपनी कमाई देखें।" },
  ],
};

/**
 * More businesses that need websites in tier-2/3 towns but have no design
 * category yet. Save them with type "Other"; any design can be adapted.
 */
export const MORE_BUSINESS_IDEAS: { en: string; hi: string; search: string }[] = [
  { en: "Dentists", hi: "डेंटिस्ट", search: "dental clinic" },
  { en: "Physiotherapy", hi: "फ़िज़ियोथेरेपी", search: "physiotherapy centre" },
  { en: "Opticals", hi: "चश्मे की दुकान", search: "optical shop" },
  { en: "Medical stores", hi: "मेडिकल स्टोर", search: "medical store" },
  { en: "Pathology labs", hi: "पैथोलॉजी लैब", search: "pathology lab" },
  { en: "CA & tax consultants", hi: "CA / टैक्स सलाहकार", search: "chartered accountant" },
  { en: "Lawyers & advocates", hi: "वकील", search: "advocate" },
  { en: "Driving schools", hi: "ड्राइविंग स्कूल", search: "driving school" },
  { en: "Computer institutes", hi: "कंप्यूटर इंस्टीट्यूट", search: "computer institute" },
  { en: "Play schools", hi: "प्ले स्कूल", search: "play school" },
  { en: "Tuition & library", hi: "ट्यूशन / लाइब्रेरी", search: "tuition classes" },
  { en: "PG & hostels", hi: "PG / हॉस्टल", search: "pg for boys" },
  { en: "Mobile repair", hi: "मोबाइल रिपेयर", search: "mobile repair shop" },
  { en: "Furniture shops", hi: "फ़र्नीचर", search: "furniture shop" },
  { en: "Tiles & sanitary", hi: "टाइल्स / सैनिटरी", search: "tiles showroom" },
  { en: "Solar installers", hi: "सोलर", search: "solar panel dealer" },
  { en: "Water purifier dealers", hi: "RO / वाटर प्यूरीफ़ायर", search: "ro water purifier dealer" },
  { en: "Tent house & DJ", hi: "टेंट हाउस / DJ", search: "tent house" },
  { en: "Printing press", hi: "प्रिंटिंग प्रेस", search: "printing press" },
  { en: "Packers & movers", hi: "पैकर्स एंड मूवर्स", search: "packers and movers" },
  { en: "Pest control", hi: "पेस्ट कंट्रोल", search: "pest control" },
  { en: "Travel agents", hi: "ट्रैवल एजेंट", search: "travel agency" },
  { en: "Car rentals", hi: "कार किराया", search: "car rental" },
  { en: "Dairy & milk", hi: "डेयरी", search: "dairy" },
  { en: "Yoga & dance classes", hi: "योग / डांस क्लास", search: "dance classes" },
  { en: "Pet shops & vets", hi: "पेट शॉप / पशु डॉक्टर", search: "pet clinic" },
];

/** The six steps a sales person can follow for each client with a project. */
export const CLIENT_TRACK: Record<KitLang, string>[] = [
  { en: "Request", hi: "रिक्वेस्ट" },
  { en: "Price & link", hi: "कीमत / लिंक" },
  { en: "Paid", hi: "पेमेंट" },
  { en: "Building", hi: "बन रही है" },
  { en: "Approved", hi: "पास" },
  { en: "Live", hi: "लाइव" },
];

/** Which CLIENT_TRACK step a project is on (0–5). */
export function clientTrackStep(projectStatus: string, paymentStage?: string | null): number {
  const byStatus: Record<string, number> = {
    draft: 0, submitted: 0, manager_review: 0, awaiting_assignment: 2, assigned: 3, in_progress: 3,
    revision_requested: 3, internal_review: 3, on_hold: 3, ready_for_delivery: 4, delivered: 5, completed: 5,
  };
  const byPayment = paymentStage === "link_pending" || paymentStage === "link_sent" || paymentStage === "awaiting_approval" ? 1
    : paymentStage === "booking_paid" || paymentStage === "part_paid" || paymentStage === "paid" || paymentStage === "fully_paid" ? 2 : 0;
  return Math.max(byStatus[projectStatus] ?? 0, byPayment);
}
