/**
 * Project lifecycle. This table is mirrored by `private.project_transition_allowed`
 * in supabase/migrations; tests/db/transitions.test.ts checks both agree for
 * every (from, to, actor) combination.
 */
export const PROJECT_STATUSES = [
  "draft",
  "submitted",
  "manager_review",
  "awaiting_assignment",
  "assigned",
  "in_progress",
  "internal_review",
  "revision_requested",
  "ready_for_delivery",
  "delivered",
  "completed",
  "on_hold",
  "cancelled",
] as const;

export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

export const STATUS_LABELS: Record<ProjectStatus, string> = {
  draft: "Draft",
  submitted: "Request received",
  manager_review: "Checking request",
  awaiting_assignment: "Needs developer",
  assigned: "Assigned",
  in_progress: "Building website",
  internal_review: "Preview review",
  revision_requested: "Changes requested",
  ready_for_delivery: "Preview approved",
  delivered: "Website handed over",
  completed: "Completed",
  on_hold: "On hold",
  cancelled: "Cancelled",
};

export const STATUS_DESCRIPTIONS: Record<ProjectStatus, string> = {
  draft: "Being prepared by sales. Not visible to the delivery team yet.",
  submitted: "Sent to managers. Waiting for a requirements review.",
  manager_review: "A manager is checking the requirements.",
  awaiting_assignment: "Requirements approved. Waiting for a developer.",
  assigned: "A developer has been assigned and will start soon.",
  in_progress: "The developer is building the website.",
  internal_review: "Work is ready and a manager is reviewing it.",
  revision_requested: "Changes were requested. The developer is updating the site.",
  ready_for_delivery: "Preview approved. The remaining balance must be confirmed before live handover.",
  delivered: "The client has the live website.",
  completed: "Project closed.",
  on_hold: "Paused. Will resume from the previous stage.",
  cancelled: "Cancelled. No further work.",
};

/** Plain-language stages shown to customers in the portal. */
export const CLIENT_STATUS_LABELS: Record<ProjectStatus, string> = {
  draft: "Request being prepared",
  submitted: "Request received",
  manager_review: "Checking your requirements",
  awaiting_assignment: "Getting ready to start",
  assigned: "Developer assigned",
  in_progress: "Website being built",
  internal_review: "Quality check",
  revision_requested: "Making updates",
  ready_for_delivery: "Preview ready",
  delivered: "Website handed over",
  completed: "Project complete",
  on_hold: "Waiting for an update",
  cancelled: "Cancelled",
};

export const CLIENT_STATUS_DESCRIPTIONS: Record<ProjectStatus, string> = {
  draft: "Your request is being completed before it is sent to the project team.",
  submitted: "Your request has reached the team. We are checking the details and confirming the booking payment.",
  manager_review: "We are checking your requirements and confirming the next steps.",
  awaiting_assignment: "Your booking payment is confirmed. We are preparing the project for the developer.",
  assigned: "A developer has been assigned to your website.",
  in_progress: "Your developer is building the website. Progress updates will appear here.",
  internal_review: "The team is checking the preview before sharing it with you.",
  revision_requested: "The developer is working on the requested updates.",
  ready_for_delivery:
    "Your approved preview is ready. Pay the remaining balance below; we will hand over the live website after the payment is confirmed.",
  delivered: "The final payment is confirmed and your live website has been handed over.",
  completed: "Your website project is complete. You can contact support if you need help.",
  on_hold: "The project is paused. The team will contact you with an update.",
  cancelled: "This project has been cancelled. Contact the team if you need help.",
};

