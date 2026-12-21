/**
 * In-process PostgreSQL (PGlite) loaded with the real Supabase migrations.
 * A small stub reproduces the parts of Supabase the migrations depend on:
 * the anon/authenticated/service_role roles, auth.users + auth.uid(),
 * the storage schema, and Supabase's default grants on the public schema.
 * Queries can be run as a specific signed-in user so RLS is exercised for real.
 */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import type { Role } from "@/lib/domain/roles";

const SUPABASE_STUB = `
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
grant usage on schema public to anon, authenticated, service_role;

create schema auth;
create table auth.users (id uuid primary key, email text not null, last_sign_in_at timestamptz);
create function auth.uid() returns uuid language sql stable as $$
  select nullif(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub', '')::uuid
$$;
grant usage on schema auth to anon, authenticated, service_role;

create schema storage;
create table storage.buckets (
  id text primary key, name text not null, public boolean default false,
  file_size_limit bigint, allowed_mime_types text[]
);
create table storage.objects (
  id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets(id),
  name text not null, owner uuid, created_at timestamptz default now()
);
alter table storage.objects enable row level security;
grant usage on schema storage to authenticated, service_role;
grant select, insert, update, delete on storage.objects to authenticated;
grant all on storage.objects, storage.buckets to service_role;

alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
`;

export const MIGRATIONS_DIR = path.resolve(__dirname, "../../supabase/migrations");

export type Actor = string | "service" | "anon";

export class TestDb {
  constructor(public readonly db: PGlite) {}

  /** Run fn with the session switched to the given user (or the service role / anonymous visitor). */
  async as<T>(actor: Actor, fn: () => Promise<T>): Promise<T> {
    if (actor === "service") {
      await this.db.exec("set role service_role");
    } else if (actor === "anon") {
      // A signed-out website visitor (publishable key, no session).
      await this.db.exec("set role anon");
    } else {
      await this.db.query("select set_config('request.jwt.claims', $1, false)", [
        JSON.stringify({ sub: actor, role: "authenticated" }),
      ]);
      await this.db.exec("set role authenticated");
    }
    try {
      return await fn();
    } finally {
      await this.db.exec("reset role");
      await this.db.query("select set_config('request.jwt.claims', '', false)");
    }
  }

  async query<T = Record<string, unknown>>(actor: Actor, sql: string, params: unknown[] = []): Promise<T[]> {
    return this.as(actor, async () => (await this.db.query<T>(sql, params)).rows);
  }

  /** Call a public function with named arguments, e.g. rpc(uid, "submit_project", { p_project_id }). */
  async rpc<T = unknown>(actor: Actor, fn: string, args: Record<string, unknown> = {}): Promise<T> {
    const keys = Object.keys(args);
    const params = keys.map((k) => {
      const v = args[k];
      return v !== null && typeof v === "object" ? JSON.stringify(v) : v;
    });
    const argSql = keys.map((k, i) => `${k} => $${i + 1}`).join(", ");
    const rows = await this.query<{ result: T }>(actor, `select public.${fn}(${argSql}) as result`, params);
    return rows[0]?.result as T;
  }

  /** Superuser query (bypasses RLS) for test setup and inspection. */
  async admin<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
    return (await this.db.query<T>(sql, params)).rows;
  }

  async createStaff(role: Role, name = `${role} ${Math.random().toString(36).slice(2, 7)}`, active = true) {
    const id = crypto.randomUUID();
    const email = `${id.slice(0, 8)}@example.test`;
    await this.admin("insert into auth.users (id, email) values ($1, $2)", [id, email]);
    await this.admin(
      "insert into public.profiles (id, email, full_name, role, is_active) values ($1, $2, $3, $4, $5)",
      [id, email, name, role, active],
    );
    return id;
  }
}

/**
 * `salesHandoffGate: false` switches off the "paid before management" rule,
 * for tests about later steps that start from an already handed-over project.
 * The gate itself is tested with the default in sales-handoff.test.ts.
 * `fixedPrices: false` lets a test choose any project total, for split arithmetic.
 */
export async function createTestDb(options: { salesHandoffGate?: boolean; fixedPrices?: boolean } = {}): Promise<TestDb> {
  const db = new PGlite();
  await db.exec(SUPABASE_STUB);
  const files = readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith(".sql"))
    .sort();
  for (const file of files) {
    try {
      await db.exec(readFileSync(path.join(MIGRATIONS_DIR, file), "utf8"));
    } catch (error) {
      throw new Error(`Migration ${file} failed: ${(error as Error).message}`);
    }
  }
  // Both the gate and the manager/developer visibility rule ask this one function.
  if (options.salesHandoffGate === false) {
    await db.exec("create or replace function private.project_booking_confirmed(p_project_id uuid) returns boolean language sql stable set search_path = '' as 'select true'");
  }
  if (options.fixedPrices === false) await db.exec("alter table public.projects disable trigger projects_enforce_template_package_price");
  return new TestDb(db);
}

/** Valid intake payload for save_project_draft. */
export function intakePayload(overrides: { client?: object; project?: object; pages?: object[] } = {}) {
  const deadline = new Date(Date.now() + 14 * 86400_000).toISOString().slice(0, 10);
  return {
    p_client: {
      contact_name: "Asha Rao",
      phone: "+91 98765 43210",
      email: "asha@example.com",
      business_name: "Iron Temple Gym",
      category: "gym_fitness",
      city: "Pune",
      reference_url: "",
      ...overrides.client,
    },
    p_project: {
      deadline,
      priority: "normal",
      package_name: "Standard",
      budget_estimate: 2500000,
      // INR 16,000; new agreements round the approximately 30% booking to INR 500 steps.
      quote_amount: 1600000,
      reference_urls: ["https://example.com/inspiration"],
      requirements: "Bright, energetic design.",
      page_mode: "default",
      confirmed: true,
      design_mode: "custom",
      ...overrides.project,
    },
    p_pages: overrides.pages ?? [
      { name: "Home", is_default: true },
      { name: "About", is_default: true },
      { name: "Contact", is_default: true },
    ],
  };
}

