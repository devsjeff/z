import type { KitLang } from "@/lib/domain/sales-kit";

/**
 * Sales training: how many calls make a good day, what the business owner
 * gains, how to talk (honest worry + real hope), objections and payment
 * safety. English and simple Hindi. Internal: shown only inside the app.
 */

type Both = Record<KitLang, string>;

export type CallLevel = "low" | "average" | "good" | "best";

/** Calls in one day → how the day went. Below 30 is too few; 80–100 is the best. */
export function callLevel(calls: number): CallLevel {
  if (calls >= 80) return "best";
  if (calls >= 60) return "good";
  if (calls >= 30) return "average";
  return "low";
}

export const CALL_LEVELS: { level: CallLevel; range: string; label: Both; tone: "red" | "amber" | "blue" | "green" }[] = [
  { level: "low", range: "0 – 29", label: { en: "Too few — you will not close sales", hi: "बहुत कम — इससे सेल नहीं होगी" }, tone: "red" },
  { level: "average", range: "30 – 59", label: { en: "Average — keep going", hi: "ठीक-ठाक — और कॉल करें" }, tone: "amber" },
  { level: "good", range: "60 – 79", label: { en: "Good day", hi: "अच्छा दिन" }, tone: "blue" },
  { level: "best", range: "80 – 100+", label: { en: "Best — this is how top sellers work", hi: "सबसे बढ़िया — टॉप सेलर ऐसे ही काम करते हैं" }, tone: "green" },
];

/** Daily goal used in reminders and the call counter. */
export const DAILY_CALL_GOAL = 80;

/** What usually happens out of 100 calls. Honest numbers so nobody loses heart. */
export const FUNNEL: { count: number; label: Both }[] = [
  { count: 100, label: { en: "numbers called", hi: "नंबरों पर कॉल" } },
  { count: 40, label: { en: "pick up and listen", hi: "फ़ोन उठाकर सुनते हैं" } },
  { count: 15, label: { en: "say “send me designs”", hi: "कहते हैं “डिज़ाइन भेजो”" } },
  { count: 5, label: { en: "choose a design and ask the price", hi: "डिज़ाइन चुनकर कीमत पूछते हैं" } },
  { count: 2, label: { en: "pay the booking (2–3 is normal)", hi: "बुकिंग पेमेंट करते हैं (2–3 सामान्य है)" } },
];

export const FUNNEL_NOTE: Both = {
  en: "Only 2–3 out of 100 say yes. That is normal in every sales job. 97 “no” answers are part of the work — each one brings you closer to the next “yes”.",
  hi: "100 में से सिर्फ़ 2–3 हाँ कहते हैं। हर सेल्स के काम में ऐसा ही होता है। 97 “ना” भी काम का हिस्सा हैं — हर “ना” अगली “हाँ” के क़रीब ले जाती है।",
};

/** What the business owner gets — say these in simple words. */
export const BENEFITS: { title: Both; say: Both }[] = [
  { title: { en: "Customers find you on Google", hi: "ग्राहक आपको Google पर ढूँढ पाएँगे" }, say: { en: "When people search “sweet shop near me”, your shop shows with photos, timings and a call button.", hi: "जब लोग “पास की मिठाई की दुकान” खोजेंगे, आपकी दुकान फ़ोटो, समय और कॉल बटन के साथ दिखेगी।" } },
  { title: { en: "More trust, more calls", hi: "ज़्यादा भरोसा, ज़्यादा कॉल" }, say: { en: "A proper website makes a small shop look as trusted as a big brand.", hi: "अच्छी वेबसाइट से छोटी दुकान भी बड़े ब्रांड जैसी भरोसेमंद लगती है।" } },
  { title: { en: "Open 24 hours", hi: "24 घंटे खुली दुकान" }, say: { en: "Even when your shop is closed, the website shows your products and takes enquiries.", hi: "दुकान बंद हो तब भी वेबसाइट आपके प्रोडक्ट दिखाती है और पूछताछ लेती है।" } },
  { title: { en: "WhatsApp button", hi: "WhatsApp बटन" }, say: { en: "Customers tap once and message you directly — no need to save your number.", hi: "ग्राहक एक बटन दबाकर सीधे WhatsApp करते हैं — नंबर सेव करने की ज़रूरत नहीं।" } },
  { title: { en: "Show prices, menu and offers", hi: "कीमत, मेन्यू और ऑफ़र दिखाएँ" }, say: { en: "Put your menu, rates or festival offers online and change them any time.", hi: "मेन्यू, रेट या त्योहार के ऑफ़र ऑनलाइन डालें और कभी भी बदलें।" } },
  { title: { en: "Cheaper than a newspaper ad", hi: "अख़बार के विज्ञापन से सस्ता" }, say: { en: "One payment and the website works every day of the year, unlike an ad that lasts one day.", hi: "एक बार का ख़र्च और वेबसाइट साल भर रोज़ काम करती है, विज्ञापन तो एक दिन चलता है।" } },
  { title: { en: "Easy to share", hi: "शेयर करना आसान" }, say: { en: "Send one link instead of many photos — in WhatsApp groups, on visiting cards and on the shop board.", hi: "कई फ़ोटो की जगह एक लिंक भेजें — WhatsApp ग्रुप, विज़िटिंग कार्ड और दुकान के बोर्ड पर।" } },
  { title: { en: "Ready in days, checked by you", hi: "कुछ दिनों में तैयार, आप ख़ुद देखें" }, say: { en: "You see a preview first. You pay the rest only after you like it.", hi: "पहले आप प्रीव्यू देखते हैं। पसंद आने के बाद ही बाक़ी पेमेंट।" } },
];

