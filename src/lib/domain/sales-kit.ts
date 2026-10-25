import type { BusinessCategory } from "@/lib/domain/page-templates";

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
    { title: "Save the number here", text: "Copy the business name and phone number into “Save a number”. Paste many at once if you like." },
    { title: "Call or WhatsApp", text: "Call when they are less busy (late morning or afternoon). Use the script below." },
    { title: "Tap what happened", text: "After every call, tap Interested, Call back, No answer or Not interested. The app reminds you when to call again." },
  ],
  hi: [
    { title: "Google Maps पर खोजें", text: "बिज़नेस और अपना शहर लिखें, जैसे “gym in Indore”। नीचे के बटन इस्तेमाल करें।" },
    { title: "सही दुकानें चुनें", text: "जिनकी वेबसाइट नहीं है, पुरानी है, या फ़ोटो कम हैं — उन्हें चुनें। अच्छे रिव्यू का मतलब है वे ग्राहकों का ध्यान रखते हैं।" },
    { title: "नंबर यहाँ सेव करें", text: "बिज़नेस का नाम और फ़ोन नंबर “नंबर सेव करें” में डालें। चाहें तो कई नंबर एक साथ पेस्ट करें।" },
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
    { step: "Close", say: "If you like one, I'll help you fill the details. You pay ZEP directly through a secure link — 30% first, the rest after you approve the preview." },
  ],
  hi: [
    { step: "नमस्ते", say: "नमस्ते, क्या मैं {business} के मालिक से बात कर रहा/रही हूँ? मैं ZEP Tech Solution से {me} बोल रहा/रही हूँ।" },
    { step: "पूछें", say: "क्या ग्राहक आपको Google पर ढूँढ पाते हैं? क्या अभी आपकी वेबसाइट है?" },
    { step: "समझाएँ", say: "हम आप जैसे बिज़नेस के लिए आसान, मोबाइल पर चलने वाली वेबसाइट बनाते हैं — आपकी फ़ोटो, समय और WhatsApp बटन के साथ। वेबसाइट {from} से शुरू होती है।" },
    { step: "ऑफ़र", say: "क्या मैं आपको WhatsApp पर कुछ सैंपल डिज़ाइन भेजूँ? एक मिनट में देख लेंगे।" },
    { step: "बात पक्की", say: "कोई पसंद आए तो मैं जानकारी भरने में मदद करूँगा/करूँगी। पेमेंट आप सीधे ZEP को सुरक्षित लिंक से करेंगे — पहले 30%, बाक़ी प्रीव्यू पसंद आने के बाद।" },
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
export function whatsappMessage(kind: MessageKind, v: { name?: string; me?: string; link?: string | null }): string {
  const hi = v.name ? `Namaste ${v.name} ji,` : "Namaste,";
  const me = v.me ? `${v.me} from ZEP Tech Solution` : "ZEP Tech Solution";
  const link = v.link ? `\n${v.link}` : "";
  switch (kind) {
    case "intro":
      return `${hi}\nI'm ${me}. We make mobile-friendly websites for local businesses so customers find you on Google. Can I send you some sample designs?\n\nमैं ZEP Tech Solution से हूँ। हम लोकल बिज़नेस के लिए वेबसाइट बनाते हैं ताकि ग्राहक आपको Google पर ढूँढ सकें। क्या मैं कुछ सैंपल डिज़ाइन भेजूँ?`;
    case "designs":
      return `${hi}\nHere are our website designs. Choose one you like and send me its name:${link}\n\nये हमारे वेबसाइट डिज़ाइन हैं। जो पसंद आए उसका नाम भेजें।`;
    case "followup":
      return `${hi}\nJust checking — did you get time to see the website designs? Happy to answer any question.\n\nक्या आपने वेबसाइट डिज़ाइन देखे? कोई सवाल हो तो पूछिए।`;
    case "payment":
      return `${hi}\nYour website work starts after the booking payment. Please pay only through the secure ZEP payment link you received — never to a personal account.\n\nबुकिंग पेमेंट के बाद आपकी वेबसाइट का काम शुरू होगा। कृपया सिर्फ़ ZEP के सुरक्षित पेमेंट लिंक से पेमेंट करें — किसी निजी खाते में नहीं।`;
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