/** Expect a promise to reject with a message matching the pattern. */
export async function expectDbError(promise: Promise<unknown>, pattern: RegExp) {
  try {
    await promise;
  } catch (error) {
    const message = (error as Error).message;
    if (!pattern.test(message)) {
      throw new Error(`Expected error matching ${pattern}, got: ${message}`);
    }
    return;
  }
  throw new Error(`Expected error matching ${pattern}, but the call succeeded`);
}

/**
 * Pay for a project the only legitimate way: request → founder approval →
 * payment link → verified provider event (apply_payment_event).
 */
export async function payProject(t: TestDb, projectId: string, manager: string, founder: string, mode: "live" | "test" | "simulated" = "test") {
  const [project] = await t.admin<{ status: string; payment_plan_version: number; quote_amount: number }>(
    "select status, payment_plan_version, quote_amount from projects where id = $1",
    [projectId],
  );
  const [{ total }] = await t.admin<{ total: number }>("select private.project_agreed_total($1) as total", [projectId]);
  const [{ paid }] = await t.admin<{ paid: number }>("select private.project_paid_total($1) as paid", [projectId]);
  const final = project.payment_plan_version === 1 && project.status === "ready_for_delivery";
  const kind = final ? "final" : "advance";
  const amount = final ? total - paid : Number((await t.admin<{ amount: number }>("select private.project_booking_amount($1, $2) as amount", [projectId, total]))[0].amount);
  const [existing] = final
    ? await t.admin<{ id: string; status: string; amount: number; razorpay_payment_link_id: string | null }>(
        "select id, status, amount, razorpay_payment_link_id from payments where project_id = $1 and kind = 'final' order by created_at desc limit 1",
        [projectId],
      )
    : [];
  const id = existing?.id ?? await t.rpc<string>(manager, "request_payment", {
    p_project_id: projectId,
    p_kind: kind,
    p_amount: amount,
    p_currency: "INR",
    p_description: "Project payment",
    p_notify_customer: false,
  });
  if (existing?.status === "awaiting_approval") {
    await t.rpc(founder, "review_payment_request", { p_payment_id: id, p_approve: true, p_note: null });
  } else if (!final) {
    // Bookings that follow an approved, accepted quote are approved by the rules.
    const [row] = await t.admin<{ status: string }>("select status from payments where id = $1", [id]);
    if (row.status === "awaiting_approval") await t.rpc(founder, "review_payment_request", { p_payment_id: id, p_approve: true, p_note: null });
  }
  const linkId = existing?.razorpay_payment_link_id ?? `plink_${crypto.randomUUID().slice(0, 12)}`;
  if (!existing?.razorpay_payment_link_id) {
    await t.rpc("service", "attach_payment_link", {
      p_payment_id: id,
      p_mode: mode,
      p_link_id: linkId,
      p_link_url: "https://rzp.io/i/test",
      p_expires_at: null,
      p_actor: founder,
    });
  }
  await t.rpc("service", "apply_payment_event", {
    p_event_id: `evt_${crypto.randomUUID()}`,
    p_event_type: "payment_link.paid",
    p_link_id: linkId,
    p_order_id: null,
    p_provider_payment_id: `pay_${crypto.randomUUID().slice(0, 12)}`,
    p_reference: null,
    p_amount: existing?.amount ?? amount,
    p_currency: "INR",
    p_refund_id: null,
    p_refund_amount: null,
    p_occurred_at: new Date().toISOString(),
    p_summary: {},
  });
  return id;
}

/**
 * Give a staff member a verified payout UPI ID the legitimate way: they add it
 * (confirming the warning), the founder reviews it. Optionally attach a
 * RazorpayX fund account as the validation job would.
 */
export async function verifyUpi(t: TestDb, person: string, founder: string, options: { fundAccountId?: string } = {}) {
  const upi = `${person.slice(0, 8)}@okbank`;
  await t.rpc(person, "set_my_payout_upi", { p_upi_id: upi, p_account_name: "Test Person", p_confirmed: true });
  const p_version = await destinationVersion(t,person);
  if (options.fundAccountId) {
    await t.rpc("service", "record_upi_validation", {
      p_version, p_profile_id: person, p_upi_id: upi, p_contact_id: "cont_TEST000001", p_fund_account_id: options.fundAccountId,
      p_validation_id: "fav_TEST000001", p_account_status: "active", p_registered_name: "TEST PERSON",
    });
  }
  await t.rpc(founder, "review_payout_destination", { p_version, p_profile_id: person, p_approve: true, p_note: "Name matches, INR 1 test received" });
  return upi;
}

/** Turn a project back into a pre-split (legacy) project, as if it existed before the split migration. */
export async function makeLegacyProject(t: TestDb, projectId: string) {
  await t.admin("select set_config('zep.attribution_change', 'on', false)");
  await t.admin("update projects set commission_split = null where id = $1", [projectId]);
  await t.admin("select set_config('zep.attribution_change', 'off', false)");
}

export async function destinationVersion(t: TestDb, person: string) {
  return (await t.admin<{ destination_version: string }>("select destination_version from payout_accounts where profile_id = $1",[person]))[0].destination_version;
}