/** What this person should do next — used on dashboards and project pages. */
export function projectNextStep(
  status: ProjectStatus,
  role: "founder" | "manager" | "sales" | "developer" | "client",
): { title: string; body: string } {
  const manager = role === "founder" || role === "manager";
  if (status === "draft") {
    return role === "sales" || manager
      ? { title: "Finish the request", body: "Check the client's details, design and pages, then submit it to managers." }
      : { title: "Waiting on sales", body: "This request is still being prepared and is not with the delivery team yet." };
  }
  if (status === "submitted" || status === "manager_review") {
    return manager
      ? {
          title: "Review this request",
          body: "Check the requirements. Assign a developer, or send it back to sales if something is missing.",
        }
      : { title: "Waiting on a manager", body: "A manager will review the request and assign a developer." };
  }
  if (status === "awaiting_assignment") {
    return manager
      ? { title: "Assign a developer", body: "Pick a developer who has capacity, then they can start building." }
      : { title: "Waiting for a developer", body: "Requirements are approved. A manager will assign someone to build the site." };
  }
  if (status === "assigned") {
    return role === "developer" || manager
      ? {
          title: "Start building",
          body: "Open the brief, follow the chosen design, and mark the project In progress when you begin.",
        }
      : { title: "Developer assigned", body: "Work should start shortly. You will see progress updates here." };
  }
  if (status === "in_progress") {
    return role === "developer" || manager
      ? {
          title: "Build and share a preview",
          body: "Push your work to the company GitHub repo, add its link and a preview link, then send it for review. A preview is not a live website.",
        }
      : {
          title: "Website is being built",
          body: "The developer is working. A preview link will appear here when it is ready to look at.",
        };
  }
  if (status === "internal_review") {
    return manager
      ? { title: "Review the preview", body: "Open the preview link. Approve for delivery, or request changes with a note." }
      : { title: "Internal review", body: "A manager is checking the preview before the client sees the finished site." };
  }
  if (status === "revision_requested") {
    return role === "developer" || manager
      ? { title: "Make the requested changes", body: "Read the revision note, update the preview, then send it back for review." }
      : { title: "Changes in progress", body: "The developer is updating the site from the latest feedback." };
  }
  if (status === "ready_for_delivery") {
    return manager
      ? {
          title: "Collect the final payment",
          body: "The final payment link is created after preview approval. Once the provider confirms payment, add the live URL and mark the project delivered.",
        }
      : {
          title: "Preview approved",
          body: "The client can see the preview. The live website is handed over after the final payment is confirmed.",
        };
  }
  if (status === "delivered") {
    return manager
      ? {
          title: "Close when the client is happy",
          body: "Mark completed after handover. Keep support requests on the support desk.",
        }
      : { title: "Website handed over", body: "The live link is the published site. Use support if you need a change." };
  }
  if (status === "completed")
    return { title: "Project closed", body: "No further build work. Support requests still go to the support desk." };
  if (status === "on_hold")
    return { title: "Paused", body: "Work will resume from the previous stage when a manager takes it off hold." };
  return { title: "Cancelled", body: "No further work on this request." };
}

/** The main path, used for the progress indicator. */
export const STATUS_PATH: ProjectStatus[] = [
  "draft",
  "submitted",
  "manager_review",
  "awaiting_assignment",
  "assigned",
  "in_progress",
  "internal_review",
  "ready_for_delivery",
  "delivered",
  "completed",
];

export const TERMINAL_STATUSES: ProjectStatus[] = ["completed", "cancelled"];

/** Statuses that can be paused or cancelled by a manager. */
export const ACTIVE_STATUSES: ProjectStatus[] = [
  "submitted",
  "manager_review",
  "awaiting_assignment",
  "assigned",
  "in_progress",
  "internal_review",
  "revision_requested",
  "ready_for_delivery",
  "delivered",
];

export type TransitionActor = "sales_owner" | "developer_assignee" | "manager" | "founder";

export interface TransitionRule {
  from: ProjectStatus[];
  to: ProjectStatus;
  actors: TransitionActor[];
  /** A short explanation is mandatory (stored in the status history). */
  requiresNote?: boolean;
  /** Extra data that must exist before the transition. */
  requires?: "preview_or_live_url" | "preview_and_repo_for_staged_project" | "live_url";
  /** Performed by a dedicated action, not the generic status buttons. */
  dedicatedAction?: "submit" | "assign";
  /** Only valid when resuming to the status saved before the hold. */
  resumeOnly?: boolean;
  label: string;
}

const STAFF: TransitionActor[] = ["manager", "founder"];

export const TRANSITION_RULES: TransitionRule[] = [
  { from: ["draft"], to: "submitted", actors: ["sales_owner", ...STAFF], dedicatedAction: "submit", label: "Submit to managers" },
  { from: ["draft"], to: "cancelled", actors: ["sales_owner", ...STAFF], label: "Discard draft" },
  { from: ["submitted"], to: "manager_review", actors: STAFF, label: "Start review" },
  { from: ["submitted", "manager_review"], to: "awaiting_assignment", actors: STAFF, label: "Approve requirements" },
  { from: ["submitted", "manager_review"], to: "draft", actors: STAFF, requiresNote: true, label: "Return to sales" },
  {
    from: ["submitted", "manager_review", "awaiting_assignment"],
    to: "assigned",
    actors: STAFF,
    dedicatedAction: "assign",
    label: "Assign developer",
  },
  { from: ["assigned"], to: "in_progress", actors: ["developer_assignee", ...STAFF], label: "Start work" },
  { from: ["revision_requested"], to: "in_progress", actors: ["developer_assignee", ...STAFF], label: "Resume work" },
  {
    from: ["in_progress", "revision_requested"],
    to: "internal_review",
    actors: ["developer_assignee", ...STAFF],
    requires: "preview_and_repo_for_staged_project",
    label: "Ready for internal review",
  },
  {
    from: ["internal_review", "ready_for_delivery", "delivered"],
    to: "revision_requested",
    actors: STAFF,
    requiresNote: true,
    label: "Request revisions",
  },
  { from: ["internal_review"], to: "ready_for_delivery", actors: STAFF, label: "Approve for delivery" },
  { from: ["ready_for_delivery"], to: "delivered", actors: STAFF, requires: "live_url", label: "Mark delivered" },
  { from: ["delivered"], to: "completed", actors: STAFF, label: "Mark completed" },
  { from: ACTIVE_STATUSES, to: "on_hold", actors: STAFF, requiresNote: true, label: "Put on hold" },
  ...ACTIVE_STATUSES.map<TransitionRule>((status) => ({
    from: ["on_hold"],
    to: status,
    actors: STAFF,
    resumeOnly: true,
    label: "Resume",
  })),
  { from: [...ACTIVE_STATUSES, "on_hold"], to: "cancelled", actors: STAFF, requiresNote: true, label: "Cancel project" },
];

