"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useFieldArray, useForm, useWatch, type Path } from "react-hook-form";
import { toast } from "sonner";
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Check,
  CheckCircle2,
  CircleAlert,
  ChefHat,
  Dumbbell,
  ExternalLink,
  FileText,
  GraduationCap,
  BedDouble,
  ShoppingBag,
  Wrench,
  Scissors,
  ImagePlus,
  Loader2,
  Plus,
  RotateCcw,
  Stethoscope,
  Store,
  Trash2,
  UtensilsCrossed,
  X,
  Building2,
  Camera,
  Car,
  Sofa,
  PartyPopper,
  CakeSlice,
  Gem,
  Landmark,
  Shirt,
  Sprout,
  KeyRound,
  MessageCircle,
  UserRound,
  Palette,
  LayoutList,
  CalendarClock,
  Upload,
  ClipboardCheck,
} from "lucide-react";
import { cn } from "cn";
import type { z } from "zod";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { NativeSelect } from "@/components/forms/native-select";
import { createClient } from "@/lib/supabase/client";
import {
  BUSINESS_CATEGORIES,
  CATEGORY_LABELS,
  CATEGORY_LABELS_HI,
  defaultPagesFor,
  MAX_PAGES,
  type BusinessCategory,
  type PageEntry,
} from "@/lib/domain/page-templates";
import { formatPackagePrice, getTemplatePackage } from "@/lib/domain/website-packages";
import {
  ASSET_BUCKET,
  ASSET_KIND_LABELS,
  ASSET_KINDS,
  validateUploadMeta,
  type AssetKind,
} from "@/lib/domain/uploads";
import { defaultClientPassword, INDIAN_STATES, PHONE_HELP } from "@/lib/domain/contact";
import { demoPath, getTemplate, isTemplateAllowedFor, templatePageEntries, templateTier, WEBSITE_TIER_LABELS } from "@/lib/site-templates/catalog";
import type { SiteTemplate, WebsiteTier } from "@/lib/site-templates/types";
import { TemplateGallery } from "@/components/site-templates/template-gallery";
import { ScaledPreview } from "@/components/site-templates/scaled-preview";
import {
  clientSchema,
  designSchema,
  detailsSchema,
  pagesSchema,
  projectClientSchema,
  PRIORITIES,
  PRIORITY_LABELS,
  type IntakeDraft,
} from "@/lib/validation/intake";
import { formatBytes, formatDate, todayIso } from "@/lib/format";
import {
  confirmUploadAction,
  correctRequirementsAction,
  createUploadUrlAction,
  removeAssetAction,
  saveDraftAction,
  submitProjectAction,
} from "./actions";
import { EMPTY_INTAKE, type IntakeFormValues } from "@/lib/validation/intake-form";
import { formatMoney } from "@/lib/domain/money";
import { bookingAmount, bookingRuleDescription } from "@/lib/domain/payments";
import { PaymentShareActions } from "@/components/payments/payment-share-actions";
import { bookingWhatsAppUrl, clientLoginMessage, type ClientLogin } from "@/lib/domain/sales-kit";

export type { IntakeFormValues };

export interface ExistingAsset {
  id: string;
  kind: AssetKind;
  originalName: string;
  sizeBytes: number;
}

interface PendingFile {
  id: string;
  file: File;
  kind: AssetKind;
  status: "pending" | "uploading" | "done" | "error";
  error?: string;
}

type Mode = "create" | "edit-draft" | "correct";

const CATEGORY_ICONS: Record<BusinessCategory, React.ComponentType<{ className?: string }>> = {
  gym_fitness: Dumbbell,
  hospital_clinic: Stethoscope,
  restaurant: UtensilsCrossed,
  catering: ChefHat,
  salon_spa: Scissors,
  coaching_education: GraduationCap,
  hotel_travel: BedDouble,
  retail_shop: ShoppingBag,
  home_services: Wrench,
  real_estate: Building2,
  photography: Camera,
  automobile: Car,
  interior_design: Sofa,
  event_planner: PartyPopper,
  jewellery_shop: Gem,
  sweets_bakery: CakeSlice,
  boutique_tailor: Shirt,
  agri_store: Sprout,
  banquet_hall: Landmark,
  other: Store,
};

const STEPS = [
  { title: "Client", description: "Who is the client?", icon: UserRound },
  { title: "Design", description: "Choose a website design with the client", icon: Palette },
  { title: "Pages", description: "Which pages does the website need?", icon: LayoutList },
  { title: "Details", description: "Deadline, priority and reference links", icon: CalendarClock },
  { title: "Files", description: "Logo and reference photos", icon: Upload },
  { title: "Review", description: "Check and submit", icon: ClipboardCheck },
] as const;


/** Map form values to the draft payload validated on the server. */
function toDraft(v: IntakeFormValues, savedTemplateId: string | null = null): IntakeDraft {
  return {
    contactName: v.contactName,
    phone: v.phone,
    email: v.email,
    businessName: v.businessName,
    category: v.category as BusinessCategory,
    city: v.city,
    state: v.state,
    pincode: v.pincode,
    address: v.address,
    referenceUrl: v.referenceUrl,
    designMode: v.designMode,
    templateId: v.designMode === "template" ? v.templateId : "",
    // Re-saving the template already stored on the project keeps its saved snapshot.
    keepTemplateSnapshot: v.designMode === "template" && savedTemplateId !== null && v.templateId === savedTemplateId,
    pageMode: v.pageMode,
    pages: v.pages.map((p) => ({ name: p.name.trim(), isDefault: p.isDefault })),
    deadline: v.deadline,
    priority: v.priority,
    packageName: v.packageName,
    // Client input never sets or changes a commercial price. The database
    // derives the fixed package amount from the selected design tier.
    budgetEstimate: null,
    quoteAmount: null,
    referenceUrls: v.referenceUrlsText
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean),
    requirements: v.requirements,
    confirmed: v.confirmed,
  };
}

const FIELD_ALIASES: Record<string, Path<IntakeFormValues>> = {
  referenceUrls: "referenceUrlsText",
};

