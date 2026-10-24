/**
 * Careers page text in English and simple Hindi. Every section switches
 * language together. Business rules here must match the written terms —
 * no guaranteed income, no invented payment dates or package features.
 */

export type Lang = "en" | "hi";

export function isLang(v: unknown): v is Lang {
  return v === "en" || v === "hi";
}

interface Highlight {
  title: string;
  text: string;
}

interface RoleCopy {
  title: string;
  model: string;
  badge: string;
  disclosure: string;
  summary: string;
  responsibilitiesTitle: string;
  responsibilities: string[];
  workflowTitle: string;
  workflow: string[];
  workflowNote: string;
  payTitle: string;
  pay: string[];
  expectTitle: string;
  expectations: string[];
  highlightsTitle: string;
  highlights: Highlight[];
  apply: string;
}

export interface CareersCopy {
  switchTo: string;
  hero: { eyebrow: string; title: string; highlight: string; text: string; earningTitle: string; earningExample: string };
  compare: { title: string; salesPay: string; devPay: string; salesLine: string; devLine: string; read: string };
  sales: RoleCopy;
  dev: RoleCopy & { techTitle: string; tech: string[] };
  packages: { title: string; intro: string; items: { slug: string; label: string; upTo?: boolean }[]; note: string; upTo: string; startingAt: string };
  process: { title: string; intro: string; steps: string[]; separate: string; teams: { sales: string; dev: string; payments: string } };
  next: { title: string; items: string[] };
  feedback: { title: string; intro: string; items: string[]; note: string };
  faq: { title: string; items: { q: string; a: string }[]; refundLink: string };
  apply: { eyebrow: string; title: string; text: string; required: string; privacy: string };
  form: FormCopy;
}

export interface FormCopy {
  chooseRole: string;
  salesRole: string;
  salesRoleHint: string;
  devRole: string;
  devRoleHint: string;
  aboutRole: string;
  salesAbout: string;
  devAbout: string;
  fullName: string;
  email: string;
  phone: string;
  phoneHint: string;
  city: string;
  cityHint: string;
  education: string;
  educationHint: string;
  age: string;
  gender: string;
  genderOptions: { value: string; label: string }[];
  resume: string;
  experience: string;
  experienceHint: string;
  consent: string;
  privacy: string;
  submit: string;
  sending: string;
  createdTitle: string;
  createdText: string;
  duplicateTitle: string;
  duplicateText: string;
  memberTitle: string;
  memberText: string;
  reference: string;
  signIn: string;
  resetPassword: string;
  optional: string;
}

