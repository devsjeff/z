import type { Role } from "@/lib/domain/roles";

/**
 * Plain-language guides: how a website moves through ZEP, and what each role
 * does every day and where. English and simple Hindi. Pure data, safe on the
 * public website: no commission, discount or payout amounts here.
 */

export type GuideLang = "en" | "hi";

type Both = Record<GuideLang, string>;

export interface FlowStep {
  who: Both;
  title: Both;
  text: Both;
}

/** A website from first call to launch. */
export const WORK_FLOW: FlowStep[] = [
  {
    who: { en: "Sales", hi: "सेल्स" },
    title: { en: "Find the business", hi: "बिज़नेस ढूँढना" },
    text: {
      en: "Sales searches Google Maps for local businesses (gyms, clinics, restaurants…) and calls them.",
      hi: "सेल्स टीम Google Maps पर लोकल बिज़नेस (जिम, क्लिनिक, रेस्टोरेंट…) ढूँढकर कॉल करती है।",
    },
  },
  {
    who: { en: "Sales", hi: "सेल्स" },
    title: { en: "Save the client", hi: "क्लाइंट सेव करना" },
    text: {
      en: "The name and number are saved in ZEP with the sales person's name, so the client is never lost.",
      hi: "नाम और नंबर ZEP में सेल्स वाले के नाम से सेव होते हैं, ताकि क्लाइंट कभी न छूटे।",
    },
  },
  {
    who: { en: "Client + Sales", hi: "क्लाइंट + सेल्स" },
    title: { en: "Pick a design", hi: "डिज़ाइन चुनना" },
    text: {
      en: "The client sees ready website designs on WhatsApp and picks one they like.",
      hi: "क्लाइंट WhatsApp पर तैयार वेबसाइट डिज़ाइन देखकर पसंद का चुनते हैं।",
    },
  },
  {
    who: { en: "Manager + Client", hi: "मैनेजर + क्लाइंट" },
    title: { en: "Fixed price", hi: "तय कीमत" },
    text: {
      en: "The manager confirms the package. Prices are fixed by ZEP. The client accepts the quote online.",
      hi: "मैनेजर पैकेज पक्का करते हैं। कीमत ZEP तय करता है। क्लाइंट ऑनलाइन कोटेशन स्वीकार करते हैं।",
    },
  },
  {
    who: { en: "Client", hi: "क्लाइंट" },
    title: { en: "Booking payment", hi: "बुकिंग पेमेंट" },
    text: {
      en: "The client pays about 30% through the secure ZEP payment link. Work starts only after the payment is confirmed.",
      hi: "क्लाइंट ZEP के सुरक्षित पेमेंट लिंक से लगभग 30% देते हैं। पेमेंट पक्का होने के बाद ही काम शुरू होता है।",
    },
  },
  {
    who: { en: "Manager + Developer", hi: "मैनेजर + डेवलपर" },
    title: { en: "Build", hi: "वेबसाइट बनाना" },
    text: {
      en: "The manager assigns a developer. The developer builds the website and shares a preview link.",
      hi: "मैनेजर डेवलपर को काम देते हैं। डेवलपर वेबसाइट बनाकर प्रीव्यू लिंक भेजते हैं।",
    },
  },
  {
    who: { en: "Client + Developer", hi: "क्लाइंट + डेवलपर" },
    title: { en: "Check and pay the rest", hi: "चेक करके बाक़ी पेमेंट" },
    text: {
      en: "The client checks the preview, asks for changes, and pays the balance through the secure link when happy.",
      hi: "क्लाइंट प्रीव्यू देखते हैं, बदलाव बताते हैं, और पसंद आने पर बाक़ी पेमेंट सुरक्षित लिंक से करते हैं।",
    },
  },
  {
    who: { en: "Developer + Founder", hi: "डेवलपर + फ़ाउंडर" },
    title: { en: "Go live", hi: "वेबसाइट लाइव" },
    text: {
      en: "The website goes live and is handed over. The founder checks money and approvals once a day.",
      hi: "वेबसाइट लाइव होकर सौंप दी जाती है। फ़ाउंडर दिन में एक बार पैसे और अप्रूवल देखते हैं।",
    },
  },
];

