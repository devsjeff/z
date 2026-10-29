"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { actionUser, dbErrorMessage, fail, ok, type ActionResult } from "@/lib/actions";
import { fieldErrors, intakeDraftSchema, PRIORITIES, toRpcPayload } from "@/lib/validation/intake";
import { PROJECT_STATUSES } from "@/lib/domain/project-status";
import { authEmailRedirect } from "@/lib/app-url";
import { isSafeGithubRepoUrl, isSafeHttpsUrl } from "@/lib/domain/urls";
import { getAppOrigin } from "@/lib/app-url";
import { zepPayPage } from "@/lib/domain/payments";
import { createLinkForPayment } from "@/lib/payments/service";
import { defaultClientPassword } from "@/lib/domain/contact";
import { FIRST_PASSWORD_FLAG } from "@/lib/auth/first-password";
import {
  ALLOWED_UPLOAD_TYPES,
  ASSET_BUCKET,
  ASSET_KINDS,
  buildAssetPath,
  isAllowedMimeType,
  MAX_ASSETS_PER_PROJECT,
  projectIdFromAssetPath,
  sanitizeFileName,
  validateUploadMeta,
} from "@/lib/domain/uploads";
import { inspectStoredObject, removeStoredObjects } from "@/lib/storage";

const uuid = z.uuid();

// ---------------------------------------------------------------------------
// Intake
// ---------------------------------------------------------------------------

export async function saveDraftAction(projectId: string | null, input: unknown): Promise<ActionResult<{ projectId: string }>> {
  const auth = await actionUser("project.create");
  if (auth.error) return auth.error;
  if (projectId !== null && !uuid.safeParse(projectId).success) return fail("Invalid project.");
  const parsed = intakeDraftSchema.safeParse(input);
  if (!parsed.success) return fail("Please fix the highlighted fields.", fieldErrors(parsed.error));

  const payload = toRpcPayload(parsed.data);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("save_project_draft", {
    p_project_id: projectId,
    p_client: payload.client,
    p_project: payload.project,
    p_pages: payload.pages,
  });
  if (error) return fail(dbErrorMessage(error, "save_project_draft"));
  return ok({ projectId: data as string }, "Draft saved");
}

