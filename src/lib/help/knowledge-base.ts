import type { Role } from "@/lib/domain/roles";

/**
 * Built-in help content for the Q&A assistant. Answers are written by hand —
 * there is no AI, no external service and nothing is sent anywhere. Edit this
 * file to change what the assistant knows.
 */
export interface HelpEntry {
  id: string;
  question: string;
  answer: string;
  /** Words and short phrases people are likely to type. */
  keywords: string[];
  /** Roles that see this entry. Omit for everyone. */
  roles?: Role[];
  /** Other entry ids offered as follow-up questions. */
  related?: string[];
  link?: { href: string; label: string };
}

export const HELP_ENTRIES: HelpEntry[] = [
  // ---------------------------------------------------------------- general
  {
    id: "what-is-portal",
    question: "What is this portal for?",
    answer:
      "Agency Ops Portal tracks every website project from the first client conversation to delivery and payment. Sales agents submit client requirements, managers review and assign them, developers build and share links, and the founder manages staff and approves payments and refunds.",
    keywords: ["what", "portal", "about", "purpose", "overview", "how does it work"],
    related: ["project-stages", "my-role"],
  },
  {
    id: "my-role",
    question: "What can I do with my role?",
    answer:
      "What you see depends on your role. Sales agents create and track their own client requests. Developers see only the projects assigned to them. Managers see every project, assign developers and review work. The founder has full access, manages staff and approves payments and refunds. If something you need is missing, ask your founder to check your role.",
    keywords: ["role", "permission", "access", "allowed", "can i", "see", "missing"],
    related: ["cant-see-project", "change-role"],
  },
  {
    id: "dashboard-guide",
    question: "How do I read my dashboard?",
    answer:
      "The dashboard has three parts. “Needs you now” is your to-do list — each line opens the exact projects or enquiries to work on, and it says “all clear” when nothing is waiting. “Where projects are” shows the six steps every website goes through: Request → Booking & setup → Building → Preview check → Handed over → Done. The project list shows each client's payment state (for example “Link sent — not paid yet” or “Booking paid · balance later”) and who has to act next; rows marked “Your turn” are waiting for you. Building starts only after the booking payment is confirmed, and the live handover only after the final payment.",
    keywords: ["dashboard", "home", "overview", "to do", "todo", "paid", "not paid", "payment status", "next step", "your turn", "flow", "stage"],
    related: ["project-stages"],
    link: { href: "/dashboard", label: "Dashboard" },
  },
  {
    id: "project-stages",
    question: "What do the project statuses mean?",
    answer:
      "Draft → Submitted → Manager review → Awaiting assignment → Assigned → In progress → Internal review → Ready for delivery → Delivered → Completed. A manager can also send work back as Revision requested, put a project On hold (it resumes where it stopped) or Cancel it. Each project page shows a timeline of every change and who made it.",
    keywords: ["status", "stage", "statuses", "workflow", "lifecycle", "timeline", "meaning", "draft", "submitted", "hold"],
    related: ["what-is-portal", "on-hold"],
  },
  {
    id: "on-hold",
    question: "What happens when a project is on hold?",
    answer:
      "A manager can pause any active project with a short reason. Nothing is lost: when it is resumed it goes back to exactly the stage it was in before the hold.",
    keywords: ["hold", "pause", "paused", "resume", "on hold"],
    related: ["project-stages"],
  },
  {
    id: "notifications",
    question: "Where do I see my notifications?",
    answer:
      "Click the bell icon at the top of the page. You are notified when a project you are involved in is submitted, assigned, sent for review, returned for revisions, delivered, or when a payment or refund needs your attention.",
    keywords: ["notification", "notifications", "bell", "alert", "alerts", "updates", "message"],
    link: { href: "/notifications", label: "Open notifications" },
  },
  {
    id: "cant-see-project",
    question: "Why can't I see a project?",
    answer:
      "For privacy, sales agents only see projects they submitted and developers only see projects currently assigned to them. If a project was reassigned to someone else, it disappears from your list. Managers and the founder can see every project.",
    keywords: ["cant see", "can't see", "missing", "not visible", "disappeared", "hidden", "project gone", "where is"],
    related: ["my-role"],
  },
  // --------------------------------------------------------------- account
  {
    id: "forgot-password",
    question: "I forgot my password. What do I do?",
    answer:
      "On the sign-in page click “Forgot password?” and enter your work email. You will receive a secure link to choose a new password. Nobody, including the founder, can see your current password.",
    keywords: ["forgot", "password", "reset", "locked", "login", "sign in", "can't log in"],
    related: ["change-password"],
    link: { href: "/forgot-password", label: "Reset password" },
  },
  {
    id: "change-password",
    question: "How do I change my password or phone number?",
    answer:
      "Open Settings from the menu. You can update your name and phone number there and send yourself a secure password-change link.",
    keywords: ["change password", "phone", "profile", "name", "settings", "update my"],
    link: { href: "/settings", label: "Open settings" },
  },
  {
    id: "change-role",
    question: "How do I get a different role or access?",
    answer:
      "Only the founder can change roles or reactivate accounts. Ask them to update you on the Team page. You cannot pick your own role — this protects client and payment information.",
    keywords: ["change role", "promote", "become manager", "more access", "admin", "role"],
  },
  // ------------------------------------------------------------------ sales
  {
    id: "new-request",
    question: "How do I submit a new client request?",
    answer:
      "Click “New request”. The form has five short steps: client details, website pages, deadline and budget, logo and photos, and a final review. You can save a draft at any step and come back later. When everything is checked, press “Submit to managers”.",
    keywords: ["new", "create", "submit", "client", "request", "intake", "form", "add project", "new project", "lead"],
    roles: ["sales", "manager", "founder"],
    related: ["choose-pages", "upload-logo", "save-draft", "sales-booking-link"],
    link: { href: "/projects/new", label: "Start a new request" },
  },
  {
    id: "templates-show-client",
    question: "How do I show website designs to a client?",
    answer:
      "Open “Website templates” or the Design step of a new request. Filter by business type and package tier (Basic, Standard, Premium or Custom), then preview a larger design on Desktop, Tablet or Mobile. Premium designs get a full-width preview. Prices inside a sample website belong to the fictional example business, not the website build. The final rupee quote is confirmed in writing before payment and the selected package and recorded estimate appear in the customer's portal. After a request is submitted, staff cannot downgrade its package; a founder must review any correction.",
    keywords: ["template", "templates", "design", "designs", "show client", "gallery", "preview", "sample website", "look", "theme", "basic", "standard", "premium", "custom", "price"],
    roles: ["sales", "manager", "founder"],
    related: ["templates-customer-link", "new-request"],
    link: { href: "/templates", label: "Open website templates" },
  },
  {
    id: "find-clients",
    question: "How do I find new businesses to call?",
    answer:
      "Open “Find customer”. Tap a business type (gym, salon, clinic, restaurant…) and Google Maps opens with that search in your city. Choose businesses with no website or an old one, then type the name and number in “Save a number”, or paste a whole list at once. The same page has a short call script, answers to common replies and ready WhatsApp messages. · Find clients खोलें, Google Maps से नंबर लें, सेव करें और स्क्रिप्ट से कॉल करें।",
    keywords: ["find", "google maps", "maps", "numbers", "new numbers", "prospects", "where to find", "script", "what to say", "cold call", "dhundhe", "kaise dhundhe"],
    roles: ["sales", "manager", "founder"],
    related: ["daily-routine", "sales-calls"],
    link: { href: "/find-clients", label: "Open Find customer" },
  },
  {
    id: "sales-training",
    question: "How many calls should I make and what should I say?",
    answer:
      "Open “Sales training”. Under 30 calls a day is too few, 30–59 is average, 60–79 is good and 80–100 is the best. Only 2–3 out of 100 people say yes, so more calls means more sales. The page has the benefits to tell the business owner, an 8-step talk plan, answers to common replies and the payment rule: clients pay only on ZEP's payment page, never to you or a QR code. · रोज़ 80 कॉल का लक्ष्य रखें।",
    keywords: ["how many calls", "calls a day", "target", "training", "what to say", "talk", "pitch", "benefits", "convince", "kitni call", "sikhaye"],
    roles: ["sales", "manager", "founder"],
    related: ["find-clients", "daily-routine"],
    link: { href: "/training", label: "Open Sales training" },
  },
  {
    id: "daily-routine",
    question: "What should I do every day?",
    answer:
      "The first card on Help & FAQ is your daily routine and where to do each thing, in English and Hindi. In short — sales: save numbers, call, tap what happened; managers: do the daily check, give enquiries an owner, assign paid projects; developers: open Work, post updates, share previews; founder: the 5-minute check on Home. · हर दिन क्या करना है, Help पेज के सबसे ऊपर लिखा है।",
    keywords: ["every day", "daily", "routine", "what to do", "kya karna", "where to start", "guide", "how to use the dashboard"],
    link: { href: "/help#guide", label: "See your daily guide" },
  },
  {
    id: "templates-customer-link",
    question: "Can I send a design link to the client?",
    answer:
      "Yes. Use “Copy link” or “Open customer view” on any design. The customer link shows only the sample design with fictional content — never your client list, project details, prices you quoted, payments or staff information. It is safe to share on WhatsApp.",
    keywords: ["customer link", "share design", "send design", "link to client", "whatsapp design", "demo link", "share"],
    roles: ["sales", "manager", "founder"],
    related: ["templates-show-client"],
  },
  {
    id: "templates-developer",
    question: "What does the selected template mean for my work?",
    answer:
      "It is the design reference agreed with the client: the look, colours and section layout. The package tier is also recorded, and a submitted Premium project cannot be downgraded by staff. A template is not a finished website and does not deploy anything. Build the site with the client's real details, photos and prices from the project page, then share your own preview and live URLs as usual. If the catalog design changed after it was chosen, follow the saved version shown on the project.",
    keywords: ["template", "design reference", "selected template", "which design", "design", "version"],
    roles: ["developer", "manager", "founder"],
    related: ["dev-share-link"],
  },
  {
    id: "choose-pages",
    question: "How do I choose the website pages?",
    answer:
      "Pick the business category first and the recommended pages appear automatically (for example a gym gets Home, About, Classes, Trainers, Pricing, Gallery and Contact). Keep them, or choose “Customize” to add, remove, rename or reorder pages. “Restore defaults” brings the recommended list back at any time. The page count updates automatically.",
    keywords: ["pages", "page", "default pages", "customize", "menu", "sections", "restore", "reorder", "rename"],
    roles: ["sales", "manager", "founder"],
    related: ["new-request"],
  },
  {
    id: "upload-logo",
    question: "Which files can I upload?",
    answer:
      "You can upload the client's logo, reference images and brand photos as PNG, JPG, WebP, GIF or PDF, up to 10 MB each and 20 files per project. Files are stored privately and only people working on the project can open them.",
    keywords: ["upload", "logo", "photo", "photos", "image", "images", "file", "files", "attachment", "pdf", "size"],
    roles: ["sales", "manager", "founder"],
    related: ["upload-failed"],
  },
  {
    id: "upload-failed",
    question: "My file upload failed. What now?",
    answer:
      "Check that the file is PNG, JPG, WebP, GIF or PDF and smaller than 10 MB. Files are checked by their real content, so a renamed file (for example a .exe renamed to .jpg) is rejected. Your request is still saved — open the project and upload the file again from the Files section.",
    keywords: ["upload failed", "error", "rejected", "not uploading", "file type", "too large", "failed"],
    roles: ["sales", "manager", "founder"],
  },
  {
    id: "save-draft",
    question: "Can I save a request and finish it later?",
    answer:
      "Yes. Press “Save draft” at any step — only the business name and category are needed. Drafts are visible only to you and managers. Open it from Projects (filter by Draft) to continue. Drafts untouched for a long time may be cleaned up, so submit when ready.",
    keywords: ["draft", "save", "later", "continue", "finish", "unfinished"],
    roles: ["sales", "manager", "founder"],
  },
  {
    id: "track-status",
    question: "How do I track my client's website?",
    answer:
      "Open Projects to see every request you submitted with its current status, assigned developer and deadline. Open a project to see the full timeline, comments, and the preview and live website links once the developer shares them.",
    keywords: ["track", "status", "progress", "my projects", "where", "follow up", "update"],
    roles: ["sales"],
    related: ["live-link", "change-requirements"],
    link: { href: "/projects", label: "Open my projects" },
  },
  {
    id: "live-link",
    question: "Where do I find the website link to show the client?",
    answer:
      "Open the project. The Preview URL and Live URL appear at the top of the page as soon as the developer shares them. Share the live URL with the client once the project is Delivered.",
    keywords: ["link", "url", "live", "preview", "website link", "show client", "share"],
    related: ["track-status"],
  },
  {
    id: "change-requirements",
    question: "The client changed their mind. How do I update the requirements?",
    answer:
      "Before submitting, simply edit the draft. After submission, open the project and post a comment with the type “Requirement change” — the developer and manager are notified. A manager can then correct the official requirements; every correction is recorded with a reason, and the original submission is always kept.",
    keywords: ["change", "changed", "requirement", "requirements", "edit", "modify", "client wants", "correction"],
    roles: ["sales", "manager", "founder"],
  },
  {
    id: "sales-booking-link",
    question: "How do I send the booking payment link?",
    answer:
      "After you fill the website order and tap “Create fixed-price booking link”, the next screen shows the secure ZEP payment URL. Use the large Copy link button, or Share on WhatsApp — that opens WhatsApp with the client’s number and a short message (business name, amount and the payment URL). You can share the same way later on the project page. Never send your own UPI, QR code or personal account. Work starts only after the payment provider confirms the booking. · ऑर्डर सबमिट करने के बाद Copy link या WhatsApp से सुरक्षित पेमेंट लिंक भेजें।",
    keywords: ["send payment", "booking link", "payment link", "share payment", "whatsapp payment", "copy link", "wa.me", "booking payment", "send the client the link", "razorpay link"],
    roles: ["sales", "manager", "founder"],
    related: ["sales-payment", "new-request", "payment-safety"],
    link: { href: "/projects/new", label: "Start a website order" },
  },
  {
    id: "sales-payment",
    question: "Can I see whether the client has paid?",
    answer:
      "Yes. The project page shows each payment request and whether it is awaiting payment, paid or refunded. After you create the booking link, Copy link and Share on WhatsApp stay on that project so you can send it again. Creating extra payment requests and refunds is handled by managers and the founder.",
    keywords: ["paid", "payment", "client paid", "money", "invoice", "status of payment"],
    roles: ["sales", "developer"],
    related: ["sales-booking-link"],
  },
  // -------------------------------------------------------------- developer
  {
    id: "dev-my-work",
    question: "Where are my assigned projects?",
    answer:
      "Your dashboard lists every project assigned to you, sorted by deadline, with overdue ones highlighted. Open a project to read the client's requirements, selected pages and files.",
    keywords: ["assigned", "my work", "my projects", "tasks", "todo", "what to do"],
    roles: ["developer"],
    related: ["dev-share-link", "dev-progress"],
    link: { href: "/dashboard", label: "Open dashboard" },
  },
  {
    id: "dev-share-link",
    question: "How do I share the preview or live URL?",
    answer:
      "Open the project and use “Website links”. Save the private company GitHub repository link and the preview link before sending staged work for review. A manager reviews the preview, then the client pays the final balance before a manager adds the live website link. The sales agent and manager are notified automatically.",
    keywords: ["share", "url", "link", "preview", "live", "deploy", "staging", "https", "github", "repository", "repo"],
    roles: ["developer", "manager", "founder"],
    related: ["dev-review", "dev-demo", "never-share-password"],
  },
  {
    id: "dev-demo",
    question: "How is a demo shown to the client?",
    answer:
      "The developer builds the website in the assigned private company GitHub repository and adds a preview URL to the project. A manager checks the preview and approves it before it appears in the client portal. The final balance is collected before a manager records the live website link and hands it over. The preview is a demo, not the published website.",
    keywords: ["demo", "client demo", "show preview", "preview website", "vercel", "how do i show"],
    roles: ["developer", "manager", "founder"],
    related: ["dev-share-link"],
  },
  {
    id: "never-share-password",
    question: "Can I ask the client for their Vercel or email password?",
    answer:
      "No. Never ask anyone for an email, GitHub or Vercel password. Use company invitations and role-based access. If a client wants ownership of the finished website, arrange an authorised repo or project transfer after the final payment is confirmed.",
    keywords: ["password", "vercel password", "email password", "client login", "credentials", "login details"],
    roles: ["sales", "developer", "manager", "founder"],
    related: ["dev-demo", "forgot-password"],
  },
  {
    id: "dev-progress",
    question: "How do I update progress or report a blocker?",
    answer:
      "On the project page, set the progress slider and add a short note. To report something that stops you working (missing content, unclear requirement), post an update with the type “Blocker” — managers are notified.",
    keywords: ["progress", "percent", "blocker", "blocked", "stuck", "note", "update"],
    roles: ["developer", "manager", "founder"],
  },
  {
    id: "dev-review",
    question: "How do I send work for review?",
    answer:
      "Once a preview or live link is added, press “Ready for internal review”. A manager will either approve it for delivery or request revisions with a note explaining what to change.",
    keywords: ["review", "ready", "done", "finished", "complete", "send", "approval", "submit work"],
    roles: ["developer", "manager", "founder"],
    related: ["dev-revisions"],
  },
  {
    id: "dev-revisions",
    question: "What do I do when revisions are requested?",
    answer:
      "The manager's note appears at the top of the project timeline. Press “Resume work”, make the changes, update the links if needed and send it for review again.",
    keywords: ["revision", "revisions", "changes requested", "rework", "fix", "feedback"],
    roles: ["developer"],
  },
  {
    id: "dev-payment-issue",
    question: "How do I help with a payment issue?",
    answer:
      "Open Issues to see payment problems linked to your projects. Add investigation notes and, when the technical part is fixed, tick “This resolves the technical part”. Managers and the founder handle refunds and close the issue — developers cannot change payment records.",
    keywords: ["payment issue", "issue", "bug", "payment problem", "investigate", "technical"],
    roles: ["developer"],
    link: { href: "/issues", label: "Open issues" },
  },
  // ---------------------------------------------------------------- manager
  {
    id: "mgr-review",
    question: "How do I review a new submission?",
    answer:
      "New submissions appear on your dashboard. Open one, press “Start review”, check the requirements and files, then either “Approve requirements” or “Return to sales” with a note about what is missing. You can also correct details yourself with “Correct requirements” — a reason is required and the change is recorded.",
    keywords: ["review", "new submission", "approve requirements", "return", "check", "incomplete"],
    roles: ["manager", "founder"],
    related: ["mgr-assign"],
  },
  {
    id: "mgr-assign",
    question: "How do I assign or reassign a developer?",
    answer:
      "On the project page use “Assign developer”, choose an active developer and optionally add a note. Reassigning moves access to the new developer immediately. You can also set the priority and deadline from the Plan section.",
    keywords: ["assign", "reassign", "developer", "allocate", "workload", "priority", "deadline"],
    roles: ["manager", "founder"],
    related: ["mgr-review", "mgr-workload"],
  },
  {
    id: "mgr-workload",
    question: "How do I see each developer's workload?",
    answer:
      "Open Reports for active projects per developer and overdue work, or filter the Projects list by developer, status, priority or deadline.",
    keywords: ["workload", "report", "reports", "overdue", "developer load", "capacity", "filter"],
    roles: ["manager", "founder"],
    link: { href: "/reports", label: "Open reports" },
  },
  {
    id: "account-details-block",
    question: "Why must I enter a phone, city and district? What does “blocked by founder” mean?",
    answer:
      "Every account needs a phone number, and developers and sales agents also need their city and district so work can be filtered by area on the Team page. When the founder deactivates someone, the account is blocked by the founder: managers cannot reactivate it, edit it, reset its password or change its email. Only the founder can unblock it, and every change is in the audit log.",
    keywords: ["phone", "city", "district", "area", "profile", "blocked", "unblock", "deactivated", "founder block"],
    roles: ["manager", "founder", "sales", "developer"],
    link: { href: "/settings", label: "Update my profile" },
  },
  {
    id: "mgr-two-developers",
    question: "Can two developers work on one project?",
    answer:
      "Yes. On the project page choose “Assign developers”, pick a lead developer and an optional second developer. The list shows each person's unfinished projects; full developers are greyed out. A developer stays busy until the project is completed or cancelled. The founder sets the limit in Settings.",
    keywords: ["two developers", "second developer", "co developer", "team", "capacity", "busy", "available developer"],
    roles: ["manager", "founder"],
    link: { href: "/projects?status=awaiting_assignment", label: "Projects waiting for a developer" },
  },
  {
    id: "payment-safety",
    question: "Why can't I deliver or complete this project?",
    answer:
      "A project can be delivered or completed only after the client pays through the official payment link and no payment request is still open. Nobody can mark a payment paid by hand. Only the founder can override, with a written reason that goes to the audit log. If anyone asks a client to pay in cash or to a personal account, report it to the founder.",
    keywords: ["deliver", "complete", "locked", "payment check", "paid", "cash", "personal upi", "scam", "fraud", "override"],
    roles: ["manager", "founder", "sales", "developer"],
    link: { href: "/payments/concerns", label: "Payment rules & reporting" },
  },
  {
    id: "mgr-payment-request",
    question: "How do I ask the client for a payment?",
    answer:
      "On the project page choose “Request payment”, enter the amount and type (advance, milestone or final). The founder must approve it before a Razorpay payment link is created. After approval, copy the link from the payment page and share it with the client.",
    keywords: ["payment request", "request payment", "invoice", "payment link", "advance", "collect", "charge", "razorpay"],
    roles: ["manager", "founder"],
    related: ["payment-confirmed", "refund-how"],
  },
  // ------------------------------------------------------- payments/founder
  {
    id: "payment-confirmed",
    question: "How do I know a payment really succeeded?",
    answer:
      "A payment is marked Paid only after Razorpay sends a digitally signed confirmation that the server verifies, and the amount and currency match the request. A customer's screenshot or a browser redirect is never treated as proof. Nobody can mark a payment as paid by hand.",
    keywords: ["paid", "confirmed", "verify", "proof", "screenshot", "success", "succeeded", "payment status"],
    roles: ["manager", "founder"],
    related: ["payment-failed"],
  },
  {
    id: "payment-failed",
    question: "A payment failed or looks wrong. What happens?",
    answer:
      "Failed attempts, amount or currency mismatches, disputes and failed refunds automatically open a Payment issue so someone investigates. Assign it, add notes, and resolve it with a summary once fixed.",
    keywords: ["failed", "failure", "wrong amount", "mismatch", "dispute", "problem", "declined"],
    roles: ["manager", "founder"],
    link: { href: "/issues", label: "Open payment issues" },
  },
  {
    id: "refund-how",
    question: "How do refunds work?",
    answer:
      "A manager or the founder raises a refund request with an amount and reason. Only the founder can approve it. After approval the refund is sent to Razorpay, and it shows as Refunded only once Razorpay confirms it. Only one open refund request is allowed per payment, which prevents double refunds.",
    keywords: ["refund", "refunds", "money back", "return money", "reverse", "cancel payment"],
    roles: ["manager", "founder"],
    link: { href: "/refunds", label: "Open refunds" },
  },
  {
    id: "simulated-mode",
    question: "What does “SIMULATED — no real money” mean?",
    answer:
      "The portal is running without live Razorpay keys. Payment links and events are simulated for training and testing only; no money moves. The founder must configure Razorpay keys (test first, then live) to collect real payments.",
    keywords: ["simulated", "simulation", "test mode", "fake", "demo", "no real money"],
    roles: ["manager", "founder"],
  },
  {
    id: "founder-invite",
    question: "How do I add a new staff member?",
    answer:
      "Open Team and press “Invite staff”. Enter their name, email, role and optional phone number. They receive an email link to set their own password. You never see or choose their password.",
    keywords: ["invite", "add staff", "new employee", "add user", "create account", "hire", "team"],
    roles: ["founder"],
    related: ["founder-deactivate"],
    link: { href: "/team", label: "Open team" },
  },
  {
    id: "founder-deactivate",
    question: "How do I remove someone's access?",
    answer:
      "On the Team page, edit the person and switch them to Deactivated. They are signed out of the system immediately and cannot sign in again until you reactivate them. Their history is kept. Reassign any projects they were working on.",
    keywords: ["deactivate", "remove", "fire", "block", "disable", "left", "revoke", "suspend"],
    roles: ["founder"],
    related: ["founder-reset-access"],
  },
  {
    id: "founder-reset-access",
    question: "A staff member is locked out. How do I help?",
    answer:
      "On the Team page choose “Send access link” for that person. They receive a secure email to set a new password. For security, passwords are never visible to anyone.",
    keywords: ["locked out", "reset access", "can't login", "staff password", "resend invite"],
    roles: ["founder"],
  },
  {
    id: "founder-audit",
    question: "Where can I see who did what?",
    answer:
      "The Audit log records every important action — submissions, assignments, status changes, payment approvals, refunds, staff changes and maintenance runs — with who did it and when. Audit records cannot be edited or deleted.",
    keywords: ["audit", "log", "history", "who changed", "activity", "trace", "record"],
    roles: ["founder"],
    link: { href: "/audit", label: "Open audit log" },
  },
  // ---------------------------------------------------------------- accounts & founder powers
  {
    id: "accounts-create",
    question: "How do I add a manager, developer, sales agent or client login?",
    answer:
      "Open Team and press “Add account”. Enter the name, email and role, then either type a password (or press Generate) or choose to email an invitation link. The founder can create any role, including managers. Managers can create developer, sales and client accounts. Share the password privately — nobody can view it later, but it can always be changed.",
    keywords: ["add account", "create account", "add user", "add manager", "add developer", "add sales", "email password", "login for", "new staff", "team"],
    roles: ["founder", "manager"],
    related: ["accounts-password", "founder-deactivate"],
    link: { href: "/team", label: "Open team" },
  },
  {
    id: "accounts-password",
    question: "How do I change someone's password or email?",
    answer:
      "On the Team page use “Password” or “Email” next to the person. The founder can change anyone's; a manager can change developer, sales and client accounts. Every change is recorded in the audit log and the person is notified. Existing passwords are never shown to anyone.",
    keywords: ["change password", "reset password", "set password", "change email", "forgot", "locked out", "new password"],
    roles: ["founder", "manager"],
    related: ["accounts-create"],
  },
  {
    id: "founder-view-as",
    question: "How do I see what a manager or developer sees?",
    answer:
      "Use “View as” at the top of the screen (or on the Team page) and pick a manager, developer or sales agent. The portal shows their dashboard, projects and menus exactly as they see them. It is read-only — nothing can be changed while viewing — and “Exit” returns you to your own founder view.",
    keywords: ["view as", "switch profile", "switch", "impersonate", "see as", "manager view", "developer view", "login as"],
    roles: ["founder"],
    related: ["accounts-create"],
  },
  {
    id: "client-access-grant",
    question: "How do I give a customer access to follow their project?",
    answer:
      "Create a client account on the Team page (role “Client”), then press “Projects” next to that client and add their project. The customer signs in at the same login page and sees only their own projects: progress, preview and live links, and their support requests. Internal notes, prices you discussed internally and staff details stay hidden.",
    keywords: ["client login", "customer login", "client access", "grant access", "customer portal", "customer account"],
    roles: ["founder", "manager"],
    related: ["support-desk"],
  },
  {
    id: "support-desk",
    question: "Where are customer bugs and questions?",
    answer:
      "Open Support. Every request from a client — bugs, questions, remote-support requests and change requests — is listed with its status and project. Assign it, reply (use “Internal note” for staff-only comments), and mark it resolved. The Support page also shows a summary report of open requests by type.",
    keywords: ["support", "bug", "bugs", "query", "queries", "ticket", "remote", "customer request", "complaint"],
    roles: ["founder", "manager", "developer", "sales"],
    link: { href: "/support", label: "Open support" },
  },
  {
    id: "leads-enquiries",
    question: "Where do website enquiries go?",
    answer:
      "Every quote request from the public ZEP website appears under Enquiries, along with enquiries the team adds by hand. Each one has a current owner who follows it up, a pipeline stage, a next follow-up date and a full activity history. Managers and the founder see every enquiry; sales agents see the ones they referred, added or now own. When the customer agrees, press “Convert to project” to start a request.",
    keywords: ["enquiry", "enquiries", "lead", "leads", "website form", "quote request", "crm", "pipeline"],
    roles: ["founder", "manager", "sales"],
    related: ["lead-pipeline", "lead-follow-up", "lead-add"],
    link: { href: "/leads", label: "Open enquiries" },
  },
  {
    id: "lead-pipeline",
    question: "What do the enquiry stages mean?",
    answer:
      "New → Contacted → Qualified → Quote sent → Won, or Lost. New means nobody has spoken to the customer yet; logging a call, WhatsApp, email or meeting moves it to Contacted automatically. Qualified means they have a real need and budget, Quote sent means they have our price, and Won means they agreed (converting to a project also marks it Won). Marking an enquiry Lost needs a short reason, and a lost enquiry can be reopened later. Won is final.",
    keywords: ["stage", "stages", "pipeline", "status", "qualified", "quote sent", "won", "lost", "reopen", "contacted"],
    roles: ["founder", "manager", "sales"],
    related: ["lead-follow-up", "leads-enquiries"],
    link: { href: "/leads", label: "Open enquiries" },
  },
  {
    id: "lead-follow-up",
    question: "How do follow-up reminders work?",
    answer:
      "Give every open enquiry a next follow-up date — on the enquiry page, or when you log a call or note. Overdue and due-today follow-ups are listed on your dashboard and under Enquiries → Follow-up → Overdue, and the owner gets one notification each morning. Logging a call, WhatsApp, email or meeting clears a follow-up that was due, unless you set a new date at the same time.",
    keywords: ["follow up", "follow-up", "followup", "reminder", "reminders", "overdue", "due today", "call back", "next date", "remind"],
    roles: ["founder", "manager", "sales"],
    related: ["lead-activity", "lead-pipeline"],
    link: { href: "/leads?due=overdue", label: "Overdue follow-ups" },
  },
  {
    id: "lead-activity",
    question: "How do I record a call or note on an enquiry?",
    answer:
      "Open the enquiry and use the Activity box: choose Call, WhatsApp, Email, Meeting or Note, write what was discussed and optionally pick the next follow-up date. Status changes, owner changes and follow-up dates are added to the history automatically. The history cannot be edited or deleted, so the whole team sees exactly what happened.",
    keywords: ["call", "note", "notes", "activity", "history", "log", "record", "whatsapp", "meeting", "discussed"],
    roles: ["founder", "manager", "sales"],
    related: ["lead-follow-up"],
  },
  {
    id: "lead-owner",
    question: "If an enquiry is reassigned, who gets the credit?",
    answer:
      "The credit never moves. How an enquiry arrived (website, an agent's referral link, or added by staff) and who referred or added it are recorded once and cannot be changed by anyone. A manager can change the current owner — the person who follows it up — and the change is written to the history and the new owner is notified. When it converts, the commission still goes to the original referring agent.",
    keywords: ["reassign", "assign", "owner", "transfer", "credit", "commission", "attribution", "referral", "who owns", "hand over"],
    roles: ["founder", "manager", "sales"],
    related: ["sales-referral", "leads-enquiries"],
  },
  {
    id: "lead-add",
    question: "How do I add an enquiry from a phone call or walk-in?",
    answer:
      "Open Customers and press “Add customer”. Enter the customer's name, phone and what they need, and plan the first follow-up. You are recorded as the person who added it; if you are a sales agent it is also credited to you. Managers can choose who owns it.",
    keywords: ["add enquiry", "new enquiry", "phone call", "walk in", "walk-in", "manual", "create lead", "add lead"],
    roles: ["founder", "manager", "sales"],
    related: ["lead-duplicates"],
    link: { href: "/leads/new", label: "Add customer" },
  },
  {
    id: "lead-duplicates",
    question: "What does “Same phone” on an enquiry mean?",
    answer:
      "The portal compares phone numbers (the last 10 digits, so +91 98765 43210 and 098765 43210 match). If another enquiry has the same number you see a warning on the list, on the enquiry page and while adding one, with a link to the other enquiry. If it belongs to another team member you only see that one exists — ask a manager before contacting the customer so they are not called twice.",
    keywords: ["duplicate", "duplicates", "same phone", "same number", "already exists", "twice", "repeat customer"],
    roles: ["founder", "manager", "sales"],
    related: ["lead-add"],
  },
  {
    id: "sales-referral",
    question: "How do I get credit for customers I bring?",
    answer:
      "Requests you file yourself are credited to you automatically. You can also share your personal referral link from your dashboard — enquiries made through it are credited to you. The first valid agent link a customer opens wins for 30 days; if they later open another agent's link, a manager reviews it instead of moving the credit. Commission details are visible to you, managers and the founder only.",
    keywords: ["referral", "referral link", "credit", "my link", "incentive", "two agents", "other agent"],
    related: ["lead-owner", "earnings-how"],
    roles: ["sales"],
    link: { href: "/dashboard", label: "Open dashboard" },
  },
  {
    id: "earnings-how",
    question: "When do I earn commission and when is it paid?",
    answer:
      "Only when Razorpay confirms the customer's payment — never for a sent link, a partial or a failed payment. New projects allocate the tax-exclusive amount 30% to the referring Sales member, 30% to the founder, 15% to the assigned manager and 25% to assigned developers. The founder share and Sales commission are recorded against the payment and project right away. Developer and manager earnings are credited when the project is completed. If a role has no assigned person, its share stays in the company reserve. Refunds and disputes add reversals. Staff payouts still need a verified UPI ID and follow the configured refund hold and approval process.",
    keywords: ["commission", "earn", "earnings", "when paid", "payout", "my money", "salary", "incentive paid", "refund commission", "share", "25%", "15%"],
    roles: ["sales", "developer", "manager"],
    related: ["sales-referral"],
    link: { href: "/earnings", label: "My earnings" },
  },
  {
    id: "sales-calls",
    question: "How do I use Today's calls?",
    answer:
      "Open Today's calls (or the dashboard). Each client card has a green Call button and a WhatsApp button. After the call, tap what happened: Interested, Call back, No answer, Busy, Not interested or Wrong number. Call back asks for a time and the client comes back on your list then. No answer and Busy come back tomorrow. Not interested closes the client. You can add a short note before tapping. The bar at the top shows how many calls you made today.",
    keywords: ["call", "calls", "call list", "today", "call back", "callback", "interested", "no answer", "busy", "not interested", "wrong number", "tick", "follow up"],
    roles: ["sales"],
    related: ["my-todo"],
    link: { href: "/calls", label: "Today's calls" },
  },
  {
    id: "my-todo",
    question: "Where do I write my own notes or to-do list?",
    answer:
      "On your dashboard, under My to-do list. Type a line and press Add, or tap a ready button like “Gym calls today”. Tap the box to tick it done, or the bin to delete it. Only you can see your list. To keep it clean you can have up to 50 open items, 300 letters each, and add up to 40 a day. Notes about a client go on that client (Add a note on the call card); notes about a project go on the project.",
    keywords: ["note", "notes", "to-do", "todo", "checklist", "tick", "my list", "reminder", "private note", "write a note", "personal list"],
    roles: ["founder", "manager", "sales", "developer"],
    related: ["sales-calls", "tasks-how"],
  },
  {
    id: "tasks-how",
    question: "How do tasks work?",
    answer:
      "The founder and managers can give a task to one person or a whole group (all sales, all developers, everyone). It appears at the top of that person's dashboard and under My tasks, with a red number in the menu. Tap it when it is done — the person who gave it is told. Managers cannot give tasks to the founder.",
    keywords: ["task", "tasks", "assign task", "give task", "work for me", "to do from manager"],
    roles: ["founder", "manager", "sales", "developer"],
    link: { href: "/tasks", label: "Tasks" },
  },
  {
    id: "announcements-how",
    question: "How do announcements work?",
    answer:
      "The founder can send an announcement to everyone (including other founders and clients), to one group, or to one person. Managers can announce to everyone except the founder. It shows at the top of the dashboard until each person taps “Got it”. Mark it Important to show it in red.",
    keywords: ["announcement", "announce", "notice", "news", "broadcast", "message everyone"],
    roles: ["founder", "manager", "sales", "developer"],
    link: { href: "/announcements", label: "Announcements" },
  },
  {
    id: "team-active",
    question: "How do I see who has not been working?",
    answer:
      "Open Who is active (Team section) or look at “Not active for 2+ days” on your dashboard. It lists people who have not opened the app or done any work for 2 days (yellow) or 3+ days (red), with Call and WhatsApp buttons. Managers see sales, developers and other managers; the founder sees everyone.",
    keywords: ["inactive", "not working", "absent", "activity", "who is active", "last seen", "quiet", "idle"],
    roles: ["founder", "manager"],
    link: { href: "/team/activity", label: "Who is active" },
  },
  {
    id: "upi-add",
    question: "How do I add or change my UPI ID for payouts?",
    answer:
      "Open Settings → Payout details (UPI), type your UPI ID (like name@okbank) and the account holder name, then check the ID character by character in the confirmation box and tick that it is yours. A wrong UPI ID can send money to someone else and UPI transfers may not be reversible. A correct-looking format is not proof — the founder verifies the ID before any payout, and a changed ID waits a cooling-off period. Until then your earnings stay held for you, never given to anyone else.",
    keywords: ["upi", "upi id", "vpa", "bank", "payout details", "change upi", "add upi", "held", "not paid", "where is my money"],
    roles: ["founder", "manager", "sales", "developer"],
    related: ["earnings-how"],
    link: { href: "/settings#payout-details", label: "Payout details" },
  },
  {
    id: "payouts-how",
    question: "How do staff payouts work?",
    answer:
      "Staff payouts lists each person's balance from the earnings ledger. A manager or the founder presses Prepare payout, which reserves everything ready for that person. A manager or founder reviews it; only the founder can put or release a hold and initiate or record a transfer. Rejected, cancelled or returned payouts put the earnings back on the balance. Refunds after a payout are taken from the next one. Automatic RazorpayX requests also wait for review before transfer.",
    keywords: ["payout", "pay staff", "pay agent", "commission payout", "utr", "razorpayx", "approve payout", "transfer"],
    roles: ["founder", "manager"],
    link: { href: "/payouts", label: "Staff payouts" },
  },
  // ---------------------------------------------------------------- clients
  {
    id: "client-track",
    question: "How do I follow my website project?",
    answer:
      "Open My projects. You will see the current stage, overall progress, the preview link while we build and the live link once your website is published, plus the design you chose.",
    keywords: ["my project", "progress", "status", "track", "where is", "website ready", "preview", "live"],
    roles: ["client"],
    related: ["client-support", "client-pay"],
    link: { href: "/portal", label: "Open my projects" },
  },
  {
    id: "client-support",
    question: "How do I report a bug or ask a question?",
    answer:
      "Press “New request”, choose Bug, Question, Remote support or Change request, and describe it. You can reply in the same request later. You will get a notification whenever the ZEP team replies.",
    keywords: ["bug", "problem", "issue", "question", "query", "support", "help", "error", "not working", "change"],
    roles: ["client"],
    related: ["client-remote"],
    link: { href: "/portal/support/new", label: "New request" },
  },
  {
    id: "client-remote",
    question: "Can someone help me remotely?",
    answer:
      "Yes. Raise a “Remote support” request and mention a time that suits you. The team will confirm the time and how to connect.",
    keywords: ["remote", "screen share", "call me", "anydesk", "connect", "remote support"],
    roles: ["client"],
  },
  {
    id: "packages-manage",
    question: "How do I set package prices and online checkout?",
    answer:
      "Go to Settings → Packages. Each package has a base price, included pages, optional add-ons and an extra-page price (all in rupees), how GST applies, a delivery estimate and whether customers buy it instantly online or ask for a quote. Every quote and online order is priced by the server from these records. Tick “Pre-approve online payments” only if customers should get a payment link straight away at that price; otherwise you approve each online order in the payment ledger. Changing a price records a new approval; quotes already issued keep their price.",
    keywords: ["package", "packages", "price", "pricing", "gst", "add-on", "addon", "checkout", "buy online", "instant"],
    roles: ["founder"],
    related: ["quotes-how"],
    link: { href: "/settings/packages", label: "Packages" },
  },
  {
    id: "quotes-how",
    question: "How do I send a quote to a customer?",
    answer:
      "Open the enquiry or project and choose “Prepare quote”. Select a package, extra pages and listed add-ons; package prices are fixed and totals are calculated by the server. A manager or the founder approves the quote, then “Create customer link” gives a private link that expires — send it by WhatsApp or email. The customer can accept or decline there. Changing the package or options creates a new version with a reason, and the old link stops working. Once accepted the quote is locked; use “Request payment” to send a normal payment request for founder approval. Accepting a quote is never treated as a payment.",
    keywords: ["quote", "quotation", "proposal", "estimate", "send price", "customer link", "accept", "version", "revise"],
    roles: ["founder", "manager"],
    related: ["packages-manage", "online-orders"],
    link: { href: "/quotes", label: "Quotes" },
  },
  {
    id: "online-orders",
    question: "What happens when a customer buys a package on the website?",
    answer:
      "The website re-prices the order on the server, then creates an enquiry, a submitted project, an accepted (locked) quote and a payment request. If the founder pre-approved online payments for that package, a secure payment link is created immediately; otherwise the founder approves it in the payment ledger first. The order is marked paid only when Razorpay confirms the payment. Online orders show as “Online order” under Quotes and notify managers.",
    keywords: ["online order", "website order", "bought", "purchase", "checkout", "instant"],
    roles: ["founder", "manager"],
    related: ["quotes-how"],
    link: { href: "/quotes", label: "Quotes" },
  },
  {
    id: "client-pay",
    question: "How do I pay?",
    answer:
      "When a payment is due, it appears on your project page with a secure “Pay now” link from our payment provider. Never share card or UPI PIN details with anyone — ZEP staff will never ask for them.",
    keywords: ["pay", "payment", "invoice", "amount due", "upi", "card"],
    roles: ["client"],
  },
];

export const DEFAULT_SUGGESTIONS: Record<Role, string[]> = {
  sales: ["sales-calls", "my-todo", "new-request", "sales-referral", "earnings-how"],
  developer: ["dev-my-work", "templates-developer", "dev-share-link", "dev-progress", "dev-review"],
  manager: ["mgr-review", "mgr-assign", "tasks-how", "team-active", "leads-enquiries"],
  founder: ["accounts-create", "announcements-how", "team-active", "refund-how", "founder-view-as"],
  client: ["client-track", "client-support", "client-remote", "client-pay"],
};