export function findTransitionRule(from: ProjectStatus, to: ProjectStatus, actor: TransitionActor) {
  return TRANSITION_RULES.find((r) => r.to === to && r.from.includes(from) && r.actors.includes(actor));
}

export function isTransitionAllowed(from: ProjectStatus, to: ProjectStatus, actor: TransitionActor): boolean {
  return findTransitionRule(from, to, actor) !== undefined;
}

export interface ProjectTransitionContext {
  status: ProjectStatus;
  statusBeforeHold: ProjectStatus | null;
  previewUrl: string | null;
  repoUrl?: string | null;
  liveUrl: string | null;
  /**
   * Why delivery/completion is blocked for payment reasons (mirrors
   * private.payment_clearance), or null/undefined when cleared.
   */
  paymentBlock?: string | null;
  paymentPlanVersion?: 0 | 1;
}

export interface AvailableTransition {
  to: ProjectStatus;
  label: string;
  requiresNote: boolean;
  blockedReason: string | null;
  destructive: boolean;
}

/** Transitions the given actor may trigger from the generic status controls. */
export function availableTransitions(ctx: ProjectTransitionContext, actor: TransitionActor | null): AvailableTransition[] {
  if (!actor) return [];
  const result: AvailableTransition[] = [];
  for (const rule of TRANSITION_RULES) {
    if (rule.dedicatedAction) continue;
    if (!rule.from.includes(ctx.status) || !rule.actors.includes(actor)) continue;
    if (rule.resumeOnly && rule.to !== ctx.statusBeforeHold) continue;
    let blockedReason: string | null = null;
    if (rule.requires === "preview_or_live_url" && !ctx.previewUrl && !ctx.liveUrl) {
      blockedReason = "Add a preview or live URL first.";
    }
    if (rule.requires === "preview_and_repo_for_staged_project") {
      const missing: string[] = [];
      if (ctx.paymentPlanVersion === 1 && !ctx.repoUrl) missing.push("Add the company GitHub repo link first.");
      if (ctx.paymentPlanVersion === 1 ? !ctx.previewUrl : !ctx.previewUrl && !ctx.liveUrl) {
        missing.push(ctx.paymentPlanVersion === 1 ? "Add the preview link first." : "Add a preview or live URL first.");
      }
      if (missing.length) blockedReason = missing.join(" ");
    }
    if (rule.requires === "live_url" && !ctx.liveUrl) {
      blockedReason = "Add the live URL first.";
    }
    const paymentGated = (rule.to === "delivered" || rule.to === "completed") && Boolean(ctx.paymentBlock);
    const stagedPaymentLocked = paymentGated && ctx.paymentPlanVersion === 1;
    if (stagedPaymentLocked) {
      blockedReason = [blockedReason, `${ctx.paymentBlock}. The full balance must be confirmed before handover.`]
        .filter(Boolean)
        .join(" ");
    } else if (paymentGated && actor !== "founder" && !blockedReason) {
      blockedReason = `${ctx.paymentBlock}. Only the founder can override this.`;
    }
    result.push({
      to: rule.to,
      label: rule.label,
      // Older contracts retain the audited founder override. New contracts
      // cannot be handed over until provider-confirmed in full.
      requiresNote:
        (Boolean(rule.requiresNote) && !(rule.to === "cancelled" && ctx.status === "draft")) ||
        (paymentGated && actor === "founder" && ctx.paymentPlanVersion !== 1),
      blockedReason,
      destructive: rule.to === "cancelled",
    });
  }
  return result;
}

export function statusProgressIndex(status: ProjectStatus): number {
  if (status === "revision_requested") return STATUS_PATH.indexOf("in_progress");
  return STATUS_PATH.indexOf(status);
}