export async function submitProjectAction(
  projectId: string,
): Promise<ActionResult<{
  paymentId: string;
  paymentUrl: string;
  amount: number;
  currency: string;
  clientInviteSent: boolean;
  /** "phone": signs in with the phone number as first password; "email": set-password email; "existing": already had an account. */
  clientAccess: "phone" | "email" | "existing";
} | undefined>> {
  const auth = await actionUser("project.create");
  if (auth.error) return auth.error;
  if (!uuid.safeParse(projectId).success) return fail("Invalid project.");
  const supabase = await createClient();

  if (auth.user.role === "sales") {
    const { data: setupData, error: setupError } = await supabase.rpc("get_sales_client_setup", { p_project_id: projectId });
    if (setupError || !setupData) return fail(dbErrorMessage(setupError, "get_sales_client_setup"));
    const clientSetup = z.object({
      email: z.email(),
      full_name: z.string().trim().min(1).max(120),
      phone: z.string().min(1),
      existing_user_id: z.uuid().nullable(),
    }).safeParse(setupData);
    if (!clientSetup.success) return fail("The client's account details are incomplete. Correct the email and phone before creating the booking link.");

    const { data: project } = await supabase
      .from("projects")
      .select("id, status, sales_agent_id, design_mode, template_snapshot")
      .eq("id", projectId)
      .maybeSingle();
    if (!project || project.sales_agent_id !== auth.user.id) return fail("Project not found.");
    if (!(["template", "custom"] as const).includes(project.design_mode as "template" | "custom")) {
      return fail("Choose a fixed-price website design before asking the client to pay. For a different custom scope, choose ‘Ask management to call’.");
    }

    const { data: paymentId, error: paymentError } = await supabase.rpc("request_sales_booking_payment", { p_project_id: projectId });
    if (paymentError || !paymentId) return fail(dbErrorMessage(paymentError, "request_sales_booking_payment"));
    const link = await createLinkForPayment(paymentId as string, auth.user.id);
    revalidatePath(`/projects/${projectId}`);
    revalidatePath(`/payments/${paymentId}`);
    revalidatePath("/dashboard");
    if (!link.ok) {
      return fail(`The fixed price is saved, but the secure payment link is not ready. Do not ask the client to pay yet. ${link.error}`);
    }
    const admin = createAdminClient();
    let clientUserId = clientSetup.data.existing_user_id;
    let clientInviteSent = false;
    let clientAccess: "phone" | "email" | "existing" = "existing";
    if (!clientUserId) {
      const alreadyExists = (error: { message: string } | null) => /already|registered|exists/i.test(error?.message ?? "");
      const EXISTS_MESSAGE = "An account already exists for this email but is not linked to a client profile. Ask a manager to resolve it before sharing the payment link.";
      // First password = the client's phone number (digits only). The client is asked to change it after signing in.
      const firstPassword = defaultClientPassword(clientSetup.data.phone);
      const created = firstPassword
        ? await admin.auth.admin.createUser({
          email: clientSetup.data.email,
          password: firstPassword,
          email_confirm: true,
          user_metadata: { full_name: clientSetup.data.full_name },
          app_metadata: { [FIRST_PASSWORD_FLAG]: true },
        })
        : null;
      if (created?.data.user) {
        clientUserId = created.data.user.id;
        clientAccess = "phone";
      } else {
        if (created?.error && alreadyExists(created.error)) return fail(EXISTS_MESSAGE);
        if (created?.error) console.error("[projects] phone-password client account refused; sending an invitation instead", { status: created.error.status });
        // Fallback (invalid phone or the auth password policy refused digits-only): the client sets a password from email.
        const { data: invitation, error: invitationError } = await admin.auth.admin.inviteUserByEmail(clientSetup.data.email, {
          redirectTo: await authEmailRedirect(),
          data: { full_name: clientSetup.data.full_name },
        });
        if (invitationError || !invitation.user) {
          return fail(alreadyExists(invitationError) || invitationError?.status === 422
            ? EXISTS_MESSAGE
            : "The booking link is ready, but the client account invitation could not be sent. Check the Supabase email settings, then retry before sharing.");
        }
        clientUserId = invitation.user.id;
        clientAccess = "email";
      }
      const { error: profileError } = await admin.rpc("create_staff_profile", {
        p_user_id: clientUserId,
        p_email: clientSetup.data.email,
        p_full_name: clientSetup.data.full_name,
        p_role: "client",
        p_phone: clientSetup.data.phone,
        p_created_by: auth.user.id,
      });
      if (profileError) {
        const { data: attached } = await admin.from("profiles").select("id").eq("id", clientUserId).maybeSingle();
        if (!attached) await admin.auth.admin.deleteUser(clientUserId);
        console.error("[projects] client profile creation failed", { code: profileError.code });
        return fail("The booking link is ready, but the client account could not be set up. Ask a manager to check the account before sharing.");
      }
      clientInviteSent = clientAccess === "email";
    }

    const { error: accessError } = await supabase.rpc("grant_sales_client_project_access", {
      p_project_id: projectId,
      p_user_id: clientUserId,
    });
    if (accessError) {
      console.error("[projects] client project access grant failed", { code: accessError.code });
      return fail("The booking link and client account are ready, but portal access could not be granted. Do not share the link yet; retry or ask a manager for help.");
    }
    const origin = await getAppOrigin();
    return ok(
      {
        paymentId: paymentId as string,
        paymentUrl: zepPayPage(origin, paymentId as string),
        amount: link.amount,
        currency: link.currency,
        clientInviteSent,
        clientAccess,
      },
      clientAccess === "phone"
        ? `Booking link ready and client account created for ${clientSetup.data.email}. First password: the client's phone number (digits only).`
        : clientAccess === "email"
          ? `Booking link ready and client invitation sent to ${clientSetup.data.email}. The client sets their own password; the project appears in their private portal.`
          : `Booking link ready and linked to the existing client account. The project is now visible in their private portal.`,
    );
  }

  const { error } = await supabase.rpc("submit_project", { p_project_id: projectId });
  if (error) return fail(dbErrorMessage(error, "submit_project"));
  return ok(undefined, "Request submitted to managers");
}