/** How a good call goes, with honest worry ("what you lose today") and real hope. */
export const TALK_FLOW: { step: Both; goal: Both; say: Both }[] = [
  { step: { en: "1. Greet and ask for 1 minute", hi: "1. नमस्ते और 1 मिनट माँगें" }, goal: { en: "Be polite. Respect their time.", hi: "शिष्ट रहें। उनके समय की इज़्ज़त करें।" }, say: { en: "Namaste, am I speaking with the owner? I'm {me} from ZEP. Can I take one minute of your time?", hi: "नमस्ते, क्या मालिक से बात हो रही है? मैं ZEP से {me} बोल रहा/रही हूँ। एक मिनट मिलेगा?" } },
  { step: { en: "2. Ask, then listen", hi: "2. पूछें, फिर सुनें" }, goal: { en: "Let them talk about their business.", hi: "उन्हें अपने बिज़नेस के बारे में बोलने दें।" }, say: { en: "How do new customers find you now? Do people ask you for your location or photos on WhatsApp?", hi: "अभी नए ग्राहक आपको कैसे ढूँढते हैं? क्या लोग WhatsApp पर लोकेशन या फ़ोटो माँगते हैं?" } },
  { step: { en: "3. Show what they are losing (honestly)", hi: "3. ईमानदारी से बताएँ क्या छूट रहा है" }, goal: { en: "A real worry, never a lie.", hi: "सच्ची चिंता, कभी झूठ नहीं।" }, say: { en: "Today many people search on Google before they go to any shop. If they don't see you, they go to the shop that shows up — maybe your neighbour.", hi: "आज ज़्यादातर लोग दुकान जाने से पहले Google पर खोजते हैं। आप नहीं दिखे तो वो जो दिखता है वहाँ चले जाते हैं — शायद आपके पड़ोसी के पास।" } },
  { step: { en: "4. Give hope", hi: "4. उम्मीद दिखाएँ" }, goal: { en: "Help them picture a better business.", hi: "उन्हें बेहतर बिज़नेस की तस्वीर दिखाएँ।" }, say: { en: "Imagine a customer finds your shop at night, sees your photos and rates, and messages you on WhatsApp in the morning.", hi: "सोचिए, रात को कोई ग्राहक आपकी दुकान ढूँढता है, फ़ोटो और रेट देखता है, और सुबह WhatsApp कर देता है।" } },
  { step: { en: "5. Show designs", hi: "5. डिज़ाइन दिखाएँ" }, goal: { en: "Seeing is believing.", hi: "देखकर भरोसा होता है।" }, say: { en: "Let me send you 3 designs made for shops like yours on WhatsApp. It takes one minute to see.", hi: "आप जैसी दुकानों के लिए बने 3 डिज़ाइन WhatsApp पर भेज रहा/रही हूँ। देखने में एक मिनट लगेगा।" } },
  { step: { en: "6. Say the price simply", hi: "6. कीमत सीधे बताएँ" }, goal: { en: "Fixed price. No discount talk.", hi: "तय कीमत। छूट की बात नहीं।" }, say: { en: "Websites start from {from}. You pay only a small booking first; the rest after you see and like the preview.", hi: "वेबसाइट {from} से शुरू है। पहले सिर्फ़ छोटी बुकिंग; बाक़ी प्रीव्यू पसंद आने के बाद।" } },
  { step: { en: "7. Ask for a small yes", hi: "7. छोटी-सी हाँ माँगें" }, goal: { en: "Close with the next step, not a big decision.", hi: "बड़ा फ़ैसला नहीं, बस अगला कदम।" }, say: { en: "Which of the 3 designs do you like? I'll note your details and ZEP will send you the price link.", hi: "3 में से कौन सा डिज़ाइन पसंद आया? मैं आपकी जानकारी लिख लेता/लेती हूँ, ZEP आपको कीमत का लिंक भेजेगा।" } },
  { step: { en: "8. Fix the next call", hi: "8. अगली कॉल तय करें" }, goal: { en: "Never end without a time.", hi: "बिना समय तय किए बात ख़त्म न करें।" }, say: { en: "Shall I call you tomorrow at 4 pm after you see the designs?", hi: "डिज़ाइन देखने के बाद क्या कल शाम 4 बजे कॉल करूँ?" } },
];