const en: CareersCopy = {
  switchTo: "हिंदी में पढ़ें",
  hero: {
    eyebrow: "Careers at ZEP Tech Solution",
    title: "Work from anywhere.",
    highlight: "Help local businesses go online.",
    text: "We make websites for gyms, spas, salons, restaurants, cafes and other local businesses. We are looking for Sales Executives and Web Developers who want to work remotely, project by project.",
    earningTitle: "Performance-based earning potential",
    earningExample: "Commission can reach ₹60,000 or more in a month on higher-value sales. Example: if two eligible ₹1,00,000 projects are fully paid in the same month, your 30% share is ₹30,000 per project—₹60,000 combined, before taxes or adjustments. Illustration only; actual project values and confirmed payments vary.",
  },
  compare: {
    title: "Two roles, two ways of earning",
    salesPay: "Commission-based",
    devPay: "Fixed payment per website",
    salesLine: "30% commission on eligible client payments. Example: two fully paid ₹1 lakh projects in the same month = ₹60,000 before taxes or adjustments; actual results vary.",
    devLine: "A fixed amount for each website, agreed with you before you accept the project.",
    read: "Read the full role",
  },
  sales: {
    title: "Sales Executive",
    model: "Remote · Project-based · Commission-based",
    badge: "Commission-based",
    disclosure: "Performance-based commission: earn 30% of eligible client payments ZEP receives, under your written terms. Larger confirmed projects can mean higher commission.",
    summary: "Find local businesses that need a website, explain ZEP's services, and help interested owners become approved, paying clients.",
    responsibilitiesTitle: "What you will do",
    responsibilities: [
      "Find potential clients from company-provided leads and your own leads.",
      "Contact gym, spa, salon, restaurant and cafe owners and other local businesses.",
      "Use your own mobile number and internet at the start.",
      "Introduce ZEP Tech Solution and explain our website services.",
      "Understand what website the client needs and what they already have online.",
      "Share sample designs, packages and the company portfolio.",
      "Coordinate quotations, follow-ups and client communication.",
      "Help interested businesses become approved, paying clients.",
      "Keep lead records correct and update the sales dashboard.",
      "Coordinate with the company after a client confirms the project.",
    ],
    workflowTitle: "How a sale moves forward",
    workflow: [
      "Lead generation",
      "Cold calling",
      "Requirement collection",
      "Sample designs",
      "Quotation",
      "Client approval",
      "30% advance payment",
      "Payment verification",
      "Developer assignment",
      "Project follow-up",
      "Final payment",
      "Website handover",
    ],
    workflowNote: "A project moves to the next step only after the required approval and payment verification.",
    payTitle: "How sales pay works",
    pay: [
      "30% commission on eligible client payments, subject to your written commission terms.",
      "Example only: two eligible ₹1,00,000 projects fully paid in the same month = ₹30,000 per project, ₹60,000 combined before taxes or adjustments.",
      "The client always pays ZEP Tech Solution directly.",
      "Never collect a client's money into your personal account or UPI.",
      "Your commission is added to your earnings as soon as the client payment is confirmed. Transfers follow a 7-day refund hold and approval; the standard schedule is monthly. Daily automatic payout is available only when the founder enables it.",
    ],
    expectTitle: "Who should apply",
    expectations: [
      "You can talk comfortably in Hindi and basic English.",
      "You can speak politely and professionally with business owners.",
      "You are ready to make calls, follow up and handle a “no”.",
      "You keep your leads and conversations organised.",
      "You are interested in sales and building customer relationships.",
    ],
    highlightsTitle: "The role at a glance",
    highlights: [
      { title: "Company introduction", text: "Websites for Indian businesses." },
      { title: "Target businesses", text: "Gym, spa, salon, restaurant, cafe." },
      { title: "Lead generation", text: "Company leads + your own leads." },
      { title: "Cold calling", text: "Contact business owners." },
      { title: "Client requirements", text: "Understand their website needs." },
      { title: "Website packages", text: "₹4k, ₹5k, ₹9k, up to ₹16k." },
      { title: "Sample designs", text: "Show our website portfolio." },
      { title: "Client follow-up", text: "Track interested customers." },
      { title: "Deal closing", text: "Get the client's approval." },
      { title: "Advance payment", text: "Client pays a 30% advance." },
      { title: "Commission model", text: "Proposed 30% sales share." },
      { title: "Payment confirmation", text: "Client pays ZEP directly." },
      { title: "Remote working", text: "Work from anywhere." },
      { title: "No fixed salary", text: "Project-based earning." },
      { title: "Client communication", text: "Polite, professional behaviour." },
    ],
    apply: "Apply for Sales Executive",
  },
  dev: {
    title: "Web Developer",
    model: "Remote · Project-based · Fixed payment per website",
    badge: "Fixed payment per website",
    disclosure: "This is not a fixed monthly salary job. How many projects you get depends on client demand. Each website has a fixed payment agreed before you accept it.",
    summary: "Build websites for gyms, spas, salons, restaurants, cafes and other businesses — from templates or custom — and hand them over tested and working.",
    responsibilitiesTitle: "What you will do",
    responsibilities: [
      "Understand the project requirements before you start.",
      "Build websites for gyms, spas, salons, restaurants, cafes and other businesses.",
      "Customise our templates or build custom websites for the agreed scope.",
      "Use HTML, CSS, JavaScript, React or Next.js, depending on the project.",
      "Make layouts work on mobile, tablet and desktop.",
      "Build the agreed features and test forms, buttons, menus and links.",
      "Keep code readable and keep client files and passwords safe.",
      "Share progress updates and tell the team about problems early.",
      "Submit a preview for review.",
      "Make up to three agreed rounds of changes within the original scope.",
      "Fix defects in your work according to the agreed quality-support terms.",
      "Finish testing and hand over the final website and the agreed access details.",
    ],
    workflowTitle: "How a website project moves forward",
    workflow: [
      "Project assignment",
      "Requirement review",
      "Scope confirmation",
      "Payment and deadline agreement",
      "Development",
      "Progress updates",
      "Preview submission",
      "Client feedback",
      "Revisions",
      "Quality testing",
      "Final payment verification",
      "Website handover",
    ],
    workflowNote: "Before you start building, you will know the agreed deliverables, your payment amount, the deadline and how many revisions are included.",
    payTitle: "How developer pay works",
    pay: [
      "A fixed payment for each website, agreed before you accept the project.",
      "The amount and when each part is paid are written down for every project.",
      "Payment is released according to the written project payment terms.",
      "No guaranteed number of projects and no fixed monthly income.",
    ],
    expectTitle: "Who should apply",
    expectations: [
      "Beginners with practical projects and experienced developers are both welcome.",
      "You can explain your past work and show your skills.",
      "Projects are given based on their complexity and the skills needed.",
      "You communicate clearly, respect deadlines and test your own work.",
    ],
    highlightsTitle: "The role at a glance",
    highlights: [
      { title: "Project assignment", text: "The company assigns projects with requirements." },
      { title: "Understand requirements", text: "Read client needs, clear doubts." },
      { title: "Responsive design", text: "Works on mobile, tablet and desktop." },
      { title: "Clean code", text: "Readable, structured, tested." },
      { title: "Progress updates", text: "Share status and blockers on time." },
      { title: "Preview submission", text: "Share finished work for review." },
      { title: "Client revisions", text: "Up to 3 rounds, within the agreed scope." },
      { title: "Quality testing", text: "Test links, forms and features." },
      { title: "Final handover", text: "Deliver the website and agreed access." },
      { title: "Fixed payment", text: "Agreed amount per completed website." },
      { title: "All levels welcome", text: "Beginners and experienced developers." },
      { title: "Deadline set first", text: "Agreed before each project starts." },
      { title: "Data security", text: "Handle client files and passwords safely." },
      { title: "Scope control", text: "No extra work without approval." },
      { title: "Team collaboration", text: "Work with the manager and other teams." },
      { title: "Your growth", text: "Gain real project experience." },
    ],
    apply: "Apply for Web Developer",
    techTitle: "Technologies (depending on the project)",
    tech: ["HTML", "CSS", "JavaScript", "React", "Next.js", "Responsive design", "Git"],
  },
  packages: {
    title: "Website packages you will talk about",
    intro: "Current starting prices for clients:",
    items: [
      { slug: "basic-html", label: "Basic Website" },
      { slug: "website-hosting", label: "Hosting-Included Package" },
      { slug: "nextjs-seo", label: "Mid-Level Website" },
      { slug: "premium-custom", label: "Premium Custom Website", upTo: true },
    ],
    note: "The exact pages, features, hosting conditions, domain charges and delivery time are confirmed in each client's written quotation.",
    upTo: "Up to",
    startingAt: "Starting at",
  },
  process: {
    title: "How ZEP Tech Solution works",
    intro: "Every project follows the same 10 steps:",
    steps: [
      "Sales finds and contacts a potential client.",
      "Sales collects the client's requirements.",
      "The company prepares a quotation and confirms the scope.",
      "The client approves the quotation and pays the required 30% advance.",
      "The company verifies the payment.",
      "A suitable developer is assigned and the deadline is agreed.",
      "The developer builds the website and submits a preview.",
      "The agreed revisions and quality check are completed.",
      "The remaining client payment is verified before the final handover.",
      "The company hands over the website and processes team payments as per the written terms.",
    ],
    separate: "Sales, development and payments are separate jobs. Sales does not build websites or collect money; developers do not handle client payments; the company receives and verifies every payment.",
    teams: { sales: "Sales", dev: "Development", payments: "Payments (company only)" },
  },
  next: {
    title: "What Happens Next?",
    items: [
      "Our first meeting is only an introduction to the company and how we work. It is not the full training and not final onboarding.",
      "A separate follow-up meeting will cover practical sales methods, calling scripts, handling objections, client communication, the developer workflow, quality standards and how payments work.",
      "You will be invited to try your dashboard and tell us what you think.",
      "Please report anything confusing, missing buttons, unclear payment statuses, workflow problems, and ideas that would help.",
      "Final onboarding details and working expectations will be confirmed with you separately.",
    ],
  },
  feedback: {
    title: "Your dashboard feedback",
    intro: "When you try the dashboard, please check these points. After you join, send your answers from Help → Dashboard feedback.",
    items: [
      "Is the next action clear?",
      "Are client and project details easy to find?",
      "Is the payment status easy to understand?",
      "Can you see the current stage of each project?",
      "Are the menu names and buttons easy to understand?",
      "What features or buttons are missing?",
      "What would make your daily work easier?",
    ],
    note: "There are no wrong answers. Simple notes like “I could not find the call button” help a lot.",
  },
  faq: {
    title: "Common questions",
    items: [
      { q: "How are the roles paid?", a: "Sales earns a written commission share on eligible client payments ZEP receives. Developers agree a fixed amount for each website before accepting the project. Earnings and project availability depend on completed work and the written terms." },
      { q: "Who receives the client's money?", a: "Always ZEP Tech Solution, directly. Sales Executives must never collect client payments into a personal account." },
      { q: "How much can Sales earn?", a: "The written commission share is 30% of eligible client payments. Example: if two eligible ₹1,00,000 projects are fully paid in the same month, your share is ₹30,000 per project, ₹60,000 combined before taxes or adjustments. This is an illustration, not a typical or promised result; actual project values and collected payments vary." },
      { q: "When do I receive my commission?", a: "Your commission is added to earnings as soon as a client payment is confirmed. A transfer follows the 7-day refund hold and approval; the standard payout schedule is monthly. Daily automatic payouts are optional, require founder setup and minimum eligible balance, and still follow the refund hold." },
      { q: "How much does a developer get for a website?", a: "A fixed amount agreed with you for that website before you accept it. The amount and payment milestones are written down for each project." },
      { q: "How many changes does a client get?", a: "Up to three rounds of changes within the agreed scope. Extra work outside the scope needs approval first." },
      { q: "Can beginners apply?", a: "Yes. Developers with practical projects can apply; projects are assigned based on the skills each one needs. Sales training is covered in the follow-up meeting." },
      { q: "What if a client cancels or wants a refund?", a: "This follows ZEP's written refund policy." },
    ],
    refundLink: "Read the refund policy",
  },
  apply: {
    eyebrow: "Apply",
    title: "Apply in 2 minutes",
    text: "Choose a role and tell us how to reach you. Apply only once — we will contact you after reviewing your application.",
    required: "Required: name, email, phone, city and education. Age and gender are optional. Do not send passwords or ID documents.",
    privacy: "Read our privacy policy",
  },
  form: {
    chooseRole: "Which job do you want?",
    salesRole: "Sales Executive",
    salesRoleHint: "Call businesses and bring clients. Commission-based.",
    devRole: "Web Developer",
    devRoleHint: "Build websites. Fixed payment per website.",
    aboutRole: "About this job",
    salesAbout: "Remote, project-based Sales. Earn a written 30% share of eligible client payments ZEP receives. Example: two eligible ₹1 lakh projects fully paid in the same month = ₹30,000 per project, ₹60,000 combined before taxes or adjustments. Actual sales and project values vary. Clients pay ZEP directly.",
    devAbout: "Remote, project-based. A fixed payment per website, agreed before you accept each project. No fixed salary or guaranteed number of projects.",
    fullName: "Full name",
    email: "Email address",
    phone: "Mobile / WhatsApp number",
    phoneHint: "For example 98765 43210",
    city: "City and state",
    cityHint: "For example Agra, Uttar Pradesh",
    education: "Education",
    educationHint: "Highest qualification or current study",
    age: "Age",
    gender: "Gender",
    genderOptions: [
      { value: "", label: "Prefer not to say" },
      { value: "Woman", label: "Woman" },
      { value: "Man", label: "Man" },
      { value: "Other", label: "Other" },
    ],
    resume: "Resume, portfolio or GitHub link",
    experience: "Your experience or a short introduction",
    experienceHint: "Your skills, past work, or when you can work.",
    consent: "I agree that ZEP Tech Solution may use these details to review my application and contact me.",
    privacy: "Privacy Policy",
    submit: "Send application",
    sending: "Sending…",
    createdTitle: "Thank you! Your application is received.",
    createdText: "A manager or the founder will review it and contact you. If you are approved, you will get an email to set your password. After that you can sign in. If the email does not come, use “Forgot password” on the sign-in page.",
    duplicateTitle: "You have already applied. Thank you!",
    duplicateText: "We already have your application, so we did not save it again. Please wait — the team will contact you. You can sign in only after you are approved.",
    memberTitle: "You are already on the ZEP team",
    memberText: "You do not need to apply. Sign in with your email. If you do not know your password, reset it.",
    reference: "Your application number",
    signIn: "Go to sign in",
    resetPassword: "Reset my password",
    optional: "optional",
  },
};