export async function correctRequirementsAction(projectId: string, input: unknown, reason: string): Promise<ActionResult> {
  const auth = await actionUser("project.correct");
  if (auth.error) return auth.error;
  if (!uuid.safeParse(projectId).success) return fail("Invalid project.");
  const parsed = intakeDraftSchema.safeParse(input);
  if (!parsed.success) return fail("Please fix the highlighted fields.", fieldErrors(parsed.error));
  if (reason.trim().length < 3) return fail("Explain why the requirements are being corrected.");

  const payload = toRpcPayload(parsed.data);
  const supabase = await createClient();
  const { error } = await supabase.rpc("update_project_requirements", {
    p_project_id: projectId,
    p_client: payload.client,
    p_project: payload.project,
    p_pages: payload.pages,
    p_reason: reason.trim().slice(0, 1000),
  });
  if (error) return fail(dbErrorMessage(error, "update_project_requirements"));
  return ok(undefined, "Requirements corrected — change recorded");
}

// ---------------------------------------------------------------------------
// Uploads: signed upload URL → browser uploads directly → server verifies
// ---------------------------------------------------------------------------

const uploadRequestSchema = z.object({
  name: z.string().min(1).max(200),
  size: z.number().int(),
  type: z.string().max(100),
});

/** Authorise the upload and issue a one-time signed upload URL for a server-chosen path. */
export async function createUploadUrlAction(
  projectId: string,
  meta: unknown,
): Promise<ActionResult<{ path: string; token: string }>> {
  const auth = await actionUser("project.upload");
  if (auth.error) return auth.error;
  if (!uuid.safeParse(projectId).success) return fail("Invalid project.");
  const parsed = uploadRequestSchema.safeParse(meta);
  if (!parsed.success) return fail("Invalid file.");
  const metaError = validateUploadMeta(parsed.data);
  if (metaError) return fail(metaError);
  if (!isAllowedMimeType(parsed.data.type)) return fail("File type not allowed.");

  // Authorisation uses the user's own client, so RLS decides visibility.
  const supabase = await createClient();
  const { data: project } = await supabase
    .from("projects")
    .select("id, status, sales_agent_id")
    .eq("id", projectId)
    .maybeSingle();
  if (!project) return fail("Project not found.");
  if (auth.user.role === "sales" && project.sales_agent_id !== auth.user.id) return fail("You cannot upload to this project.");
  if (project.status === "completed" || project.status === "cancelled") return fail("Files cannot be added to a closed project.");
  const { count } = await supabase
    .from("project_assets")
    .select("id", { count: "exact", head: true })
    .eq("project_id", projectId);
  if ((count ?? 0) >= MAX_ASSETS_PER_PROJECT) return fail(`A project can have at most ${MAX_ASSETS_PER_PROJECT} files.`);

  const path = buildAssetPath(projectId, crypto.randomUUID(), parsed.data.type);
  const admin = createAdminClient();
  const { data, error } = await admin.storage.from(ASSET_BUCKET).createSignedUploadUrl(path);
  if (error || !data) {
    console.error("[upload] could not create signed upload url", { message: error?.message });
    return fail("Uploads are unavailable right now. Please try again later.");
  }
  return ok({ path: data.path, token: data.token });
}

const confirmSchema = z.object({
  projectId: z.uuid(),
  path: z.string(),
  kind: z.enum(ASSET_KINDS),
  originalName: z.string().min(1).max(200),
});