/** Promises to clients about payments (shown publicly). */
export const PAYMENT_PROMISES: Both[] = [
  {
    en: "Pay only through the ZEP payment link or the checkout on this website (Razorpay).",
    hi: "पेमेंट सिर्फ़ ZEP पेमेंट लिंक या इस वेबसाइट के चेकआउट (Razorpay) से करें।",
  },
  {
    en: "ZEP staff never ask you to pay to a personal UPI ID or bank account, and never ask for an OTP, PIN or card number.",
    hi: "ZEP का कोई भी व्यक्ति निजी UPI या बैंक खाते में पैसे नहीं माँगेगा, और कभी OTP, PIN या कार्ड नंबर नहीं पूछेगा।",
  },
  {
    en: "Every payment is confirmed by the payment provider and shows in your client account.",
    hi: "हर पेमेंट पेमेंट कंपनी से पक्का होता है और आपके क्लाइंट अकाउंट में दिखता है।",
  },
  {
    en: "If anyone asks you to pay another way, tell us on the Support page before paying.",
    hi: "अगर कोई और तरीक़े से पेमेंट माँगे, तो पेमेंट से पहले Support पेज पर हमें बताएँ।",
  },
];

export interface GuidePlace {
  /** Where in the dashboard (menu or tab name). */
  place: Both;
  /** What to do there. */
  what: Both;
  href: string;
}

export interface RoleGuide {
  role: Exclude<Role, "client"> | "client";
  name: Both;
  /** One line for the public website. */
  who: Both;
  /** The daily routine, in order. */
  day: Both[];
  /** Where to do what (in the app). */
  places: GuidePlace[];
  /** Rules that keep clients and money safe. */
  rules: Both[];
}