const hi: CareersCopy = {
  switchTo: "Read in English",
  hero: {
    eyebrow: "ZEP Tech Solution में काम",
    title: "कहीं से भी काम करें।",
    highlight: "लोकल बिज़नेस को ऑनलाइन लाने में मदद करें।",
    text: "हम जिम, स्पा, सैलून, रेस्टोरेंट, कैफ़े और दूसरे लोकल बिज़नेस के लिए वेबसाइट बनाते हैं। हमें ऐसे Sales Executive और Web Developer चाहिए जो घर से, प्रोजेक्ट के हिसाब से काम करना चाहते हैं।",
    earningTitle: "परफ़ॉर्मेंस के आधार पर कमाई",
    earningExample: "बड़ी सेल पर एक महीने में कमीशन ₹60,000 या उससे ज़्यादा हो सकता है। उदाहरण: एक ही महीने में ₹1,00,000 के दो योग्य प्रोजेक्ट की पूरी पेमेंट मिलने पर 30% हिस्सा हर प्रोजेक्ट का ₹30,000, यानी कुल ₹60,000 होगा—टैक्स या अन्य बदलावों से पहले। यह सिर्फ़ उदाहरण है; असली प्रोजेक्ट और कन्फ़र्म पेमेंट अलग हो सकते हैं।",
  },
  compare: {
    title: "दो काम, कमाई के दो तरीके",
    salesPay: "कमीशन पर",
    devPay: "हर वेबसाइट का फ़िक्स पेमेंट",
    salesLine: "योग्य क्लाइंट पेमेंट पर 30% कमीशन। उदाहरण: एक ही महीने में ₹1 लाख के दो पूरे पेमेंट वाले प्रोजेक्ट = टैक्स या बदलावों से पहले ₹60,000; असली रकम अलग हो सकती है।",
    devLine: "हर वेबसाइट के लिए एक फ़िक्स रकम, जो प्रोजेक्ट लेने से पहले आपसे तय होती है।",
    read: "पूरी जानकारी पढ़ें",
  },
  sales: {
    title: "Sales Executive (सेल्स एग्ज़ीक्यूटिव)",
    model: "घर से काम · प्रोजेक्ट पर आधारित · कमीशन पर",
    badge: "कमीशन पर",
    disclosure: "परफ़ॉर्मेंस के आधार पर कमीशन: ZEP को मिली योग्य क्लाइंट पेमेंट पर लिखित शर्तों के अनुसार 30% हिस्सा। बड़े कन्फ़र्म प्रोजेक्ट से कमीशन बढ़ सकता है।",
    summary: "ऐसे लोकल बिज़नेस ढूँढें जिन्हें वेबसाइट चाहिए, उन्हें ZEP की सर्विस समझाएँ, और रुचि रखने वाले मालिकों को पक्का, पेमेंट करने वाला क्लाइंट बनाने में मदद करें।",
    responsibilitiesTitle: "आपका काम",
    responsibilities: [
      "कंपनी की दी हुई लीड और अपनी खुद की लीड से संभावित क्लाइंट ढूँढना।",
      "जिम, स्पा, सैलून, रेस्टोरेंट, कैफ़े और दूसरे लोकल बिज़नेस के मालिकों से बात करना।",
      "शुरुआत में अपना मोबाइल नंबर और इंटरनेट इस्तेमाल करना।",
      "ZEP Tech Solution का परिचय देना और हमारी वेबसाइट सर्विस समझाना।",
      "समझना कि क्लाइंट को कैसी वेबसाइट चाहिए और अभी ऑनलाइन उनका क्या है।",
      "सैंपल डिज़ाइन, पैकेज और कंपनी का पोर्टफ़ोलियो दिखाना।",
      "कोटेशन, फ़ॉलो-अप और क्लाइंट से बातचीत संभालना।",
      "रुचि रखने वाले बिज़नेस को पक्का, पेमेंट करने वाला क्लाइंट बनाने में मदद करना।",
      "लीड का रिकॉर्ड सही रखना और सेल्स डैशबोर्ड अपडेट करना।",
      "क्लाइंट के प्रोजेक्ट पक्का करने के बाद कंपनी के साथ तालमेल रखना।",
    ],
    workflowTitle: "एक सेल कैसे आगे बढ़ती है",
    workflow: [
      "लीड ढूँढना",
      "कॉल करना",
      "ज़रूरत समझना",
      "सैंपल डिज़ाइन",
      "कोटेशन",
      "क्लाइंट की मंज़ूरी",
      "30% एडवांस पेमेंट",
      "पेमेंट की जाँच",
      "डेवलपर को काम देना",
      "प्रोजेक्ट का फ़ॉलो-अप",
      "बाक़ी पेमेंट",
      "वेबसाइट सौंपना",
    ],
    workflowNote: "प्रोजेक्ट अगले स्टेप पर तभी जाता है जब ज़रूरी मंज़ूरी और पेमेंट की जाँच पूरी हो जाए।",
    payTitle: "सेल्स की कमाई कैसे होती है",
    pay: [
      "योग्य क्लाइंट पेमेंट पर 30% कमीशन, आपकी लिखित शर्तों के अनुसार।",
      "सिर्फ़ उदाहरण: एक ही महीने में ₹1,00,000 के दो योग्य प्रोजेक्ट की पूरी पेमेंट = हर प्रोजेक्ट का ₹30,000, कुल ₹60,000—टैक्स या बदलावों से पहले।",
      "क्लाइंट हमेशा सीधे ZEP Tech Solution को पेमेंट करता है।",
      "क्लाइंट का पैसा कभी अपने निजी खाते या UPI में न लें।",
      "क्लाइंट पेमेंट कन्फ़र्म होते ही कमीशन आपकी कमाई में जुड़ता है। ट्रांसफ़र 7 दिन की रिफ़ंड अवधि और मंज़ूरी के बाद होता है; आम शेड्यूल मासिक है। रोज़ का ऑटो पेआउट तभी मिलेगा जब फ़ाउंडर इसे चालू करें।",
    ],
    expectTitle: "कौन अप्लाई करे",
    expectations: [
      "हिंदी और थोड़ी अंग्रेज़ी में आराम से बात कर सकें।",
      "बिज़नेस मालिकों से शिष्टता और प्रोफ़ेशनल तरीके से बात कर सकें।",
      "कॉल करने, फ़ॉलो-अप करने और “ना” सुनने के लिए तैयार हों।",
      "अपनी लीड और बातचीत का हिसाब व्यवस्थित रखें।",
      "सेल्स और ग्राहकों से रिश्ते बनाने में रुचि हो।",
    ],
    highlightsTitle: "एक नज़र में",
    highlights: [
      { title: "कंपनी का परिचय", text: "भारतीय बिज़नेस के लिए वेबसाइट।" },
      { title: "किन बिज़नेस से बात", text: "जिम, स्पा, सैलून, रेस्टोरेंट, कैफ़े।" },
      { title: "लीड ढूँढना", text: "कंपनी की लीड + आपकी अपनी लीड।" },
      { title: "कॉल करना", text: "बिज़नेस मालिकों से संपर्क।" },
      { title: "क्लाइंट की ज़रूरत", text: "वेबसाइट की ज़रूरत समझना।" },
      { title: "वेबसाइट पैकेज", text: "₹4k, ₹5k, ₹9k, ₹16k तक।" },
      { title: "सैंपल डिज़ाइन", text: "हमारा वेबसाइट पोर्टफ़ोलियो दिखाना।" },
      { title: "फ़ॉलो-अप", text: "रुचि रखने वाले ग्राहकों पर नज़र।" },
      { title: "डील पक्की करना", text: "क्लाइंट की मंज़ूरी लेना।" },
      { title: "एडवांस पेमेंट", text: "क्लाइंट 30% एडवांस देता है।" },
      { title: "कमीशन मॉडल", text: "प्रस्तावित 30% सेल्स हिस्सा।" },
      { title: "पेमेंट की पुष्टि", text: "क्लाइंट सीधे ZEP को पेमेंट करता है।" },
      { title: "घर से काम", text: "कहीं से भी काम करें।" },
      { title: "फ़िक्स सैलरी नहीं", text: "प्रोजेक्ट के हिसाब से कमाई।" },
      { title: "क्लाइंट से बातचीत", text: "शिष्ट और प्रोफ़ेशनल व्यवहार।" },
    ],
    apply: "Sales Executive के लिए अप्लाई करें",
  },
  dev: {
    title: "Web Developer (वेब डेवलपर)",
    model: "घर से काम · प्रोजेक्ट पर आधारित · हर वेबसाइट का फ़िक्स पेमेंट",
    badge: "हर वेबसाइट का फ़िक्स पेमेंट",
    disclosure: "यह फ़िक्स महीने की सैलरी वाली नौकरी नहीं है। आपको कितने प्रोजेक्ट मिलेंगे, यह क्लाइंट की माँग पर निर्भर है। हर वेबसाइट का फ़िक्स पेमेंट प्रोजेक्ट लेने से पहले तय होता है।",
    summary: "जिम, स्पा, सैलून, रेस्टोरेंट, कैफ़े और दूसरे बिज़नेस के लिए वेबसाइट बनाएँ — टेम्पलेट से या कस्टम — और टेस्ट करके, चालू हालत में सौंपें।",
    responsibilitiesTitle: "आपका काम",
    responsibilities: [
      "काम शुरू करने से पहले प्रोजेक्ट की ज़रूरतें समझना।",
      "जिम, स्पा, सैलून, रेस्टोरेंट, कैफ़े और दूसरे बिज़नेस के लिए वेबसाइट बनाना।",
      "तय काम के अनुसार हमारे टेम्पलेट बदलना या कस्टम वेबसाइट बनाना।",
      "प्रोजेक्ट के हिसाब से HTML, CSS, JavaScript, React या Next.js इस्तेमाल करना।",
      "लेआउट को मोबाइल, टैबलेट और कंप्यूटर पर ठीक चलाना।",
      "तय फ़ीचर बनाना और फ़ॉर्म, बटन, मेन्यू और लिंक टेस्ट करना।",
      "कोड साफ़ रखना और क्लाइंट की फ़ाइलें और पासवर्ड सुरक्षित रखना।",
      "काम की प्रगति बताना और कोई रुकावट हो तो जल्दी बताना।",
      "जाँच के लिए प्रीव्यू जमा करना।",
      "तय दायरे में अधिकतम तीन बार बदलाव करना।",
      "तय क्वालिटी-सपोर्ट शर्तों के अनुसार अपने काम की गलतियाँ ठीक करना।",
      "टेस्टिंग पूरी करके फ़ाइनल वेबसाइट और तय एक्सेस सौंपना।",
    ],
    workflowTitle: "वेबसाइट प्रोजेक्ट कैसे आगे बढ़ता है",
    workflow: [
      "प्रोजेक्ट मिलना",
      "ज़रूरतें पढ़ना",
      "काम का दायरा पक्का करना",
      "पेमेंट और डेडलाइन तय करना",
      "डेवलपमेंट",
      "प्रगति की जानकारी",
      "प्रीव्यू जमा करना",
      "क्लाइंट की राय",
      "बदलाव",
      "क्वालिटी टेस्टिंग",
      "बाक़ी पेमेंट की जाँच",
      "वेबसाइट सौंपना",
    ],
    workflowNote: "बनाना शुरू करने से पहले आपको पता होगा कि क्या बनाना है, आपका पेमेंट कितना है, डेडलाइन क्या है और कितने बदलाव शामिल हैं।",
    payTitle: "डेवलपर की कमाई कैसे होती है",
    pay: [
      "हर वेबसाइट का एक फ़िक्स पेमेंट, जो प्रोजेक्ट लेने से पहले तय होता है।",
      "हर प्रोजेक्ट की रकम और वह कब-कब मिलेगी, यह लिखित में होता है।",
      "पेमेंट लिखित प्रोजेक्ट पेमेंट शर्तों के अनुसार दिया जाता है।",
      "प्रोजेक्ट की संख्या की कोई गारंटी नहीं और कोई फ़िक्स महीने की आमदनी नहीं।",
    ],
    expectTitle: "कौन अप्लाई करे",
    expectations: [
      "प्रैक्टिकल प्रोजेक्ट वाले नए डेवलपर और अनुभवी डेवलपर — दोनों का स्वागत है।",
      "आप अपना पुराना काम समझा सकें और अपनी स्किल दिखा सकें।",
      "प्रोजेक्ट उसकी मुश्किल और ज़रूरी स्किल के हिसाब से दिए जाते हैं।",
      "साफ़ बात करें, डेडलाइन का ध्यान रखें और अपना काम खुद टेस्ट करें।",
    ],
    highlightsTitle: "एक नज़र में",
    highlights: [
      { title: "प्रोजेक्ट मिलना", text: "कंपनी ज़रूरतों के साथ प्रोजेक्ट देती है।" },
      { title: "ज़रूरत समझना", text: "क्लाइंट की ज़रूरत पढ़ें, शक दूर करें।" },
      { title: "रिस्पॉन्सिव डिज़ाइन", text: "मोबाइल, टैबलेट और कंप्यूटर पर चले।" },
      { title: "साफ़ कोड", text: "समझने लायक, व्यवस्थित, टेस्ट किया हुआ।" },
      { title: "प्रगति की जानकारी", text: "समय पर स्थिति और रुकावट बताएँ।" },
      { title: "प्रीव्यू जमा करना", text: "पूरा काम जाँच के लिए दिखाएँ।" },
      { title: "क्लाइंट के बदलाव", text: "तय दायरे में अधिकतम 3 बार।" },
      { title: "क्वालिटी टेस्टिंग", text: "लिंक, फ़ॉर्म और फ़ीचर टेस्ट करें।" },
      { title: "फ़ाइनल हैंडओवर", text: "वेबसाइट और तय एक्सेस सौंपें।" },
      { title: "फ़िक्स पेमेंट", text: "हर पूरी वेबसाइट की तय रकम।" },
      { title: "सबका स्वागत", text: "नए और अनुभवी डेवलपर।" },
      { title: "पहले से डेडलाइन", text: "हर प्रोजेक्ट से पहले तय।" },
      { title: "डेटा सुरक्षा", text: "क्लाइंट की फ़ाइलें और पासवर्ड सुरक्षित रखें।" },
      { title: "दायरे पर नियंत्रण", text: "मंज़ूरी के बिना कोई अतिरिक्त काम नहीं।" },
      { title: "टीम के साथ काम", text: "मैनेजर और दूसरी टीमों के साथ।" },
      { title: "आपकी तरक्की", text: "असली प्रोजेक्ट का अनुभव पाएँ।" },
    ],
    apply: "Web Developer के लिए अप्लाई करें",
    techTitle: "टेक्नोलॉजी (प्रोजेक्ट के हिसाब से)",
    tech: ["HTML", "CSS", "JavaScript", "React", "Next.js", "Responsive design", "Git"],
  },
  packages: {
    title: "वेबसाइट पैकेज, जिनके बारे में आप बताएँगे",
    intro: "क्लाइंट के लिए अभी की शुरुआती क़ीमतें:",
    items: [
      { slug: "basic-html", label: "बेसिक वेबसाइट" },
      { slug: "website-hosting", label: "होस्टिंग वाला पैकेज" },
      { slug: "nextjs-seo", label: "मिड-लेवल वेबसाइट" },
      { slug: "premium-custom", label: "प्रीमियम कस्टम वेबसाइट", upTo: true },
    ],
    note: "कितने पेज, कौन-से फ़ीचर, होस्टिंग की शर्तें, डोमेन का ख़र्च और डिलीवरी का समय — यह सब हर क्लाइंट के लिखित कोटेशन में पक्का होता है।",
    upTo: "तक",
    startingAt: "शुरुआत",
  },
  process: {
    title: "ZEP Tech Solution कैसे काम करता है",
    intro: "हर प्रोजेक्ट इन्हीं 10 स्टेप में चलता है:",
    steps: [
      "सेल्स संभावित क्लाइंट ढूँढकर उनसे संपर्क करता है।",
      "सेल्स क्लाइंट की ज़रूरतें लिखता है।",
      "कंपनी कोटेशन बनाती है और काम का दायरा पक्का करती है।",
      "क्लाइंट कोटेशन मंज़ूर करता है और ज़रूरी 30% एडवांस देता है।",
      "कंपनी पेमेंट की जाँच करती है।",
      "सही डेवलपर को काम दिया जाता है और डेडलाइन तय होती है।",
      "डेवलपर वेबसाइट बनाता है और प्रीव्यू जमा करता है।",
      "तय बदलाव और क्वालिटी जाँच पूरी होती है।",
      "फ़ाइनल हैंडओवर से पहले क्लाइंट का बाक़ी पेमेंट जाँचा जाता है।",
      "कंपनी वेबसाइट सौंपती है और लिखित शर्तों के अनुसार टीम का पेमेंट करती है।",
    ],
    separate: "सेल्स, डेवलपमेंट और पेमेंट — तीनों अलग काम हैं। सेल्स वेबसाइट नहीं बनाता और पैसा नहीं लेता; डेवलपर क्लाइंट का पेमेंट नहीं संभालता; हर पेमेंट कंपनी लेती है और जाँचती है।",
    teams: { sales: "सेल्स", dev: "डेवलपमेंट", payments: "पेमेंट (सिर्फ़ कंपनी)" },
  },
  next: {
    title: "आगे क्या होगा?",
    items: [
      "पहली मीटिंग सिर्फ़ कंपनी और हमारे काम करने के तरीके से परिचय है। यह पूरी ट्रेनिंग या फ़ाइनल जॉइनिंग नहीं है।",
      "एक अलग मीटिंग में सेल्स के प्रैक्टिकल तरीके, कॉल करने की स्क्रिप्ट, आपत्तियों का जवाब, क्लाइंट से बातचीत, डेवलपर का काम करने का तरीका, क्वालिटी के नियम और पेमेंट कैसे होता है — यह सब बताया जाएगा।",
      "आपको अपना डैशबोर्ड इस्तेमाल करके अपनी राय देने के लिए बुलाया जाएगा।",
      "जो भी उलझन वाला लगे, कोई बटन न मिले, पेमेंट की स्थिति समझ न आए, काम में दिक्कत हो या कोई अच्छा सुझाव हो — ज़रूर बताएँ।",
      "जॉइनिंग की आख़िरी जानकारी और काम की उम्मीदें आपको अलग से पक्की की जाएँगी।",
    ],
  },
  feedback: {
    title: "डैशबोर्ड पर आपकी राय",
    intro: "डैशबोर्ड इस्तेमाल करते समय ये बातें देखें। जॉइन करने के बाद Help → Dashboard feedback से अपने जवाब भेजें।",
    items: [
      "अगला काम क्या है, क्या साफ़ दिखता है?",
      "क्लाइंट और प्रोजेक्ट की जानकारी आसानी से मिलती है?",
      "पेमेंट की स्थिति आसानी से समझ आती है?",
      "हर प्रोजेक्ट अभी किस स्टेप पर है, दिखता है?",
      "मेन्यू के नाम और बटन आसानी से समझ आते हैं?",
      "कौन-सा फ़ीचर या बटन कम है?",
      "आपका रोज़ का काम किस चीज़ से आसान होगा?",
    ],
    note: "कोई जवाब ग़लत नहीं है। “मुझे कॉल का बटन नहीं मिला” जैसी छोटी बात भी बहुत मदद करती है।",
  },
  faq: {
    title: "आम सवाल",
    items: [
      { q: "दोनों कामों का पेमेंट कैसे होता है?", a: "सेल्स को ZEP को मिली योग्य क्लाइंट पेमेंट पर लिखित कमीशन मिलता है। डेवलपर के साथ प्रोजेक्ट लेने से पहले हर वेबसाइट की फ़िक्स रकम तय होती है। कमाई और प्रोजेक्ट उपलब्धता पूरे किए गए काम और लिखित शर्तों पर निर्भर है।" },
      { q: "क्लाइंट का पैसा किसे मिलता है?", a: "हमेशा सीधे ZEP Tech Solution को। सेल्स एग्ज़ीक्यूटिव कभी भी क्लाइंट का पैसा अपने निजी खाते में न लें।" },
      { q: "सेल्स में कितनी कमाई हो सकती है?", a: "लिखित कमीशन योग्य क्लाइंट पेमेंट का 30% है। उदाहरण: एक ही महीने में ₹1,00,000 के दो पूरे पेमेंट वाले योग्य प्रोजेक्ट पर हर प्रोजेक्ट से ₹30,000, कुल ₹60,000 कमीशन होगा—टैक्स या बदलावों से पहले। यह सिर्फ़ उदाहरण है, आमदनी का वादा नहीं; प्रोजेक्ट की रकम और मिली हुई पेमेंट अलग हो सकती है।" },
      { q: "कमीशन कब मिलता है?", a: "क्लाइंट पेमेंट कन्फ़र्म होते ही कमीशन कमाई में जुड़ता है। ट्रांसफ़र 7 दिन की रिफ़ंड अवधि और मंज़ूरी के बाद होता है; आम शेड्यूल मासिक है। रोज़ का ऑटो पेआउट फ़ाउंडर की सेटिंग, न्यूनतम योग्य बैलेंस और रिफ़ंड अवधि पर निर्भर है।" },
      { q: "डेवलपर को एक वेबसाइट के कितने पैसे मिलते हैं?", a: "उस वेबसाइट के लिए आपसे तय की गई फ़िक्स रकम, जो प्रोजेक्ट लेने से पहले तय होती है। रकम और पेमेंट के हिस्से हर प्रोजेक्ट के लिए लिखित में होते हैं।" },
      { q: "क्लाइंट कितनी बार बदलाव करवा सकता है?", a: "तय दायरे में अधिकतम तीन बार। दायरे से बाहर का काम पहले मंज़ूरी के बाद ही होगा।" },
      { q: "क्या नए लोग अप्लाई कर सकते हैं?", a: "हाँ। प्रैक्टिकल प्रोजेक्ट वाले डेवलपर अप्लाई कर सकते हैं; प्रोजेक्ट ज़रूरी स्किल के हिसाब से दिए जाते हैं। सेल्स की ट्रेनिंग अगली मीटिंग में होगी।" },
      { q: "अगर क्लाइंट कैंसल करे या पैसा वापस माँगे?", a: "यह ZEP की लिखित रिफ़ंड पॉलिसी के अनुसार होता है।" },
    ],
    refundLink: "रिफ़ंड पॉलिसी पढ़ें",
  },
  apply: {
    eyebrow: "अप्लाई करें",
    title: "2 मिनट में अप्लाई करें",
    text: "काम चुनें और बताएँ कि आपसे कैसे संपर्क करें। सिर्फ़ एक बार अप्लाई करें — आपकी अर्ज़ी देखने के बाद हम आपसे संपर्क करेंगे।",
    required: "ज़रूरी: नाम, ईमेल, फ़ोन, शहर और पढ़ाई। उम्र और जेंडर ज़रूरी नहीं। पासवर्ड या पहचान पत्र न भेजें।",
    privacy: "हमारी प्राइवेसी पॉलिसी पढ़ें",
  },
  form: {
    chooseRole: "आप कौन-सा काम करना चाहते हैं?",
    salesRole: "Sales Executive",
    salesRoleHint: "बिज़नेस को कॉल करें, क्लाइंट लाएँ। कमीशन पर।",
    devRole: "Web Developer",
    devRoleHint: "वेबसाइट बनाएँ। हर वेबसाइट का फ़िक्स पेमेंट।",
    aboutRole: "इस काम के बारे में",
    salesAbout: "घर से Sales का काम, प्रोजेक्ट के हिसाब से। ZEP को मिली योग्य क्लाइंट पेमेंट पर लिखित शर्तों के अनुसार 30% कमीशन। उदाहरण: एक ही महीने में ₹1 लाख के दो पूरे पेमेंट वाले प्रोजेक्ट = हर प्रोजेक्ट से ₹30,000, कुल ₹60,000—टैक्स या बदलावों से पहले। असली प्रोजेक्ट और सेल्स अलग हो सकते हैं। क्लाइंट सीधे ZEP को पेमेंट करता है।",
    devAbout: "घर से, प्रोजेक्ट पर आधारित। हर वेबसाइट का फ़िक्स पेमेंट, जो हर प्रोजेक्ट लेने से पहले तय होता है। कोई फ़िक्स सैलरी या प्रोजेक्ट की गारंटी नहीं।",
    fullName: "पूरा नाम",
    email: "ईमेल",
    phone: "मोबाइल / WhatsApp नंबर",
    phoneHint: "जैसे 98765 43210",
    city: "शहर और राज्य",
    cityHint: "जैसे आगरा, उत्तर प्रदेश",
    education: "पढ़ाई",
    educationHint: "सबसे ऊँची पढ़ाई या अभी क्या पढ़ रहे हैं",
    age: "उम्र",
    gender: "जेंडर",
    genderOptions: [
      { value: "", label: "नहीं बताना" },
      { value: "Woman", label: "महिला" },
      { value: "Man", label: "पुरुष" },
      { value: "Other", label: "अन्य" },
    ],
    resume: "रिज़्यूमे, पोर्टफ़ोलियो या GitHub लिंक",
    experience: "आपका अनुभव या छोटा परिचय",
    experienceHint: "आपकी स्किल, पुराना काम, या आप कब काम कर सकते हैं।",
    consent: "मैं सहमत हूँ कि ZEP Tech Solution मेरी अर्ज़ी देखने और मुझसे संपर्क करने के लिए ये जानकारी इस्तेमाल कर सकता है।",
    privacy: "प्राइवेसी पॉलिसी",
    submit: "अर्ज़ी भेजें",
    sending: "भेज रहे हैं…",
    createdTitle: "धन्यवाद! आपकी अर्ज़ी मिल गई है।",
    createdText: "मैनेजर या फ़ाउंडर इसे देखकर आपसे संपर्क करेंगे। मंज़ूरी मिलने पर आपको पासवर्ड बनाने का ईमेल आएगा। उसके बाद आप लॉग-इन कर सकेंगे। अगर ईमेल न आए, तो लॉग-इन पेज पर “Forgot password” दबाएँ।",
    duplicateTitle: "आप पहले ही अप्लाई कर चुके हैं। धन्यवाद!",
    duplicateText: "आपकी अर्ज़ी हमारे पास पहले से है, इसलिए दोबारा सेव नहीं की गई। कृपया इंतज़ार करें — टीम आपसे संपर्क करेगी। मंज़ूरी के बाद ही आप लॉग-इन कर सकेंगे।",
    memberTitle: "आप पहले से ZEP टीम में हैं",
    memberText: "अप्लाई करने की ज़रूरत नहीं। अपने ईमेल से लॉग-इन करें। पासवर्ड याद नहीं है तो रीसेट करें।",
    reference: "आपकी अर्ज़ी का नंबर",
    signIn: "लॉग-इन पेज पर जाएँ",
    resetPassword: "मेरा पासवर्ड रीसेट करें",
    optional: "ज़रूरी नहीं",
  },
};

export const CAREERS_COPY: Record<Lang, CareersCopy> = { en, hi };