/** Verify the stored object's real content, then register it (or delete it). */
export async function confirmUploadAction(input: unknown): Promise<ActionResult<{ assetId: string }>> {
  const auth = await actionUser("project.upload");
  if (auth.error) return auth.error;
  const parsed = confirmSchema.safeParse(input);
  if (!parsed.success) return fail("Invalid upload.");
  const { projectId, path, kind, originalName } = parsed.data;
  if (projectIdFromAssetPath(path) !== projectId) return fail("Invalid upload location.");

  const inspected = await inspectStoredObject(path);
  const expectedExt = path.split(".").pop();
  const realExt = inspected?.mime ? ALLOWED_UPLOAD_TYPES[inspected.mime] : null;
  if (!inspected || !inspected.mime || realExt !== expectedExt) {
    await removeStoredObjects([path]);
    return fail(`"${sanitizeFileName(originalName)}" is not a valid PNG, JPG, WebP, GIF or PDF file.`);
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("register_project_asset", {
    p_project_id: projectId,
    p_kind: kind,
    p_storage_path: path,
    p_original_name: sanitizeFileName(originalName),
    p_mime_type: inspected.mime,
    p_size_bytes: inspected.size,
  });
  if (error) {
    await removeStoredObjects([path]);
    return fail(dbErrorMessage(error, "register_project_asset"));
  }
  return ok({ assetId: data as string }, "File uploaded");
}

export async function removeAssetAction(assetId: string): Promise<ActionResult> {
  const auth = await actionUser("project.upload");
  if (auth.error) return auth.error;
  if (!uuid.safeParse(assetId).success) return fail("Invalid file.");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("remove_project_asset", { p_asset_id: assetId });
  if (error) return fail(dbErrorMessage(error, "remove_project_asset"));
  const result = await removeStoredObjects([data as string]);
  if (result.error) console.error("[upload] storage removal failed; the weekly cleanup will retry", { message: result.error });
  return ok(undefined, "File removed");
}

// ---------------------------------------------------------------------------
// Workflow
// ---------------------------------------------------------------------------

export async function transitionAction(projectId: string, to: string, note: string): Promise<ActionResult> {
  const auth = await actionUser();
  if (auth.error) return auth.error;
  const status = z.enum(PROJECT_STATUSES).safeParse(to);
  if (!uuid.safeParse(projectId).success || !status.success) return fail("Invalid request.");
  const supabase = await createClient();
  const { error } = await supabase.rpc("transition_project", {
    p_project_id: projectId,
    p_to: status.data,
    p_note: note.slice(0, 2000) || null,
  });
  if (error) return fail(dbErrorMessage(error, "transition_project"));
  if (status.data === "ready_for_delivery") {
    const { data: payment } = await supabase
      .from("payments")
      .select("id, status")
      .eq("project_id", projectId)
      .eq("kind", "final")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (payment?.status === "approved") {
      const link = await createLinkForPayment(payment.id, auth.user.id);
      if (!link.ok) {
        revalidatePath(`/projects/${projectId}`);
        revalidatePath(`/payments/${payment.id}`);
        return fail(`Preview approved, but the final payment link could not be created: ${link.error} Retry it from the payment details.`);
      }
    }
  }
  return ok(undefined, "Status updated");
}

export async function assignDeveloperAction(projectId: string, developerId: string, note: string): Promise<ActionResult> {
  const auth = await actionUser("project.assign");
  if (auth.error) return auth.error;
  if (!uuid.safeParse(projectId).success || !uuid.safeParse(developerId).success) return fail("Choose a developer.");
  const supabase = await createClient();
  const { error } = await supabase.rpc("assign_project", {
    p_project_id: projectId,
    p_developer_id: developerId,
    p_note: note.slice(0, 2000) || null,
  });
  if (error) return fail(dbErrorMessage(error, "assign_project"));
  return ok(undefined, "Developer assigned");
}

/** Assign one lead developer and an optional second developer (capacity is checked in the database). */
export async function assignTeamAction(projectId: string, leadId: string, coId: string | null, note: string): Promise<ActionResult> {
  const auth = await actionUser("project.assign");
  if (auth.error) return auth.error;
  if (!uuid.safeParse(projectId).success || !uuid.safeParse(leadId).success) return fail("Choose a lead developer.");
  if (coId !== null && (!uuid.safeParse(coId).success || coId === leadId)) return fail("Choose a different second developer.");
  const supabase = await createClient();
  const { error } = await supabase.rpc("assign_project_team", {
    p_project_id: projectId,
    p_developer_ids: coId ? [leadId, coId] : [leadId],
    p_note: note.slice(0, 2000) || null,
  });
  if (error) return fail(dbErrorMessage(error, "assign_project_team"));
  return ok(undefined, coId ? "Developers assigned" : "Developer assigned");
}

export async function removeCoDeveloperAction(projectId: string, note: string): Promise<ActionResult> {
  const auth = await actionUser("project.assign");
  if (auth.error) return auth.error;
  if (!uuid.safeParse(projectId).success) return fail("Invalid request.");
  const supabase = await createClient();
  const { error } = await supabase.rpc("remove_co_developer", { p_project_id: projectId, p_note: note.slice(0, 2000) || null });
  if (error) return fail(dbErrorMessage(error, "remove_co_developer"));
  return ok(undefined, "Second developer removed");
}

const planSchema = z.object({
  priority: z.enum(PRIORITIES),
  deadline: z.string().regex(/^(\d{4}-\d{2}-\d{2})?$/),
  reason: z.string().max(1000),
});

export async function updatePlanAction(projectId: string, input: unknown): Promise<ActionResult> {
  const auth = await actionUser("project.plan");
  if (auth.error) return auth.error;
  const parsed = planSchema.safeParse(input);
  if (!uuid.safeParse(projectId).success || !parsed.success) return fail("Invalid priority or deadline.");
  const supabase = await createClient();
  const { error } = await supabase.rpc("update_project_plan", {
    p_project_id: projectId,
    p_priority: parsed.data.priority,
    p_deadline: parsed.data.deadline || null,
    p_reason: parsed.data.reason || null,
  });
  if (error) return fail(dbErrorMessage(error, "update_project_plan"));
  return ok(undefined, "Plan updated");
}

export async function updateLinksAction(projectId: string, previewUrl: string, liveUrl: string, repoUrl: string): Promise<ActionResult> {
  const auth = await actionUser();
  if (auth.error) return auth.error;
  if (!uuid.safeParse(projectId).success) return fail("Invalid project.");
  const parsed = z.object({
    repoUrl: z.string().trim().max(2048).refine((value) => value === "" || isSafeGithubRepoUrl(value), {
      error: "Enter a GitHub repository URL such as https://github.com/company/site.",
    }),
    previewUrl: z.string().trim().max(2048).refine((value) => value === "" || isSafeHttpsUrl(value), {
      error: "Enter a full https:// link.",
    }),
    liveUrl: z.string().trim().max(2048).refine((value) => value === "" || isSafeHttpsUrl(value), {
      error: "Enter a full https:// link.",
    }),
  }).safeParse({ repoUrl, previewUrl, liveUrl });
  if (!parsed.success) return fail("Please fix the links.", fieldErrors(parsed.error));
  const repo = parsed.data.repoUrl;
  const preview = parsed.data.previewUrl;
  const live = parsed.data.liveUrl;
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_project_links", {
    p_project_id: projectId,
    p_preview_url: preview || null,
    p_live_url: live || null,
    p_repo_url: repo || null,
  });
  if (error) return fail(dbErrorMessage(error, "set_project_links"));
  return ok(undefined, "Links saved — the team has been notified");
}