export const ROLE_GUIDES: RoleGuide[] = [
  {
    role: "sales",
    name: { en: "Sales", hi: "सेल्स" },
    who: {
      en: "Finds local businesses, calls them, shows designs and stays with the client until the website is booked.",
      hi: "लोकल बिज़नेस ढूँढते हैं, कॉल करते हैं, डिज़ाइन दिखाते हैं और बुकिंग तक क्लाइंट के साथ रहते हैं।",
    },
    day: [
      { en: "Open Home. Read announcements and tasks.", hi: "Home खोलें। घोषणाएँ और टास्क पढ़ें।" },
      { en: "Find 20 new customers on Google Maps and register them.", hi: "Google Maps पर 20 नए ग्राहक ढूँढें और रजिस्टर करें।" },
      { en: "Call everyone on Today's calls. After each call, tap what happened.", hi: "Today's calls में सबको कॉल करें। हर कॉल के बाद जो हुआ वो दबाएँ।" },
      { en: "Send designs on WhatsApp to interested clients.", hi: "इंटरेस्टेड क्लाइंट को WhatsApp पर डिज़ाइन भेजें।" },
      { en: "When they choose, fill the full request so the manager can prepare the price.", hi: "डिज़ाइन चुनने पर पूरी रिक्वेस्ट भरें ताकि मैनेजर कीमत तैयार करें।" },
    ],
    places: [
      { place: { en: "Register customer", hi: "ग्राहक रजिस्टर करें" }, what: { en: "Register a customer in 10 seconds.", hi: "10 सेकंड में ग्राहक रजिस्टर करें।" }, href: "/register" },
      { place: { en: "Find customer", hi: "ग्राहक ढूँढें" }, what: { en: "Opens Google Maps for any business type, plus call script and WhatsApp messages.", hi: "किसी भी बिज़नेस के लिए Google Maps खुलता है, साथ में कॉल स्क्रिप्ट और WhatsApp मैसेज।" }, href: "/find-clients" },
      { place: { en: "Calls", hi: "Calls (आज की कॉल)" }, what: { en: "Call or WhatsApp, then tap Interested / Call back / No answer.", hi: "कॉल या WhatsApp करें, फिर Interested / Call back / No answer दबाएँ।" }, href: "/calls" },
      { place: { en: "My customers", hi: "मेरे ग्राहक" }, what: { en: "Every customer you registered, with notes and history.", hi: "आपके सारे ग्राहक, नोट्स और हिस्ट्री के साथ।" }, href: "/leads?status=all&owner=me" },
      { place: { en: "Start a website order", hi: "वेबसाइट ऑर्डर शुरू करें" }, what: { en: "When the customer is ready: their details, design and pages.", hi: "ग्राहक तैयार हो तो: उनकी जानकारी, डिज़ाइन और पेज।" }, href: "/templates?startProject=1" },
      { place: { en: "Website designs", hi: "वेबसाइट डिज़ाइन" }, what: { en: "Share designs with your own link.", hi: "अपने लिंक के साथ डिज़ाइन शेयर करें।" }, href: "/templates" },
      { place: { en: "My earnings", hi: "मेरी कमाई" }, what: { en: "See what you earned and add your UPI ID.", hi: "अपनी कमाई देखें और UPI ID जोड़ें।" }, href: "/earnings" },
    ],
    rules: [
      { en: "Never take money yourself. Clients pay only through the ZEP link.", hi: "कभी ख़ुद पैसे न लें। क्लाइंट सिर्फ़ ZEP लिंक से पेमेंट करें।" },
      { en: "Never change the price. Prices are fixed by ZEP.", hi: "कीमत कभी न बदलें। कीमत ZEP तय करता है।" },
      { en: "Be polite. If they say no, thank them and tap Not interested.", hi: "शिष्ट रहें। मना करें तो धन्यवाद कहकर Not interested दबाएँ।" },
    ],
  },
  {
    role: "manager",
    name: { en: "Manager", hi: "मैनेजर" },
    who: {
      en: "Checks every request, confirms the price, assigns developers and keeps projects and the team moving.",
      hi: "हर रिक्वेस्ट चेक करते हैं, कीमत पक्की करते हैं, डेवलपर को काम देते हैं और टीम को आगे बढ़ाते हैं।",
    },
    day: [
      { en: "Do the daily check on Home, top to bottom.", hi: "Home पर डेली चेक ऊपर से नीचे करें।" },
      { en: "Give every new enquiry an owner.", hi: "हर नई इन्क्वायरी को किसी सेल्स वाले को दें।" },
      { en: "Check requests and send quotes for approval.", hi: "रिक्वेस्ट चेक करें और कोटेशन अप्रूवल के लिए भेजें।" },
      { en: "Assign paid projects to a developer with free capacity.", hi: "पेमेंट हुए प्रोजेक्ट को ख़ाली डेवलपर को दें।" },
      { en: "Review previews. Call anyone not active for 2+ days.", hi: "प्रीव्यू देखें। 2+ दिन से निष्क्रिय लोगों को कॉल करें।" },
    ],
    places: [
      { place: { en: "Home → daily check", hi: "Home → डेली चेक" }, what: { en: "Everything waiting for you, with one button each.", hi: "जो भी आपका इंतज़ार कर रहा है, हर एक का बटन।" }, href: "/dashboard" },
      { place: { en: "Enquiries", hi: "इन्क्वायरी" }, what: { en: "New clients without an owner.", hi: "बिना मालिक वाले नए क्लाइंट।" }, href: "/leads?status=new" },
      { place: { en: "Quotes", hi: "कोटेशन" }, what: { en: "Prepare from a fixed package, approve, send the link.", hi: "तय पैकेज से बनाएँ, अप्रूव करें, लिंक भेजें।" }, href: "/quotes" },
      { place: { en: "Projects", hi: "प्रोजेक्ट" }, what: { en: "Check requests, assign developers, review previews.", hi: "रिक्वेस्ट चेक, डेवलपर असाइन, प्रीव्यू रिव्यू।" }, href: "/projects" },
      { place: { en: "Who is active", hi: "कौन सक्रिय है" }, what: { en: "Staff quiet for 2+ days, with call buttons.", hi: "2+ दिन से निष्क्रिय स्टाफ़, कॉल बटन के साथ।" }, href: "/team/activity" },
      { place: { en: "Tasks & announcements", hi: "टास्क और घोषणाएँ" }, what: { en: "Give work to the team and tell everyone news.", hi: "टीम को काम दें और सबको ख़बर दें।" }, href: "/tasks" },
    ],
    rules: [
      { en: "Assign only after the booking payment is confirmed.", hi: "बुकिंग पेमेंट पक्का होने के बाद ही असाइन करें।" },
      { en: "Never mark anything as paid. Payments confirm themselves.", hi: "कभी भी कुछ ‘paid’ न करें। पेमेंट अपने-आप पक्का होता है।" },
    ],
  },
  {
    role: "developer",
    name: { en: "Developer", hi: "डेवलपर" },
    who: {
      en: "Builds the website from the brief, shares previews, makes changes and launches it.",
      hi: "ब्रीफ़ से वेबसाइट बनाते हैं, प्रीव्यू भेजते हैं, बदलाव करते हैं और लाइव करते हैं।",
    },
    day: [
      { en: "Open Work. Projects that need you are on top.", hi: "Work खोलें। जो प्रोजेक्ट आपका इंतज़ार कर रहे हैं वो ऊपर हैं।" },
      { en: "Read the brief and files before you start.", hi: "शुरू करने से पहले ब्रीफ़ और फ़ाइलें पढ़ें।" },
      { en: "Post a short update every working day.", hi: "हर काम के दिन छोटा अपडेट डालें।" },
      { en: "Share the preview link when it is ready.", hi: "तैयार होने पर प्रीव्यू लिंक डालें।" },
      { en: "Fix requested changes, then hand over after the final payment.", hi: "बताए बदलाव करें, फिर फ़ाइनल पेमेंट के बाद सौंपें।" },
    ],
    places: [
      { place: { en: "Work", hi: "Work (प्रोजेक्ट)" }, what: { en: "Your projects with the next step.", hi: "आपके प्रोजेक्ट और अगला कदम।" }, href: "/projects" },
      { place: { en: "Home → notes", hi: "Home → नोट्स" }, what: { en: "Your own to-do list.", hi: "आपकी अपनी टू-डू लिस्ट।" }, href: "/dashboard" },
      { place: { en: "My earnings", hi: "मेरी कमाई" }, what: { en: "Earnings per website and your UPI ID.", hi: "हर वेबसाइट की कमाई और आपकी UPI ID।" }, href: "/earnings" },
    ],
    rules: [
      { en: "Talk about money only with the manager, never with the client.", hi: "पैसों की बात सिर्फ़ मैनेजर से करें, क्लाइंट से नहीं।" },
      { en: "Never share client files outside ZEP.", hi: "क्लाइंट की फ़ाइलें ZEP के बाहर कभी न भेजें।" },
    ],
  },
  {
    role: "founder",
    name: { en: "Founder", hi: "फ़ाउंडर" },
    who: {
      en: "Owns the business: approves money, sets prices and rules, and checks the team once a day.",
      hi: "बिज़नेस के मालिक: पैसे अप्रूव करते हैं, कीमत और नियम तय करते हैं, और दिन में एक बार टीम देखते हैं।",
    },
    day: [
      { en: "Read the morning summary notification.", hi: "सुबह का सारांश नोटिफ़िकेशन पढ़ें।" },
      { en: "Do the 5-minute check on Home. Green rows need nothing.", hi: "Home पर 5 मिनट का चेक करें। हरी लाइनों पर कुछ नहीं करना।" },
      { en: "Approve payouts and refunds when listed.", hi: "पेआउट और रिफ़ंड दिखें तो अप्रूव करें।" },
      { en: "Glance at Sales today: who has not called anyone.", hi: "Sales today देखें: किसने आज कॉल नहीं की।" },
    ],
    places: [
      { place: { en: "Home → 5-minute check", hi: "Home → 5 मिनट का चेक" }, what: { en: "Money, projects, problems, team — in four rows.", hi: "पैसा, प्रोजेक्ट, समस्याएँ, टीम — चार लाइनों में।" }, href: "/dashboard" },
      { place: { en: "Staff payouts", hi: "स्टाफ़ पेआउट" }, what: { en: "Review and approve team payments.", hi: "टीम के पेमेंट देखें और अप्रूव करें।" }, href: "/payouts" },
      { place: { en: "Payment concerns", hi: "पेमेंट शिकायतें" }, what: { en: "Private reports from staff about payments.", hi: "पेमेंट के बारे में स्टाफ़ की निजी रिपोर्ट।" }, href: "/payments/concerns" },
      { place: { en: "Control panel", hi: "कंट्रोल पैनल" }, what: { en: "Prices, packages and settings.", hi: "कीमतें, पैकेज और सेटिंग्स।" }, href: "/control" },
    ],
    rules: [
      { en: "Bookings from approved quotes and final payments get their links automatically.", hi: "अप्रूव्ड कोटेशन की बुकिंग और फ़ाइनल पेमेंट के लिंक अपने-आप बनते हैं।" },
      { en: "Payments are marked paid only by the payment provider.", hi: "पेमेंट सिर्फ़ पेमेंट कंपनी से ‘paid’ होता है।" },
    ],
  },
  {
    role: "client",
    name: { en: "Client", hi: "क्लाइंट" },
    who: {
      en: "Chooses a design, pays through the secure link, checks the preview and gets the website.",
      hi: "डिज़ाइन चुनते हैं, सुरक्षित लिंक से पेमेंट करते हैं, प्रीव्यू देखते हैं और वेबसाइट पाते हैं।",
    },
    day: [
      { en: "Open your client account to see where your website is.", hi: "अपना क्लाइंट अकाउंट खोलकर देखें कि वेबसाइट कहाँ तक पहुँची।" },
      { en: "Pay only through the ZEP payment link.", hi: "पेमेंट सिर्फ़ ZEP पेमेंट लिंक से करें।" },
      { en: "Check the preview and tell us your changes.", hi: "प्रीव्यू देखें और अपने बदलाव बताएँ।" },
    ],
    places: [
      { place: { en: "Client account", hi: "क्लाइंट अकाउंट" }, what: { en: "Status, preview and payment links.", hi: "स्टेटस, प्रीव्यू और पेमेंट लिंक।" }, href: "/portal" },
      { place: { en: "Support", hi: "सपोर्ट" }, what: { en: "Ask a question or report a problem.", hi: "सवाल पूछें या समस्या बताएँ।" }, href: "/support-centre" },
    ],
    rules: [{ en: "Never pay to a personal account.", hi: "किसी निजी खाते में पेमेंट न करें।" }],
  },
];

export function guideFor(role: Role): RoleGuide | undefined {
  return ROLE_GUIDES.find((g) => g.role === role);
}

/** Tips for calling Indian local businesses (public and in-app). */
export const CALL_TIPS: Both[] = [
  { en: "Call between 11 am – 1 pm or 3 – 6 pm, when shops are less busy.", hi: "सुबह 11–1 या दोपहर 3–6 के बीच कॉल करें, जब दुकानें कम व्यस्त हों।" },
  { en: "Speak in the client's language — Hindi, English or local.", hi: "क्लाइंट की भाषा में बात करें — हिंदी, अंग्रेज़ी या लोकल भाषा।" },
  { en: "Keep it short: who you are, why a website helps, send designs.", hi: "छोटा रखें: आप कौन हैं, वेबसाइट क्यों ज़रूरी है, डिज़ाइन भेजें।" },
  { en: "Promise only what is in the package.", hi: "सिर्फ़ वही वादा करें जो पैकेज में है।" },
];
