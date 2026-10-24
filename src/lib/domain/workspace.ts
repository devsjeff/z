/**
 * Labels and limits for the team workspace: notes, tasks, announcements,
 * call outcomes and activity. The rules are enforced in the database
 * (supabase/migrations/20261106000100_team_workspace.sql); keep these in sync.
 */

export const NOTE_LIMITS = { maxLength: 300, maxOpen: 50, perDay: 40 } as const;

/** One-tap to-dos for the sales checklist ("calls today"). */
export const SALES_QUICK_TODOS = [
  "Gym calls today",
  "Restaurant calls today",
  "Clinic calls today",
  "Salon calls today",
  "School / coaching calls today",
  "Shop calls today",
  "Follow up yesterday's calls",
] as const;

export const DEVELOPER_QUICK_TODOS = ["Share preview link", "Update progress", "Ask manager about content", "Test on phone"] as const;

/** Calls a sales person aims to make in a day (shown as a progress bar). */
export const DAILY_CALL_GOAL = 20;

export const CALL_OUTCOMES = ["interested", "call_back", "no_answer", "busy", "not_interested", "wrong_number"] as const;
export type CallOutcome = (typeof CALL_OUTCOMES)[number];

export const CALL_OUTCOME_LABELS: Record<CallOutcome, string> = {
  interested: "Interested",
  call_back: "Call back",
  no_answer: "No answer",
  busy: "Busy",
  not_interested: "Not interested",
  wrong_number: "Wrong number",
};

/** What happens after each outcome, in plain words (shown under the buttons). */
export const CALL_OUTCOME_HELP: Record<CallOutcome, string> = {
  interested: "Moves to Interested. Send the price next.",
  call_back: "Pick a time. It comes back on your list then.",
  no_answer: "Try again tomorrow.",
  busy: "Try again tomorrow.",
  not_interested: "Closes this client.",
  wrong_number: "Closes this client.",
};

export function isCallOutcome(v: unknown): v is CallOutcome {
  return typeof v === "string" && (CALL_OUTCOMES as readonly string[]).includes(v);
}

export const TASK_AUDIENCES = ["person", "all_staff", "managers", "sales", "developers"] as const;
export type TaskAudience = (typeof TASK_AUDIENCES)[number];
export const TASK_AUDIENCE_LABELS: Record<TaskAudience, string> = {
  person: "One person",
  all_staff: "Whole team",
  managers: "All managers",
  sales: "All sales",
  developers: "All developers",
};

export const ANNOUNCEMENT_AUDIENCES = ["everyone", "managers", "sales", "developers", "clients", "person"] as const;
export type AnnouncementAudience = (typeof ANNOUNCEMENT_AUDIENCES)[number];
export const ANNOUNCEMENT_AUDIENCE_LABELS: Record<AnnouncementAudience, string> = {
  everyone: "Everyone in the team",
  managers: "Managers",
  sales: "Sales team",
  developers: "Developers",
  clients: "All clients",
  person: "One person",
};

/** A manager's "everyone" never reaches founders (the database enforces this too). */
export function announcementAudienceHint(audience: AnnouncementAudience, creatorIsFounder: boolean): string {
  if (audience === "everyone") return creatorIsFounder ? "All founders, managers, sales and developers." : "All managers, sales and developers (not the founder).";
  if (audience === "clients") return "Every client login sees it on their portal.";
  return "";
}

/** How worried to be about someone who has not used the app for a while. */
export function idleLevel(days: number): "ok" | "watch" | "quiet" {
  if (days >= 3) return "quiet";
  if (days >= 2) return "watch";
  return "ok";
}

/** Digits only, last 10 — so "+91 98765 43210" and "9876543210" match. */
export function phoneDigits(value: string | null | undefined): string {
  return (value ?? "").replace(/\D/g, "").slice(-10);
}

/** Does a person match a search for name, email, phone, city or id? */
export function personMatches(p: { full_name: string; email: string; phone?: string | null; city?: string | null; district?: string | null; id: string }, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const digits = q.replace(/\D/g, "");
  if (digits.length >= 4 && phoneDigits(p.phone).includes(digits.slice(-10))) return true;
  const hay = `${p.full_name} ${p.email} ${p.phone ?? ""} ${p.id} ${p.city ?? ""} ${p.district ?? ""}`.toLowerCase();
  return q.split(/\s+/).every((word) => hay.includes(word));
}

/** Dashboard feedback questions (keys match public.submit_app_feedback). */
export const FEEDBACK_KEYS = ["next_action", "find_details", "payment_status", "project_stage", "labels"] as const;
export type FeedbackKey = (typeof FEEDBACK_KEYS)[number];
export const FEEDBACK_QUESTIONS: Record<FeedbackKey, { en: string; hi: string }> = {
  next_action: { en: "Is the next action clear?", hi: "अगला काम क्या है, क्या साफ़ दिखता है?" },
  find_details: { en: "Are client and project details easy to find?", hi: "क्लाइंट और प्रोजेक्ट की जानकारी आसानी से मिलती है?" },
  payment_status: { en: "Is the payment status easy to understand?", hi: "पेमेंट की स्थिति आसानी से समझ आती है?" },
  project_stage: { en: "Can you see the current stage of each project?", hi: "हर प्रोजेक्ट किस स्टेप पर है, दिखता है?" },
  labels: { en: "Are menu names and buttons easy to understand?", hi: "मेन्यू के नाम और बटन आसानी से समझ आते हैं?" },
};