export async function updateProgressAction(projectId: string, percent: number, note: string): Promise<ActionResult> {
  const auth = await actionUser();
  if (auth.error) return auth.error;
  if (!uuid.safeParse(projectId).success || !Number.isInteger(percent) || percent < 0 || percent > 100) {
    return fail("Progress must be between 0 and 100.");
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_project_progress", {
    p_project_id: projectId,
    p_percent: percent,
    p_note: note.slice(0, 5000) || null,
  });
  if (error) return fail(dbErrorMessage(error, "set_project_progress"));
  return ok(undefined, "Progress updated");
}

const updateSchema = z.object({
  kind: z.enum(["progress", "comment", "blocker", "review_note", "requirement_change"]),
  body: z.string().trim().min(1, "Write a message.").max(5000),
  visibility: z.enum(["everyone", "internal"]),
});

export async function addUpdateAction(projectId: string, input: unknown): Promise<ActionResult> {
  const auth = await actionUser();
  if (auth.error) return auth.error;
  const parsed = updateSchema.safeParse(input);
  if (!uuid.safeParse(projectId).success) return fail("Invalid project.");
  if (!parsed.success) return fail(parsed.error.issues[0].message);
  const supabase = await createClient();
  const { error } = await supabase.rpc("add_project_update", {
    p_project_id: projectId,
    p_kind: parsed.data.kind,
    p_body: parsed.data.body,
    p_visibility: auth.user.role === "sales" ? "everyone" : parsed.data.visibility,
  });
  if (error) return fail(dbErrorMessage(error, "add_project_update"));
  return ok(undefined, "Update posted");
}