export const MORE_OBJECTIONS: { they: Both; you: Both }[] = [
  { they: { en: "“No budget right now.”", hi: "“अभी बजट नहीं है।”" }, you: { en: "Start with the basic website — it costs less than one month of a small newspaper ad.", hi: "बेसिक वेबसाइट से शुरू करें — ये अख़बार के एक महीने के छोटे विज्ञापन से भी कम है।" } },
  { they: { en: "“I'll think about it.”", hi: "“सोचकर बताता हूँ।”" }, you: { en: "Of course. I'll send the designs now and call tomorrow at a time you choose.", hi: "ज़रूर। डिज़ाइन अभी भेज देता/देती हूँ, आप जो समय बताएँ कल उसी समय कॉल करूँगा/करूँगी।" } },
  { they: { en: "“Everyone already knows my shop.”", hi: "“सब मेरी दुकान जानते हैं।”" }, you: { en: "Your regulars do. A website brings the new families who moved to town and search on Google.", hi: "पुराने ग्राहक जानते हैं। वेबसाइट उन नए परिवारों को लाती है जो शहर में आए हैं और Google पर खोजते हैं।" } },
  { they: { en: "“My nephew will make it for free.”", hi: "“मेरा भतीजा फ़्री में बना देगा।”" }, you: { en: "That's great. If you want a ready professional design with support after launch, we are here.", hi: "बहुत अच्छा। अगर आपको तैयार प्रोफ़ेशनल डिज़ाइन और बाद में सपोर्ट चाहिए, तो हम हैं।" } },
  { they: { en: "“Is paying online safe?”", hi: "“ऑनलाइन पेमेंट सुरक्षित है?”" }, you: { en: "Yes — you pay only on ZEP's own secure page (Razorpay) and get a receipt. Never to me or any personal QR.", hi: "हाँ — आप सिर्फ़ ZEP के अपने सुरक्षित पेज (Razorpay) पर पेमेंट करते हैं और रसीद मिलती है। मुझे या किसी निजी QR पर कभी नहीं।" } },
  { they: { en: "“What if I don't like it?”", hi: "“पसंद नहीं आई तो?”" }, you: { en: "You see a preview and ask for changes. The final payment comes only after you approve it.", hi: "आप प्रीव्यू देखकर बदलाव बताते हैं। फ़ाइनल पेमेंट आपके पसंद करने के बाद ही।" } },
  { they: { en: "“Will I come first on Google?”", hi: "“क्या Google पर सबसे ऊपर आऊँगा?”" }, you: { en: "Nobody can promise the top spot. A good website with your Google listing helps people find and trust you.", hi: "सबसे ऊपर आने का वादा कोई नहीं कर सकता। अच्छी वेबसाइट और Google लिस्टिंग से लोग आपको ढूँढते और भरोसा करते हैं।" } },
];

/** The payment rule sales must say to every client. */
export const PAYMENT_TALK: Both[] = [
  { en: "Pay only on the ZEP payment page or the ZEP website. You will see “ZEP Tech Solution” there.", hi: "पेमेंट सिर्फ़ ZEP के पेमेंट पेज या ZEP वेबसाइट पर करें। वहाँ “ZEP Tech Solution” लिखा दिखेगा।" },
  { en: "I will never ask you to pay me, my UPI ID or any QR code.", hi: "मैं कभी अपने नाम, अपनी UPI ID या किसी QR कोड पर पेमेंट नहीं माँगूँगा/माँगूँगी।" },
  { en: "You get a receipt, and the payment shows in your ZEP account.", hi: "आपको रसीद मिलती है, और पेमेंट आपके ZEP अकाउंट में दिखता है।" },
];

export const DO_DONT: { do: Both[]; dont: Both[] } = {
  do: [
    { en: "Smile while you talk — it can be heard.", hi: "बात करते समय मुस्कुराएँ — फ़ोन पर भी पता चलता है।" },
    { en: "Use the client's name and their business name.", hi: "क्लाइंट और उनकी दुकान का नाम लेकर बात करें।" },
    { en: "Tap the result after every call, the same minute.", hi: "हर कॉल के बाद उसी मिनट नतीजा दबाएँ।" },
    { en: "Send designs on the same day they show interest.", hi: "जिस दिन रुचि दिखाएँ, उसी दिन डिज़ाइन भेजें।" },
  ],
  dont: [
    { en: "Never take cash, UPI or a QR payment yourself.", hi: "कभी ख़ुद नकद, UPI या QR से पैसे न लें।" },
    { en: "Never promise a discount, a top Google rank or extra free pages.", hi: "कभी छूट, Google पर सबसे ऊपर या फ़्री पेज का वादा न करें।" },
    { en: "Never argue. A polite “no” today can be a “yes” next month.", hi: "कभी बहस न करें। आज की शिष्ट “ना” अगले महीने “हाँ” बन सकती है।" },
    { en: "Never call before 10 am or after 8 pm.", hi: "सुबह 10 से पहले या रात 8 के बाद कॉल न करें।" },
  ],
};