export function IntakeWizard({
  mode,
  salesMode = false,
  projectId: initialProjectId = null,
  initialValues = EMPTY_INTAKE,
  existingAssets = [],
  savedTemplateId = null,
  packagePrices = {},
}: {
  mode: Mode;
  salesMode?: boolean;
  projectId?: string | null;
  initialValues?: IntakeFormValues;
  existingAssets?: ExistingAsset[];
  /** Template id currently stored on the project (its snapshot is preserved when unchanged). */
  savedTemplateId?: string | null;
  /** Current package prices loaded server-side from the database. */
  packagePrices?: Record<string, number | null>;
}) {
  const router = useRouter();
  const initialTemplate = initialValues.designMode === "template" ? getTemplate(initialValues.templateId) : undefined;
  const initialPriceSlug = initialValues.designMode === "custom"
    ? "premium-custom"
    : initialTemplate
      ? getTemplatePackage(templateTier(initialTemplate)).slug
      : null;
  const startAtDetails = salesMode && mode === "edit-draft" && Boolean(initialValues.designMode)
    && initialPriceSlug !== null && packagePrices[initialPriceSlug] != null;
  const steps = mode === "correct"
    ? STEPS.filter((s) => s.title !== "Files")
    : salesMode
      ? STEPS.filter((s) => s.title !== "Pages")
      : STEPS;
  const [step, setStep] = useState(startAtDetails ? 2 : 0);
  const [projectId, setProjectId] = useState<string | null>(initialProjectId);
  const [files, setFiles] = useState<PendingFile[]>([]);
  const [assets, setAssets] = useState(existingAssets);
  const [reason, setReason] = useState("");
  const [busy, startBusy] = useTransition();
  const [busyLabel, setBusyLabel] = useState("");
  const [bookingShare, setBookingShare] = useState<{
    projectId: string;
    paymentUrl: string;
    amount: number;
    currency: string;
    clientInviteSent: boolean;
    clientAccess: "phone" | "email" | "existing";
  } | null>(null);
  const formTopRef = useRef<HTMLDivElement>(null);
  const confirmationRef = useRef<HTMLButtonElement>(null);

  const form = useForm<IntakeFormValues>({ defaultValues: initialValues, mode: "onTouched" });
  const { register, setValue, setError, clearErrors, getValues, setFocus, formState } = form;
  const pages = useFieldArray({ control: form.control, name: "pages" });
  const values = useWatch({ control: form.control }) as IntakeFormValues;
  const errors = formState.errors;

  const isLast = step === steps.length - 1;
  const stepTitle = steps[step].title;
  const checklistRef = useRef<HTMLDivElement>(null);

  function applyIssues(issues: z.core.$ZodIssue[]) {
    for (const issue of issues) {
      const [head, ...rest] = issue.path.map(String);
      const field = (FIELD_ALIASES[head] ?? [head, ...rest].join(".")) as Path<IntakeFormValues>;
      setError(field, { type: "validate", message: issue.message });
    }
  }

  /** What a step still needs, in plain words. No side effects: used live and when pressing Continue. */
  function issuesFor(title: string, v: IntakeFormValues): z.core.$ZodIssue[] {
    const draft = toDraft(v);
    const issues = (r: { success: boolean; error?: { issues: z.core.$ZodIssue[] } }) => (r.success ? [] : (r.error?.issues ?? []));
    if (title === "Client") return issues((mode === "correct" ? clientSchema : projectClientSchema).safeParse(draft));
    if (title === "Design") return issues(designSchema.safeParse({ ...draft, category: draft.category || undefined }));
    if (title === "Pages") return issues(pagesSchema.safeParse(draft));
    if (title === "Details") return issues(detailsSchema.safeParse(draft));
    if (title === "Review" && mode !== "correct" && !v.confirmed) {
      return [{ code: "custom", path: ["confirmed"], message: "Tick the confirmation box after checking the details.", input: undefined } as z.core.$ZodIssue];
    }
    return [];
  }

  function validateStep(title: string): boolean {
    clearErrors();
    const found = issuesFor(title, getValues());
    if (found.length === 0) return true;
    applyIssues(found);
    if (title === "Client" && found.some((issue) => issue.path[0] === "email")) setFocus("email");
    // Bring the checklist above Continue into view on small screens.
    requestAnimationFrame(() => checklistRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }));
    return false;
  }

  function goTo(next: number) {
    setStep(next);
    formTopRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function focusConfirmation() {
    const checkbox = confirmationRef.current;
    if (!checkbox) return;
    checkbox.scrollIntoView({ behavior: "smooth", block: "center" });
    checkbox.focus({ preventScroll: true });
  }

  function next() {
    if (validateStep(stepTitle)) goTo(step + 1);
  }

  /** Recommended pages: the chosen template's pages, otherwise the category defaults. */
  function recommendedPages(): PageEntry[] {
    const template = getValues("designMode") === "template" ? getTemplate(getValues("templateId")) : undefined;
    if (template) return templatePageEntries(template);
    const category = getValues("category");
    return category ? defaultPagesFor(category) : [];
  }

  function changeCategory(category: BusinessCategory) {
    setValue("category", category, { shouldDirty: true });
    clearErrors("category");
    const current = getValues("designMode") === "template" ? getTemplate(getValues("templateId")) : undefined;
    if (current && !isTemplateAllowedFor(current, category)) {
      setValue("designMode", "", { shouldDirty: true });
      setValue("templateId", "", { shouldDirty: true });
      toast.info("The selected design was for a different category, so it was cleared. Choose a new design on the next step.");
    }
    if (getValues("pageMode") === "default" || getValues("pages").length === 0) {
      pages.replace(recommendedPages());
    }
  }

  function selectTemplate(template: SiteTemplate) {
    setValue("packageName", WEBSITE_TIER_LABELS[templateTier(template)], { shouldDirty: true });
    setValue("designMode", "template", { shouldDirty: true });
    setValue("templateId", template.id, { shouldDirty: true });
    clearErrors(["designMode", "templateId", "packageName"]);
    if (getValues("pageMode") === "default" || getValues("pages").length === 0) pages.replace(templatePageEntries(template));
    toast.success(`Selected “${template.name}”. Its pages are now the recommended page list.`);
  }

  function selectCustomDesign() {
    setValue("packageName", WEBSITE_TIER_LABELS.custom, { shouldDirty: true });
    setValue("designMode", "custom", { shouldDirty: true });
    setValue("templateId", "", { shouldDirty: true });
    clearErrors(["designMode", "templateId", "packageName"]);
    if (getValues("pageMode") === "default") pages.replace(recommendedPages());
  }

  function selectPackageTier(tier: WebsiteTier | "") {
    if (!tier) {
      setValue("packageName", "", { shouldDirty: true });
      clearErrors("packageName");
      return;
    }
    setValue("packageName", WEBSITE_TIER_LABELS[tier], { shouldDirty: true });
    clearErrors("packageName");
    if (tier === "custom") {
      selectCustomDesign();
      return;
    }
    const current = getValues("designMode") === "template" ? getTemplate(getValues("templateId")) : undefined;
    if (current && templateTier(current) !== tier) {
      setValue("designMode", "", { shouldDirty: true });
      setValue("templateId", "", { shouldDirty: true });
      toast.info(`Choose a ${WEBSITE_TIER_LABELS[tier]} design to match this package.`);
    } else if (getValues("designMode") === "custom") {
      setValue("designMode", "", { shouldDirty: true });
    }
  }

  function setPageMode(modeValue: "default" | "custom") {
    setValue("pageMode", modeValue, { shouldDirty: true });
    if (modeValue === "default") pages.replace(recommendedPages());
  }

  // ------------------------------------------------------------------ files
  function addFiles(list: FileList | null) {
    if (!list) return;
    const added: PendingFile[] = [];
    for (const file of Array.from(list)) {
      const error = validateUploadMeta({ name: file.name, size: file.size, type: file.type });
      if (error) {
        toast.error(error);
        continue;
      }
      const isFirstImage = assets.length + files.length + added.length === 0 && file.type.startsWith("image/");
      added.push({
        id: crypto.randomUUID(),
        file,
        kind: isFirstImage ? "logo" : file.type === "application/pdf" ? "other" : "reference_image",
        status: "pending",
      });
    }
    if (assets.length + files.length + added.length > 20) {
      toast.error("A project can have at most 20 files.");
      return;
    }
    setFiles((prev) => [...prev, ...added]);
  }

  async function uploadPending(id: string): Promise<boolean> {
    const supabase = createClient();
    let allOk = true;
    for (const item of files) {
      if (item.status === "done") continue;
      setFiles((prev) => prev.map((f) => (f.id === item.id ? { ...f, status: "uploading", error: undefined } : f)));
      const signed = await createUploadUrlAction(id, { name: item.file.name, size: item.file.size, type: item.file.type });
      let error: string | undefined;
      if (!signed.ok) {
        error = signed.error;
      } else {
        const uploaded = await supabase.storage
          .from(ASSET_BUCKET)
          .uploadToSignedUrl(signed.data.path, signed.data.token, item.file, { contentType: item.file.type });
        if (uploaded.error) {
          error = "Upload failed. Check your connection and try again.";
        } else {
          const confirmed = await confirmUploadAction({
            projectId: id,
            path: signed.data.path,
            kind: item.kind,
            originalName: item.file.name,
          });
          if (!confirmed.ok) error = confirmed.error;
          else {
            const assetId = confirmed.data.assetId;
            setAssets((prev) => [...prev, { id: assetId, kind: item.kind, originalName: item.file.name, sizeBytes: item.file.size }]);
          }
        }
      }
      if (error) allOk = false;
      setFiles((prev) =>
        prev.flatMap((f) => (f.id !== item.id ? [f] : error ? [{ ...f, status: "error" as const, error }] : [])),
      );
    }
    return allOk;
  }

  async function removeExisting(assetId: string) {
    const result = await removeAssetAction(assetId);
    if (result.ok) {
      setAssets((prev) => prev.filter((a) => a.id !== assetId));
      toast.success("File removed");
    } else toast.error(result.error);
  }

  // ------------------------------------------------------------- persisting
  async function persistDraft(): Promise<string | null> {
    const result = await saveDraftAction(projectId, toDraft(getValues(), savedTemplateId));
    if (!result.ok) {
      if (result.fieldErrors) {
        for (const [key, message] of Object.entries(result.fieldErrors)) {
          setError((FIELD_ALIASES[key] ?? key) as Path<IntakeFormValues>, { message });
        }
      }
      toast.error(result.error);
      return null;
    }
    setProjectId(result.data.projectId);
    return result.data.projectId;
  }

  function saveDraft() {
    if (!getValues("businessName").trim() || !getValues("category")) {
      setError("businessName", { message: "Enter at least the business name and category to save a draft." });
      goTo(0);
      return;
    }
    startBusy(async () => {
      setBusyLabel("Saving draft…");
      const id = await persistDraft();
      if (!id) return;
      const uploadsOk = await uploadPending(id);
      toast.success(uploadsOk ? "Draft saved" : "Draft saved, but some files failed to upload");
      // Point the address bar at the saved draft WITHOUT navigating: a route
      // change would remount the wizard and send the user back to step 1
      // (the "it keeps going back to the same screen" bug). Next.js keeps its
      // router in sync with history.replaceState; a later refresh restores
      // the saved draft from /projects/{id}/edit.
      if (mode === "create") window.history.replaceState(null, "", `/projects/${id}/edit`);
    });
  }

  function submitAll() {
    for (const title of steps.map((s) => s.title)) {
      if (!validateStep(title)) {
        const invalidStep = steps.findIndex((s) => s.title === title);
        goTo(invalidStep);
        if (title === "Client" && mode !== "correct") {
          const clientCheck = projectClientSchema.safeParse(toDraft(getValues()));
          if (!clientCheck.success && clientCheck.error.issues.some((issue) => issue.path[0] === "email")) {
            requestAnimationFrame(() => setFocus("email"));
          }
        }
        if (title === "Review" && !getValues("confirmed")) {
          setStep(steps.findIndex((s) => s.title === title));
          requestAnimationFrame(focusConfirmation);
          toast.error("Please check the confirmation box after reviewing the project details.");
        } else {
          const first = issuesFor(title, getValues())[0];
          toast.error(`Step “${title}” is not complete${first ? `: ${missingLabel(first)}` : "."}`);
        }
        return;
      }
    }
    if (mode === "correct") {
      if (reason.trim().length < 3) {
        toast.error("Explain why the requirements are being corrected.");
        return;
      }
      startBusy(async () => {
        setBusyLabel("Saving corrections…");
        const result = await correctRequirementsAction(projectId!, toDraft(getValues(), savedTemplateId), reason);
        if (!result.ok) return void toast.error(result.error);
        toast.success(result.message ?? "Saved");
        router.push(`/projects/${projectId}`);
      });
      return;
    }
    startBusy(async () => {
      setBusyLabel("Saving…");
      const id = await persistDraft();
      if (!id) return;
      setBusyLabel("Uploading files…");
      const uploadsOk = await uploadPending(id);
      if (!uploadsOk) {
        toast.error("Some files could not be uploaded. Remove or retry them, then submit again. Your draft is saved.");
        return;
      }
      setBusyLabel("Submitting…");
      const result = await submitProjectAction(id);
      if (!result.ok) return void toast.error(result.error);
      toast.success(result.message ?? "Request submitted");
      if (salesMode && result.data?.paymentUrl) {
        setBookingShare({
          projectId: id,
          paymentUrl: result.data.paymentUrl,
          amount: result.data.amount,
          currency: result.data.currency,
          clientInviteSent: result.data.clientInviteSent,
          clientAccess: result.data.clientAccess,
        });
        formTopRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
        return;
      }
      router.push(`/projects/${id}`);
    });
  }

  const pageCount = values.pages.length;
  const selectedTemplate = values.designMode === "template" ? getTemplate(values.templateId) : undefined;
  const selectedPackageSlug = values.designMode === "custom"
    ? "premium-custom"
    : selectedTemplate
      ? getTemplatePackage(templateTier(selectedTemplate)).slug
      : null;
  const selectedPackagePrice = selectedPackageSlug ? packagePrices[selectedPackageSlug] : null;

  const clientPassword = defaultClientPassword(values.phone);
  const clientLogin: ClientLogin | null =
    bookingShare?.clientAccess === "phone" && clientPassword && values.email
      ? { email: values.email.trim(), password: clientPassword, loginUrl: `${typeof window === "undefined" ? "" : window.location.origin}/login?for=client` }
      : null;

  if (bookingShare) {
    return (
      <div ref={formTopRef} className="grid gap-6 scroll-mt-20">
        <Card>
          <CardContent className="grid gap-5 pt-6">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="mt-0.5 size-8 shrink-0 text-emerald-600" />
              <div className="grid gap-1">
                <h2 className="text-xl font-semibold">Booking link ready</h2>
                <p className="text-sm text-muted-foreground">
                  Send this secure ZEP payment page to {values.businessName || "the client"}. The client can also sign in to the portal to follow the project and payments. Work starts after payment is confirmed. Never send your own UPI, QR code or personal account.
                </p>
              </div>
            </div>
            <PaymentShareActions
              url={bookingShare.paymentUrl}
              phone={values.phone}
              businessName={values.businessName}
              amountLabel={formatMoney(bookingShare.amount, bookingShare.currency)}
              kind="advance"
              totalLabel={selectedPackagePrice == null ? undefined : formatMoney(selectedPackagePrice)}
              remainingLabel={selectedPackagePrice == null ? undefined : formatMoney(selectedPackagePrice - bookingShare.amount)}
              login={clientLogin ?? undefined}
            />
            {bookingShare.clientAccess === "phone" && clientLogin ? (
              <div role="status" className="grid gap-3 rounded-2xl border-2 border-primary/40 bg-gradient-to-br from-primary/15 via-primary/5 to-transparent p-5">
                <p className="flex items-center gap-2 text-lg font-bold"><KeyRound className="size-5 text-primary" /> Client login is ready</p>
                <dl className="grid gap-3">
                  <div>
                    <dt className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Login email</dt>
                    <dd className="text-xl font-bold break-all">{clientLogin.email}</dd>
                  </div>
                  <div>
                    <dt className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Password = phone number</dt>
                    <dd className="font-mono text-3xl font-black tracking-wider text-primary">{clientLogin.password}</dd>
                  </div>
                  <div>
                    <dt className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">Sign in at</dt>
                    <dd className="text-sm break-all">{clientLogin.loginUrl}</dd>
                  </div>
                </dl>
                <Button size="lg" className="h-12 w-full rounded-xl bg-[#25d366] text-base text-[#062b14] hover:bg-[#25d366]/90 sm:w-fit" asChild>
                  <a href={bookingWhatsAppUrl(values.phone, clientLoginMessage(clientLogin, values.businessName))} target="_blank" rel="noopener noreferrer">
                    <MessageCircle className="size-5" /> Send login details on WhatsApp
                  </a>
                </Button>
                <p className="text-xs text-muted-foreground">The client signs in with this email and password to track the project status and payments, and is asked to change the password after the first sign-in. They can always use &ldquo;Forgot password?&rdquo; with this email.</p>
              </div>
            ) : (
              <p role="status" className="rounded-xl border border-primary/30 bg-primary/5 p-3 text-sm">
                {bookingShare.clientInviteSent
                  ? `A secure account setup invitation was sent to ${values.email}. The client creates their own password from that email.`
                  : `The existing client account for ${values.email} can now follow this project in the portal.`}
              </p>
            )}
            <Button type="button" variant="outline" className="h-12 w-full rounded-xl text-base sm:w-auto" onClick={() => router.push(`/projects/${bookingShare.projectId}`)}>
              Open project
              <ArrowRight className="size-5" />
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div ref={formTopRef} className="grid gap-6 scroll-mt-20">
      {/* Stepper: icon steps joined by a progress line; done steps can be reopened. */}
      <div className="grid gap-4 rounded-2xl border bg-gradient-to-br from-primary/10 via-background to-background p-4 shadow-sm sm:p-5">
        <div className="flex items-center gap-3">
          {(() => {
            const Icon = steps[step].icon;
            return (
              <span key={step} className="flex size-11 shrink-0 animate-in zoom-in-75 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-md shadow-primary/30 duration-300">
                <Icon className="size-5" />
              </span>
            );
          })()}
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold tracking-wide text-primary uppercase">Step {step + 1} of {steps.length} · {steps[step].title}</p>
            <h2 className="truncate text-lg font-bold sm:text-xl">{steps[step].description}</h2>
          </div>
          <span className="hidden rounded-full bg-primary/10 px-3 py-1 text-sm font-bold text-primary tabular-nums sm:inline">
            {Math.round(((step + 1) / steps.length) * 100)}%
          </span>
        </div>
        <ol className="relative flex items-start justify-between" aria-label="Form steps">
          <span className="absolute top-4 right-4 left-4 h-1 rounded-full bg-muted" aria-hidden="true" />
          <span
            className="absolute top-4 left-4 h-1 rounded-full bg-gradient-to-r from-primary to-fuchsia-500 transition-[width] duration-500 ease-out"
            style={{ width: `calc((100% - 2rem) * ${step / Math.max(1, steps.length - 1)})` }}
            aria-hidden="true"
          />
          {steps.map((s, i) => {
            const Icon = s.icon;
            return (
              <li key={s.title} className="relative z-10 flex flex-col items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => (i < step ? goTo(i) : undefined)}
                  disabled={i > step}
                  aria-current={i === step ? "step" : undefined}
                  aria-label={`${s.title}${i < step ? " (done, open)" : ""}`}
                  className={cn(
                    "flex size-9 items-center justify-center rounded-full border-2 bg-background transition-all duration-300 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
                    i < step && "border-primary bg-primary text-primary-foreground hover:scale-110",
                    i === step && "scale-110 border-primary text-primary shadow-md shadow-primary/30 ring-4 ring-primary/15",
                    i > step && "border-muted text-muted-foreground",
                  )}
                >
                  {i < step ? <Check className="size-4" /> : <Icon className="size-4" />}
                </button>
                <span className={cn("hidden text-xs sm:block", i === step ? "font-semibold text-foreground" : "text-muted-foreground")}>{s.title}</span>
              </li>
            );
          })}
        </ol>
      </div>

      <Card key={stepTitle} className="animate-in fade-in-0 slide-in-from-bottom-2 rounded-2xl shadow-sm duration-300">
        <CardContent className="grid gap-6 pt-6">
          {stepTitle === "Client" && (
            <div className="grid gap-5">
              <fieldset className="grid gap-2">
                <legend className="mb-2 text-sm font-medium">
                  Business category <span lang="hi" className="font-normal text-muted-foreground">· व्यवसाय का प्रकार</span>{" "}
                  <span className="text-destructive">*</span>
                </legend>
                <div className="grid grid-cols-2 gap-2 md:grid-cols-5" role="radiogroup" aria-invalid={!!errors.category}>
                  {BUSINESS_CATEGORIES.map((c) => {
                    const Icon = CATEGORY_ICONS[c];
                    const selected = values.category === c;
                    return (
                      <button
                        key={c}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        onClick={() => changeCategory(c)}
                        className={cn(
                          "flex flex-col items-center gap-2 rounded-2xl border p-3 text-center text-sm transition-all duration-200 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
                          selected ? "border-primary bg-primary/10 text-primary shadow-md shadow-primary/15 ring-2 ring-primary/20" : "hover:-translate-y-0.5 hover:border-primary/40 hover:bg-muted hover:shadow-sm",
                        )}
                      >
                        <Icon className="size-5" />
                        <span>{CATEGORY_LABELS[c]}</span>
                        <span lang="hi" className="text-xs text-muted-foreground">
                          {CATEGORY_LABELS_HI[c]}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <FieldError message={errors.category?.message} />
              </fieldset>
              <div className="grid gap-4 md:grid-cols-2">
                <Field label="Business name" hi="व्यवसाय का नाम" required error={errors.businessName?.message} htmlFor="businessName">
                  <Input id="businessName" {...register("businessName")} placeholder="e.g. Iron Temple Gym" maxLength={160} />
                </Field>
                <Field label="Contact person's name" hi="संपर्क व्यक्ति का नाम" required error={errors.contactName?.message} htmlFor="contactName">
                  <Input id="contactName" {...register("contactName")} autoComplete="off" maxLength={120} />
                </Field>
                <Field label="Phone / WhatsApp number" hi="फ़ोन / व्हाट्सऐप नंबर" required error={errors.phone?.message} htmlFor="phone" hint={PHONE_HELP}>
                  <Input id="phone" type="tel" inputMode="tel" autoComplete="off" {...register("phone")} placeholder="98765 43210" maxLength={25} className="h-11 text-base" />
                </Field>
                <Field
                  label="Email"
                  hi="ईमेल"
                  required={mode !== "correct"}
                  error={errors.email?.message}
                  htmlFor="email"
                  hint={mode === "correct"
                    ? "This email is used for client portal access and payment updates."
                    : "Required. This becomes the client's login email; the first password is their phone number (digits only). Also used for payment updates and password reset."}
                >
                  <Input id="email" type="email" autoComplete="email" {...register("email")} placeholder="client@example.com" maxLength={254} required={mode !== "correct"} />
                </Field>
                {mode !== "correct" && <ClientLoginNotice email={values.email} phone={values.phone} />}
                <Field label="City / town" hi="शहर" error={errors.city?.message} htmlFor="city">
                  <Input id="city" {...register("city")} placeholder="Optional" maxLength={120} />
                </Field>
                <Field label="State" hi="राज्य" error={errors.state?.message} htmlFor="state">
                  <NativeSelect id="state" {...register("state")}>
                    <option value="">Choose (optional)</option>
                    {INDIAN_STATES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </NativeSelect>
                </Field>
                <Field label="PIN code" hi="पिन कोड" error={errors.pincode?.message} htmlFor="pincode">
                  <Input id="pincode" inputMode="numeric" autoComplete="off" {...register("pincode")} placeholder="Optional, e.g. 411001" maxLength={6} />
                </Field>
                <Field
                  label="Shop / business address"
                  hi="दुकान / व्यवसाय का पता"
                  error={errors.address?.message}
                  htmlFor="address"
                  hint="Optional. Used for the Google Maps directions button on the website."
                  className="md:col-span-2"
                >
                  <Textarea id="address" rows={2} {...register("address")} maxLength={300} />
                </Field>
                <Field label="Existing website or reference" error={errors.referenceUrl?.message} htmlFor="referenceUrl">
                  <Input id="referenceUrl" type="url" {...register("referenceUrl")} placeholder="https://… (optional)" />
                </Field>
              </div>
            </div>
          )}

          {stepTitle === "Design" && (
            <div className="grid gap-5">
              <div className="grid gap-1">
                <h2 className="text-lg font-semibold">
                  Choose a design with the client <span lang="hi" className="text-base font-normal text-muted-foreground">· डिज़ाइन चुनें</span>
                </h2>
                <p className="text-sm text-muted-foreground">
                  Tap a design to preview it on desktop, tablet or phone. The price is fixed for the selected package and is checked by ZEP when the booking link is created.
                </p>
              </div>
              <div className="rounded-2xl border border-primary/30 bg-primary/5 p-4 sm:p-5">
                <h3 className="font-semibold">Fixed package prices</h3>
                <p className="mt-1 text-sm text-muted-foreground">Choose the design and its package together. You cannot enter a different amount here. Extra work outside the package needs separate written approval before it is offered.</p>
              </div>
              {selectedTemplate ? (
                <div className="grid items-center gap-4 rounded-xl border border-primary/40 bg-primary/5 p-4 sm:grid-cols-[200px_1fr]">
                  <div className="overflow-hidden rounded-lg border">
                    <ScaledPreview template={selectedTemplate} />
                  </div>
                  <div className="grid gap-1">
                    <p className="text-xs font-semibold tracking-wide text-primary uppercase">Selected design</p>
                    <p className="font-semibold">{selectedTemplate.name}</p>
                    <p className="text-sm text-muted-foreground">{selectedTemplate.style}</p>
                    <a href={demoPath(selectedTemplate.slug)} target="_blank" rel="noopener noreferrer" className="inline-flex w-fit items-center gap-1 text-sm font-medium text-primary hover:underline">
                      Open customer view <ExternalLink className="size-3.5" />
                    </a>
                  </div>
                </div>
              ) : values.designMode === "template" && values.templateId ? (
                <p className="rounded-xl border bg-muted/40 p-3 text-sm">
                  The saved design ({values.templateId}) is no longer in the catalog. Its saved details are kept unless you choose another design.
                </p>
              ) : values.designMode === "custom" ? (
                <p className="rounded-xl border border-primary/40 bg-primary/5 p-3 text-sm font-medium">Custom design selected — fixed package covers a bespoke design up to 10 pages.</p>
              ) : null}
              {salesMode && selectedTemplate && (
                <div className="sticky top-16 z-20 -mx-2 flex items-center justify-between gap-3 rounded-xl border border-primary/30 bg-background/95 p-3 shadow-lg backdrop-blur sm:mx-0 sm:px-4">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{selectedTemplate.name}</p>
                    <p className="text-xs text-muted-foreground">{selectedPackagePrice != null ? formatPackagePrice(selectedPackagePrice) : "Fixed price unavailable"}</p>
                  </div>
                  <Button type="button" size="sm" onClick={next} disabled={selectedPackagePrice == null}>
                    Continue to details
                  </Button>
                </div>
              )}
              <FieldError message={errors.packageName?.message ?? errors.designMode?.message ?? errors.templateId?.message} />
              {!values.category ? (
                <p className="text-sm text-muted-foreground">Choose a business category on the first step to see matching designs.</p>
              ) : (
                <TemplateGallery
                  mode="pick"
                  category={values.category}
                  designMode={values.designMode}
                  selectedId={values.templateId || null}
                  packageTier={(["basic", "standard", "premium", "custom"] as const).find((tier) => WEBSITE_TIER_LABELS[tier] === values.packageName) ?? ""}
                  onSelectTier={selectPackageTier}
                  onSelectTemplate={selectTemplate}
                  onSelectCustom={selectCustomDesign}
                  packagePrices={packagePrices}
                />
              )}
            </div>
          )}

          {stepTitle === "Pages" && (
            <div className="grid gap-5">
              {!values.category ? (
                <p className="text-sm text-muted-foreground">Choose a business category on the first step to see recommended pages.</p>
              ) : (
                <>
                  <fieldset className="grid gap-2 sm:grid-cols-2" role="radiogroup">
                    <legend className="sr-only">Page selection</legend>
                    {(
                      [
                        [
                          "default",
                          "Use recommended pages",
                          selectedTemplate
                            ? `The pages of the “${selectedTemplate.name}” design.`
                            : `The standard set for a ${CATEGORY_LABELS[values.category].toLowerCase()}.`,
                        ],
                        ["custom", "Customize pages", "Add, remove, rename or reorder pages."],
                      ] as const
                    ).map(([value, title, body]) => (
                      <button
                        key={value}
                        type="button"
                        role="radio"
                        aria-checked={values.pageMode === value}
                        onClick={() => setPageMode(value)}
                        className={cn(
                          "rounded-xl border p-4 text-left transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
                          values.pageMode === value ? "border-primary bg-primary/5" : "hover:bg-muted",
                        )}
                      >
                        <p className="font-medium">{title}</p>
                        <p className="text-sm text-muted-foreground">{body}</p>
                      </button>
                    ))}
                  </fieldset>

                  <div className="flex items-center justify-between">
                    <p className="text-sm font-medium" aria-live="polite">
                      {pageCount} {pageCount === 1 ? "page" : "pages"} selected
                    </p>
                    {values.pageMode === "custom" && (
                      <Button type="button" variant="outline" size="sm" onClick={() => pages.replace(recommendedPages())}>
                        <RotateCcw />
                        Restore defaults
                      </Button>
                    )}
                  </div>

                  <ol className="grid gap-2">
                    {pages.fields.map((field, i) => (
                      <li key={field.id} className="flex items-center gap-2">
                        <span className="w-6 text-right text-sm text-muted-foreground tabular-nums">{i + 1}.</span>
                        {values.pageMode === "custom" ? (
                          <>
                            <Input
                              aria-label={`Page ${i + 1} name`}
                              {...register(`pages.${i}.name`, { onChange: () => setValue(`pages.${i}.isDefault`, false) })}
                              maxLength={80}
                              aria-invalid={!!errors.pages?.[i]?.name}
                            />
                            <Button type="button" variant="ghost" size="icon-sm" aria-label="Move up" disabled={i === 0} onClick={() => pages.move(i, i - 1)}>
                              <ArrowUp />
                            </Button>
                            <Button type="button" variant="ghost" size="icon-sm" aria-label="Move down" disabled={i === pages.fields.length - 1} onClick={() => pages.move(i, i + 1)}>
                              <ArrowDown />
                            </Button>
                            <Button type="button" variant="ghost" size="icon-sm" aria-label={`Remove ${values.pages[i]?.name}`} onClick={() => pages.remove(i)}>
                              <X />
                            </Button>
                          </>
                        ) : (
                          <span className="flex-1 rounded-lg border bg-muted/40 px-3 py-1.5 text-sm">{values.pages[i]?.name}</span>
                        )}
                      </li>
                    ))}
                  </ol>
                  {pages.fields.some((_, i) => errors.pages?.[i]?.name) && <FieldError message="Every page needs a name (up to 80 characters)." />}
                  <FieldError message={errors.pages?.message ?? errors.pages?.root?.message} />

                  {values.pageMode === "custom" && (
                    <AddPage
                      disabled={pageCount >= MAX_PAGES}
                      onAdd={(name) => pages.append({ name, isDefault: false })}
                    />
                  )}
                </>
              )}
            </div>
          )}

          {stepTitle === "Details" && (
            <div className="grid gap-4 md:grid-cols-2">
              <Field label="Requested deadline" required error={errors.deadline?.message} htmlFor="deadline">
                <Input id="deadline" type="date" min={todayIso()} {...register("deadline")} />
              </Field>
              <Field label="Priority" htmlFor="priority" error={errors.priority?.message}>
                <NativeSelect id="priority" {...register("priority")}>
                  {PRIORITIES.map((p) => (
                    <option key={p} value={p}>
                      {PRIORITY_LABELS[p]}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
              <div className="rounded-xl border-2 border-primary/30 bg-primary/5 p-4 md:col-span-2" aria-live="polite">
                <p className="text-sm font-bold">Fixed website price</p>
                <p className="mt-1 text-2xl font-black">
                  {selectedPackagePrice != null ? formatPackagePrice(selectedPackagePrice) : "Choose a priced design"}
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Booking is about 30% of this saved price. Work starts after the payment provider confirms it; the remaining balance is due before handover.
                </p>
              </div>
              <Field label="Reference links" htmlFor="referenceUrlsText" error={errors.referenceUrlsText?.message} hint="Websites the client likes. One https:// link per line, up to 10." className="md:col-span-2">
                <Textarea id="referenceUrlsText" rows={3} {...register("referenceUrlsText")} placeholder={"https://example.com\nhttps://another-example.com"} />
              </Field>
              <Field label="Additional requirements" htmlFor="requirements" error={errors.requirements?.message} hint="Colours, features, content the client will provide, anything else the developer should know." className="md:col-span-2">
                <Textarea id="requirements" rows={5} {...register("requirements")} maxLength={5000} />
              </Field>
            </div>
          )}

          {stepTitle === "Files" && (
            <div className="grid gap-4">
              <label
                htmlFor="file-input"
                className="flex cursor-pointer flex-col items-center gap-2 rounded-xl border border-dashed p-8 text-center transition-colors hover:bg-muted/50"
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  addFiles(e.dataTransfer.files);
                }}
              >
                <ImagePlus className="size-6 text-muted-foreground" />
                <span className="font-medium">Add logo, photos or reference files</span>
                <span className="text-sm text-muted-foreground">PNG, JPG, WebP, GIF or PDF · up to 10 MB each · max 20 files</span>
                <input
                  id="file-input"
                  type="file"
                  multiple
                  accept="image/png,image/jpeg,image/webp,image/gif,application/pdf"
                  className="sr-only"
                  onChange={(e) => {
                    addFiles(e.target.files);
                    e.target.value = "";
                  }}
                />
              </label>
              {/* On phones: open the camera directly, e.g. to photograph a shop board or visiting card. */}
              <div className="flex flex-wrap items-center gap-3 sm:hidden">
                <label htmlFor="camera-input" className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-xl border px-4 text-sm font-medium">
                  <ImagePlus className="size-4" /> Take a photo
                </label>
                <input
                  id="camera-input"
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="sr-only"
                  onChange={(e) => {
                    addFiles(e.target.files);
                    e.target.value = "";
                  }}
                />
              </div>
              <p className="text-xs text-muted-foreground">
                Customer sent photos or a logo on WhatsApp? Save them to your phone first, then tap the box above and choose them from your gallery. You can pick
                several at once.
              </p>

              {assets.length + files.length === 0 ? (
                <p className="text-center text-sm text-muted-foreground">No files yet. You can also add them later from the project page.</p>
              ) : (
                <ul className="divide-y rounded-xl border">
                  {assets.map((a) => (
                    <li key={a.id} className="flex items-center gap-3 p-3">
                      <FileText className="size-4 shrink-0 text-muted-foreground" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm">{a.originalName}</p>
                        <p className="text-xs text-muted-foreground">
                          {ASSET_KIND_LABELS[a.kind]} · {formatBytes(a.sizeBytes)} · uploaded
                        </p>
                      </div>
                      <Button type="button" variant="ghost" size="icon-sm" aria-label={`Remove ${a.originalName}`} onClick={() => removeExisting(a.id)}>
                        <Trash2 />
                      </Button>
                    </li>
                  ))}
                  {files.map((f) => (
                    <li key={f.id} className="flex flex-wrap items-center gap-3 p-3">
                      <FileText className="size-4 shrink-0 text-muted-foreground" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm">{f.file.name}</p>
                        <p className={cn("text-xs", f.status === "error" ? "text-destructive" : "text-muted-foreground")}>
                          {formatBytes(f.file.size)} · {f.status === "error" ? f.error : f.status === "uploading" ? "Uploading…" : "Will upload when you save"}
                        </p>
                      </div>
                      <NativeSelect
                        aria-label={`Type of ${f.file.name}`}
                        className="w-44"
                        value={f.kind}
                        onChange={(e) =>
                          setFiles((prev) => prev.map((x) => (x.id === f.id ? { ...x, kind: e.target.value as AssetKind } : x)))
                        }
                      >
                        {ASSET_KINDS.map((k) => (
                          <option key={k} value={k}>
                            {ASSET_KIND_LABELS[k]}
                          </option>
                        ))}
                      </NativeSelect>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Remove ${f.file.name}`}
                        disabled={f.status === "uploading"}
                        onClick={() => setFiles((prev) => prev.filter((x) => x.id !== f.id))}
                      >
                        <X />
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {stepTitle === "Review" && (
            <div className="grid gap-6">
              {mode !== "correct" && !values.confirmed && (
                <Button
                  type="button"
                  variant="secondary"
                  className="sticky top-2 z-10 w-full justify-between rounded-xl border border-primary/40 shadow-md"
                  onClick={focusConfirmation}
                >
                  <span>Scroll down to confirm the details</span>
                  <ArrowDown className="size-5 text-primary" />
                </Button>
              )}
              <ReviewSection title="Client" onEdit={() => goTo(0)}>
                <ReviewItem label="Business">{values.businessName}</ReviewItem>
                <ReviewItem label="Category">{values.category ? CATEGORY_LABELS[values.category] : "—"}</ReviewItem>
                <ReviewItem label="Contact">{values.contactName}</ReviewItem>
                <ReviewItem label="Phone">{values.phone}</ReviewItem>
                <ReviewItem label="Email">{values.email || "—"}</ReviewItem>
                <ReviewItem label="City / State / PIN">{[values.city, values.state, values.pincode].filter(Boolean).join(", ") || "—"}</ReviewItem>
                <ReviewItem label="Address">{values.address || "—"}</ReviewItem>
                <ReviewItem label="Existing website">{values.referenceUrl || "—"}</ReviewItem>
              </ReviewSection>
              <ReviewSection title="Design" onEdit={() => goTo(1)}>
                <p className="text-sm sm:col-span-2">
                  {selectedTemplate
                    ? `${selectedTemplate.name} (v${selectedTemplate.version})`
                    : values.designMode === "custom"
                      ? "Custom design — no template"
                      : values.designMode === "template"
                        ? `Saved design ${values.templateId}`
                        : "Not chosen yet"}
                </p>
              </ReviewSection>
              {!salesMode && (
                <ReviewSection title={`Pages (${pageCount})`} onEdit={() => goTo(steps.findIndex((s) => s.title === "Pages"))}>
                  <p className="text-sm sm:col-span-2">{values.pages.map((p) => p.name).join(" · ") || "—"}</p>
                </ReviewSection>
              )}
              <ReviewSection title="Details" onEdit={() => goTo(steps.findIndex((s) => s.title === "Details"))}>
                <ReviewItem label="Deadline">{formatDate(values.deadline)}</ReviewItem>
                <ReviewItem label="Priority">{PRIORITY_LABELS[values.priority]}</ReviewItem>
                <ReviewItem label="Package">{values.packageName || "—"}</ReviewItem>
                <ReviewItem label="Fixed website price">{selectedPackagePrice != null ? formatPackagePrice(selectedPackagePrice) : "Choose a priced design"}</ReviewItem>
                {salesMode && selectedPackagePrice != null && (
                  <>
                    <ReviewItem label={`Booking payment (${bookingRuleDescription(3)})`}>
                      {formatMoney(bookingAmount(selectedPackagePrice))}
                    </ReviewItem>
                    <ReviewItem label="Final balance (exact remainder)">
                      {formatMoney(selectedPackagePrice - bookingAmount(selectedPackagePrice))}
                    </ReviewItem>
                  </>
                )}
                <ReviewItem label="Reference links">{values.referenceUrlsText.trim() ? values.referenceUrlsText.split(/\r?\n/).filter(Boolean).length : "None"}</ReviewItem>
                <ReviewItem label="Notes">{values.requirements ? `${values.requirements.slice(0, 120)}${values.requirements.length > 120 ? "…" : ""}` : "—"}</ReviewItem>
              </ReviewSection>
              {mode !== "correct" && (
                <ReviewSection title="Files" onEdit={() => goTo(steps.findIndex((s) => s.title === "Files"))}>
                  <p className="text-sm sm:col-span-2">
                    {assets.length} uploaded{files.length ? `, ${files.length} waiting to upload` : ""}
                  </p>
                </ReviewSection>
              )}

              {mode === "correct" ? (
                <Field label="Reason for this correction" required htmlFor="reason" hint="Shown to the sales agent and developer in the project history.">
                  <Textarea id="reason" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={1000} />
                </Field>
              ) : (
                <div className="grid gap-1">
                  <label className={cn("flex items-start gap-3 rounded-xl border p-4", errors.confirmed && "border-destructive bg-destructive/5")}>
                    <Checkbox
                      ref={confirmationRef}
                      checked={values.confirmed}
                      onCheckedChange={(v) => {
                        setValue("confirmed", v === true, { shouldDirty: true });
                        clearErrors("confirmed");
                      }}
                      aria-invalid={!!errors.confirmed}
                      className="mt-0.5"
                    />
                    <span className="text-sm">
                      {salesMode
                        ? "I checked the client details and chosen design with them. The package price is fixed; the project reaches management only after the booking payment is confirmed."
                        : "I have checked the client name, phone number, category, pages and deadline with the client, and they are correct."}
                    </span>
                  </label>
                  <FieldError message={errors.confirmed?.message} />
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Navigation — sits above the tab bar; right padding keeps Continue clear of the Help FAB */}
      <div className="sticky z-10 -mx-4 grid grid-cols-2 gap-2 border-t bg-background/95 px-4 py-3 pr-[4.75rem] backdrop-blur bottom-[calc(4rem+env(safe-area-inset-bottom))] sm:pr-[8rem] md:static md:mx-0 md:flex md:flex-wrap md:items-center md:border-0 md:bg-transparent md:p-0">
        <StepChecklist ref={checklistRef} title={stepTitle} issues={issuesFor(stepTitle, values)} isLast={isLast} />
        <div className="col-span-2 flex items-center gap-2 md:col-span-1">
          {step > 0 && (
            <Button type="button" variant="outline" onClick={() => goTo(step - 1)} disabled={busy} className="h-11 px-4">
              Back
            </Button>
          )}
          {mode !== "correct" && (
            <Button type="button" variant="ghost" onClick={saveDraft} disabled={busy} className="h-11 px-3">
              Save draft
            </Button>
          )}
          {busy && (
            <span className="ml-auto flex items-center gap-1 text-xs text-muted-foreground md:ml-0 md:text-sm" aria-live="polite">
              <Loader2 className="size-4 animate-spin" />
              {busyLabel}
            </span>
          )}
        </div>
        <div className="col-span-2 min-w-0 md:col-span-1 md:ml-auto">
          {isLast ? (
            <Button
              type="button"
              onClick={submitAll}
              disabled={busy}
              size="lg"
              aria-label={mode === "correct" ? "Save corrections" : salesMode ? "Create fixed-price booking link" : "Submit request"}
              className="btn-gradient-flow h-11 w-full min-w-0 rounded-xl px-3 text-sm sm:text-base md:w-auto md:px-5"
            >
              <span className="sm:hidden">{mode === "correct" ? "Save corrections" : salesMode ? "Create booking link" : "Submit request"}</span>
              <span className="hidden sm:inline">{mode === "correct" ? "Save corrections" : salesMode ? "Create fixed-price booking link" : "Submit request"}</span>
              <ArrowRight className="size-5 shrink-0" />
            </Button>
          ) : (
            <Button type="button" onClick={next} disabled={busy} size="lg" className="btn-gradient-flow h-11 w-full rounded-xl px-5 md:w-auto">
              Continue
              <ArrowRight className="size-5" />
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

function Field({
  label,
  hi,
  htmlFor,
  required,
  error,
  hint,
  className,
  children,
}: {
  label: string;
  hi?: string;
  htmlFor: string;
  required?: boolean;
  error?: string;
  hint?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={cn("grid gap-1.5", className)}>
      <Label htmlFor={htmlFor} className="flex-wrap">
        {label}
        {hi && (
          <span lang="hi" className="font-normal text-muted-foreground">
            · {hi}
          </span>
        )}
        {required && <span className="text-destructive">*</span>}
      </Label>
      {children}
      {error ? <FieldError message={error} /> : hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <p role="alert" className="text-sm text-destructive">
      {message}
    </p>
  );
}

function AddPage({ onAdd, disabled }: { onAdd: (name: string) => void; disabled: boolean }) {
  const [name, setName] = useState("");
  function add() {
    const trimmed = name.trim();
    if (!trimmed) return;
    onAdd(trimmed.slice(0, 80));
    setName("");
  }
  return (
    <div className="flex gap-2">
      <Input
        aria-label="New page name"
        placeholder={disabled ? "Page limit reached" : "Add a page, e.g. FAQ"}
        value={name}
        disabled={disabled}
        maxLength={80}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            add();
          }
        }}
      />
      <Button type="button" variant="outline" onClick={add} disabled={disabled || !name.trim()}>
        <Plus />
        Add page
      </Button>
    </div>
  );
}

function ReviewSection({ title, onEdit, children }: { title: string; onEdit: () => void; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border p-4">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="font-medium">{title}</h3>
        <Button type="button" variant="link" size="sm" onClick={onEdit}>
          Edit
        </Button>
      </div>
      <dl className="grid gap-2 sm:grid-cols-2">{children}</dl>
    </section>
  );
}

function ReviewItem({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-sm break-words">{children}</dd>
    </div>
  );
}

/** Shown while Sales types the client's details: the login the client will get, in big text. */
function ClientLoginNotice({ email, phone }: { email: string; phone: string }) {
  const password = defaultClientPassword(phone);
  return (
    <div className="grid gap-2 rounded-2xl border-2 border-primary/40 bg-primary/10 p-4 sm:col-span-2" role="note">
      <p className="flex items-center gap-2 text-sm font-semibold">
        <KeyRound className="size-4 text-primary" /> Client portal login (created when you share the booking link)
      </p>
      <p className="text-2xl font-black leading-tight sm:text-3xl">
        Password = phone number
        {password && <span className="ml-2 font-mono tracking-wider text-primary">{password}</span>}
      </p>
      <p className="text-base">
        Login email: <strong className="break-all">{email.trim() || "the email above"}</strong>
      </p>
      <p className="text-xs text-muted-foreground">
        Tell the client: sign in with this email and your phone number (10 digits, no +91) to track your website status and payments, then change the password.
      </p>
    </div>
  );
}

/** Plain names for fields, so the checklist says what to fill in. */
const FIELD_LABELS: Record<string, string> = {
  contactName: "Contact person's name",
  phone: "Phone / WhatsApp number",
  email: "Email",
  businessName: "Business name",
  category: "Type of business",
  city: "City",
  state: "State",
  pincode: "PIN code",
  address: "Address",
  referenceUrl: "Existing website link",
  packageName: "Website plan",
  designMode: "Design",
  templateId: "Design",
  pages: "Pages",
  pageMode: "Pages",
  deadline: "Deadline",
  priority: "Priority",
  referenceUrls: "Reference links",
  requirements: "Requirements",
  confirmed: "Confirmation",
};

function missingLabel(issue: z.core.$ZodIssue): string {
  const label = FIELD_LABELS[String(issue.path[0] ?? "")];
  return label ? `${label} — ${issue.message}` : issue.message;
}

/**
 * Always-visible list of what the current step still needs, right above
 * Continue. Turns green when the step is complete.
 */
function StepChecklist({ ref, title, issues, isLast }: { ref?: React.Ref<HTMLDivElement>; title: string; issues: z.core.$ZodIssue[]; isLast: boolean }) {
  // One line per field, first message wins.
  const seen = new Set<string>();
  const lines = issues.filter((i) => {
    const key = FIELD_LABELS[String(i.path[0] ?? "")] ?? i.message;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return (
    <div ref={ref} className="col-span-2 md:w-full" aria-live="polite">
      {lines.length === 0 ? (
        <p className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-sm font-semibold text-emerald-300">
          <CheckCircle2 className="size-5 shrink-0" /> {title} step complete — {isLast ? "you can submit" : "tap Continue"}
        </p>
      ) : (
        <div className="grid gap-1 rounded-xl border-2 border-amber-500/60 bg-amber-500/10 px-3 py-2">
          <p className="flex items-center gap-2 text-sm font-bold text-amber-200">
            <CircleAlert className="size-5 shrink-0" /> To continue, complete {lines.length === 1 ? "this" : `these ${lines.length}`}:
          </p>
          <ul className="grid max-h-28 gap-0.5 overflow-y-auto pl-7 text-sm">
            {lines.map((i) => (
              <li key={missingLabel(i)} className="list-disc">
                {missingLabel(i)}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
