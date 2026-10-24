import { z } from "zod";

/**
 * Public configuration. Values are inlined by Next.js at build time, so they
 * must be referenced as literal `process.env.NEXT_PUBLIC_*` expressions.
 */
export function getPublicEnv() {
  return {
    supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
    supabasePublishableKey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "",
    appUrl: (process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000").replace(/\/+$/, ""),
  };
}

export function isSupabaseConfigured(): boolean {
  const env = getPublicEnv();
  return Boolean(env.supabaseUrl && env.supabasePublishableKey);
}

const paymentsModeSchema = z.enum(["simulated", "razorpay"]).default("simulated");
const paymentSimulationSchema = z.enum(["demo", "real"]);

export type PaymentsMode = z.infer<typeof paymentsModeSchema>;

/** Staff payouts: recorded by hand (default) or sent through RazorpayX. */
const payoutsModeSchema = z.enum(["manual", "razorpayx"]).default("manual");
export type PayoutsMode = z.infer<typeof payoutsModeSchema>;

/** Server-only configuration. Never import the return value into client code. */
export function getServerEnv() {
  const simulationRaw = process.env.PAYMENT_SIMULATION;
  const simulation = paymentSimulationSchema.safeParse(simulationRaw || undefined);
  const legacyMode = paymentsModeSchema.safeParse(process.env.PAYMENTS_MODE || undefined);
  const paymentsMode = simulationRaw
    ? simulation.success
      ? simulation.data === "demo" ? "simulated" : "razorpay"
      : "simulated"
    : legacyMode.success ? legacyMode.data : "simulated";
  const keyId = process.env.RAZORPAY_KEY_ID ?? "";
  const payouts = payoutsModeSchema.safeParse(process.env.PAYOUTS_MODE || undefined);
  return {
    supabaseSecretKey: process.env.SUPABASE_SECRET_KEY ?? "",
    paymentsMode: paymentsMode as PaymentsMode,
    paymentSimulation: paymentsMode === "simulated" ? "demo" as const : "real" as const,
    razorpayKeyId: keyId,
    razorpayKeySecret: process.env.RAZORPAY_KEY_SECRET ?? "",
    razorpayWebhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET ?? "",
    razorpayEnvironment: keyId.startsWith("rzp_live_") ? ("live" as const) : ("test" as const),
    payoutsMode: (payouts.success ? payouts.data : "manual") as PayoutsMode,
    razorpayxAccountNumber: process.env.RAZORPAYX_ACCOUNT_NUMBER ?? "",
    cronSecret: process.env.CRON_SECRET ?? "",
    cleanupAllowDestructive: process.env.CLEANUP_ALLOW_DESTRUCTIVE === "true",
    cleanupDraftRetentionDays: clampInt(process.env.CLEANUP_DRAFT_RETENTION_DAYS, 60, 14, 3650),
    isProduction: process.env.NODE_ENV === "production",
  };
}

function clampInt(raw: string | undefined, fallback: number, min: number, max: number) {
  const n = Number.parseInt(raw ?? "", 10);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}
