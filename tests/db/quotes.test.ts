import { beforeAll, describe, expect, it } from "vitest";
import { calculatePrice, type GstMode, type PackageAddon } from "@/lib/domain/pricing";
import { createTestDb, expectDbError, intakePayload, type TestDb } from "./harness";

let t: TestDb;
let founder: string, manager: string, sales: string, dev: string, client: string;

const ADDONS: PackageAddon[] = [
  { code: "seo-setup", name: "SEO setup", price: 499_900 },
  { code: "logo", name: "Logo design", price: 299_999 },
  { code: "whatsapp", name: "WhatsApp chat button", price: 99_950 },
];

function packageInput(overrides: Record<string, unknown> = {}) {
  return {
    slug: `pkg-${Math.random().toString(36).slice(2, 8)}`,
    name: "Business Website",
    description: "A complete website for a small business.",
    mode: "instant",
    base_price: 1_499_900,
    included_pages: 5,
    features: ["Mobile friendly", "Contact form"],
    addons: ADDONS,
    extra_page_price: 150_000,
    max_extra_pages: 10,
    gst_mode: "exclusive",
    gst_rate_bp: 1800,
    delivery_days: 14,
    terms: "50% work starts after payment.",
    is_active: true,
    checkout_preapproved: false,
    sort_order: 1,
    ...overrides,
  };
}

async function createPackage(overrides: Record<string, unknown> = {}) {
  const input = packageInput(overrides);
  const id = await t.rpc<string>(founder, "save_service_package", { p_package_id: null, p_package: input });
  return { id, slug: input.slug as string, input };
}

async function createLead(name = "Meera Shah", phone = `+91 9${Math.floor(100000000 + Math.random() * 899999999)}`) {
  const ref = await t.rpc<string>("service", "submit_public_lead", {
    p_name: name,
    p_phone: phone,
    p_email: "meera@example.com",
    p_business_name: "Meera Bakes",
    p_category: "restaurant",
    p_city: "Surat",
    p_service: "website",
    p_template_id: "",
    p_message: "Need a menu website",
    p_referral_code: null,
    p_ip_hash: null,
  });
  const [lead] = await t.admin<{ id: string }>("select id from leads where reference = $1", [ref]);
  return lead.id;
}

const validUntil = () => new Date(Date.now() + 10 * 86400_000).toISOString().slice(0, 10);

async function createQuote(actor: string, args: Record<string, unknown>) {
  return t.rpc<string>(actor, "create_quote", {
    p_lead_id: null,
    p_project_id: null,
    p_extra_pages: 0,
    p_addons: "{}",
    p_adjustment: 0,
    p_adjustment_reason: null,
    p_terms: "",
    p_valid_until: validUntil(),
    p_internal_note: "Customer is price sensitive — internal",
    ...args,
  });
}

function instantOrder(slug: string, expectedTotal: number | null, overrides: Record<string, unknown> = {}) {
  return t.rpc<Record<string, unknown>>("service", "create_instant_order", {
    p_package_slug: slug,
    p_extra_pages: 0,
    p_addons: "{}",
    p_expected_total: expectedTotal,
    p_customer: {
      name: "Ravi Kumar",
      phone: `+91 8${Math.floor(100000000 + Math.random() * 899999999)}`,
      email: "ravi@example.com",
      business_name: "Ravi Fitness",
      category: "gym_fitness",
      city: "Indore",
      message: "Please use orange colours",
    },
    p_template: { template_id: "gym-power", template_version: 1, template_snapshot: { id: "gym-power", version: 1, name: "Power Gym", pages: ["Home", "Contact"] } },
    p_referral_code: null,
    p_ip_hash: null,
    ...overrides,
  });
}

beforeAll(async () => {
  t = await createTestDb({ salesHandoffGate: false, fixedPrices: false });
  founder = await t.createStaff("founder");
  manager = await t.createStaff("manager");
  sales = await t.createStaff("sales");
  dev = await t.createStaff("developer");
  client = await t.createStaff("client" as never);
});

describe("service packages", () => {
  it("can be created and changed only by the founder", async () => {
    const { id } = await createPackage();
    for (const who of [manager, sales, dev, client]) {
      await expectDbError(t.rpc(who, "save_service_package", { p_package_id: null, p_package: packageInput() }), /permission/i);
      await expectDbError(t.rpc(who, "save_service_package", { p_package_id: id, p_package: packageInput() }), /permission/i);
      await expectDbError(t.query(who, "update service_packages set base_price = 1 where id = $1", [id]), /permission denied/);
      await expectDbError(
        t.query(who, "insert into service_packages (slug, name, mode, base_price, included_pages, delivery_days, price_approved_by, created_by, updated_by) values ('x-y-z', 'X', 'instant', 1, 1, 1, $1, $1, $1)", [who]),
        /permission denied/,
      );
    }
    await expectDbError(t.rpc("anon", "save_service_package", { p_package_id: null, p_package: packageInput() }), /permission denied/);
  });

  it("validates the package and the most expensive combination", async () => {
    await expectDbError(t.rpc(founder, "save_service_package", { p_package_id: null, p_package: packageInput({ slug: "Bad Slug" }) }), /web address/);
    await expectDbError(
      t.rpc(founder, "save_service_package", { p_package_id: null, p_package: packageInput({ mode: "quote", checkout_preapproved: true }) }),
      /Only instant-checkout packages/,
    );
    await expectDbError(
      t.rpc(founder, "save_service_package", { p_package_id: null, p_package: packageInput({ addons: [ADDONS[0], ADDONS[0]] }) }),
      /same name/,
    );
    await expectDbError(t.rpc(founder, "save_service_package", { p_package_id: null, p_package: packageInput({ base_price: 12.5 }) }), /whole number/);
    await expectDbError(
      t.rpc(founder, "save_service_package", { p_package_id: null, p_package: packageInput({ base_price: 9_900_000_000 }) }),
      /too large/,
    );
  });

  it("bumps the price version and records the founder only when pricing changes", async () => {
    const { id, input } = await createPackage();
    await t.rpc(founder, "save_service_package", { p_package_id: id, p_package: { ...input, description: "New words" } });
    let [row] = await t.admin<{ price_version: number }>("select price_version from service_packages where id = $1", [id]);
    expect(row.price_version).toBe(1);
    const otherFounder = await t.createStaff("founder");
    await t.rpc(otherFounder, "save_service_package", { p_package_id: id, p_package: { ...input, base_price: 1_599_900 } });
    [row] = await t.admin<{ price_version: number; price_approved_by: string }>("select price_version, price_approved_by from service_packages where id = $1", [id]);
    expect(row).toMatchObject({ price_version: 2, price_approved_by: otherFounder });
    const logs = await t.admin("select id from audit_logs where action = 'package.updated' and entity_id = $1", [id]);
    expect(logs).toHaveLength(2);
  });

  it("are readable by staff, hidden from clients, and public only through the safe catalogue", async () => {
    const hidden = await createPackage({ is_active: false, name: "Hidden draft" });
    expect((await t.query(sales, "select id from service_packages")).length).toBeGreaterThan(0);
    expect(await t.query(client, "select id from service_packages")).toEqual([]);
    await expectDbError(t.query("anon", "select id from service_packages"), /permission denied/);
    const list = await t.rpc<Record<string, unknown>[]>("anon", "get_public_packages");
    expect(list.length).toBeGreaterThan(0);
    expect(list.some((p) => p.slug === hidden.slug)).toBe(false);
    for (const p of list) {
      expect(p).not.toHaveProperty("price_approved_by");
      expect(p).not.toHaveProperty("checkout_preapproved");
      expect(p).not.toHaveProperty("id");
    }
    await expectDbError(t.rpc("anon", "price_public_package", { p_slug: hidden.slug, p_extra_pages: 0, p_addons: "{}" }), /not available/);
  });
});

describe("pricing", () => {
  const cases: { gst: GstMode; rate: number; base: number; extraPrice: number; extra: number; addons: string[]; adjustment: number }[] = [
    { gst: "exclusive", rate: 1800, base: 1_499_900, extraPrice: 150_000, extra: 3, addons: ["logo", "seo-setup"], adjustment: 0 },
    { gst: "exclusive", rate: 1800, base: 333_333, extraPrice: 77_777, extra: 1, addons: ["whatsapp"], adjustment: -12_345 },
    { gst: "inclusive", rate: 1800, base: 1_180_000, extraPrice: 0, extra: 0, addons: [], adjustment: 0 },
    { gst: "inclusive", rate: 1800, base: 999_999, extraPrice: 123_457, extra: 7, addons: ["logo", "whatsapp", "seo-setup"], adjustment: 50_001 },
    { gst: "inclusive", rate: 500, base: 1, extraPrice: 0, extra: 0, addons: [], adjustment: 0 },
    { gst: "none", rate: 1800, base: 2_500_000, extraPrice: 100_000, extra: 2, addons: ["logo"], adjustment: -2_500_000 },
    { gst: "exclusive", rate: 2800, base: 5, extraPrice: 3, extra: 10, addons: [], adjustment: 0 },
  ];

  it("gives the same result in SQL and TypeScript (paise, half-up GST)", async () => {
    for (const c of cases) {
      const { id, input } = await createPackage({ gst_mode: c.gst, gst_rate_bp: c.rate, base_price: c.base, extra_page_price: c.extraPrice });
      const [row] = await t.admin<{ price: unknown }>(
        "select private.price_package(p, $2, $3::text[], $4) as price from service_packages p where id = $1",
        [id, c.extra, `{${c.addons.join(",")}}`, c.adjustment],
      );
      const ts = calculatePrice(
        { ...input, addons: ADDONS, gst_mode: c.gst } as never,
        { extraPages: c.extra, addons: c.addons, adjustment: c.adjustment },
      );
      expect(row.price, JSON.stringify(c)).toEqual(ts);
      expect(ts.taxable_amount + ts.tax_amount).toBe(ts.total);
    }
  });

  it("rejects add-ons and page counts the package does not offer", async () => {
    const { slug } = await createPackage({ max_extra_pages: 2 });
    const preview = await t.rpc<{ price: { total: number } }>("anon", "price_public_package", { p_slug: slug, p_extra_pages: 2, p_addons: "{logo}" });
    expect(preview.price.total).toBe(Math.floor(((1_499_900 + 2 * 150_000 + 299_999) * 1800 + 5000) / 10000) + 1_499_900 + 2 * 150_000 + 299_999);
    await expectDbError(t.rpc("anon", "price_public_package", { p_slug: slug, p_extra_pages: 3, p_addons: "{}" }), /up to 2 extra pages/);
    await expectDbError(t.rpc("anon", "price_public_package", { p_slug: slug, p_extra_pages: -1, p_addons: "{}" }), /up to 2 extra pages/);
    await expectDbError(t.rpc("anon", "price_public_package", { p_slug: slug, p_extra_pages: 0, p_addons: "{free-hosting}" }), /add-ons is not available/);
  });
});

describe("quotes", () => {
  it("are prepared by founder/manager only, and the price always comes from the package", async () => {
    const { id: packageId } = await createPackage({ mode: "quote" });
    const leadId = await createLead();
    for (const who of [sales, dev, client]) {
      await expectDbError(createQuote(who, { p_lead_id: leadId, p_package_id: packageId }), /permission/i);
    }
    await expectDbError(t.rpc("anon", "create_quote", { p_lead_id: leadId }), /permission denied|does not exist/);
    // Prices are locked: no discount or surcharge can be typed into a quote.
    await expectDbError(createQuote(manager, { p_lead_id: leadId, p_package_id: packageId, p_adjustment: -10_000 }), /reason for the discount|prices are fixed/i);
    await expectDbError(createQuote(manager, { p_lead_id: leadId, p_package_id: packageId, p_addons: "{made-up}" }), /add-ons is not available/);
    await expectDbError(
      createQuote(manager, { p_lead_id: leadId, p_package_id: packageId, p_adjustment: -100_000, p_adjustment_reason: "Festival offer" }),
      /prices are fixed/i,
    );

    const quoteId = await createQuote(manager, {
      p_lead_id: leadId,
      p_package_id: packageId,
      p_extra_pages: 2,
      p_addons: "{logo}",
    });
    const [v] = await t.admin<{ total: string; created_by: string; adjustment_reason: string; approved_by: string | null }>(
      "select total, created_by, adjustment_reason, approved_by from quote_versions where quote_id = $1",
      [quoteId],
    );
    const pre = 1_499_900 + 2 * 150_000 + 299_999;
    expect(Number(v.total)).toBe(pre + Math.floor((pre * 1800 + 5000) / 10000));
    expect(v).toMatchObject({ created_by: manager, approved_by: null });

    // No direct writes, ever.
    for (const who of [founder, manager]) {
      await expectDbError(t.query(who, "update quotes set status = 'accepted' where id = $1", [quoteId]), /permission denied/);
      await expectDbError(t.query(who, "update quote_versions set total = 1 where quote_id = $1", [quoteId]), /permission denied/);
    }
  });

  it("are visible to managers and the referring sales agent, not developers or clients", async () => {
    const { id: packageId } = await createPackage({ mode: "quote" });
    const leadId = await createLead();
    await t.admin("update leads set assigned_to = $1 where id = $2", [sales, leadId]);
    const quoteId = await createQuote(founder, { p_lead_id: leadId, p_package_id: packageId });
    expect(await t.query(manager, "select id from quotes where id = $1", [quoteId])).toHaveLength(1);
    expect(await t.query(sales, "select id from quotes where id = $1", [quoteId])).toHaveLength(0);
    expect(await t.query(sales, "select id from quote_versions where quote_id = $1", [quoteId])).toHaveLength(0);
    const otherSales = await t.createStaff("sales");
    for (const who of [dev, client, otherSales]) {
      expect(await t.query(who, "select id from quotes where id = $1", [quoteId])).toEqual([]);
      expect(await t.query(who, "select id from quote_versions where quote_id = $1", [quoteId])).toEqual([]);
    }
  });

  it("are versioned, need approval before sending, and lock after the customer accepts", async () => {
    const { id: packageId } = await createPackage({ mode: "quote" });
    const leadId = await createLead();
    const quoteId = await createQuote(manager, { p_lead_id: leadId, p_package_id: packageId });
    await expectDbError(t.rpc(manager, "issue_quote_link", { p_quote_id: quoteId, p_days: 7 }), /Approve the quote/);
    await t.rpc(founder, "approve_quote", { p_quote_id: quoteId });
    const token1 = await t.rpc<string>(manager, "issue_quote_link", { p_quote_id: quoteId, p_days: 7 });
    expect(token1).toMatch(/^[0-9a-f]{64}$/);
    // Only the hash is stored.
    const [stored] = await t.admin<{ token_hash: string }>("select token_hash from quotes where id = $1", [quoteId]);
    expect(stored.token_hash).not.toBe(token1);

    // CRM: the enquiry moves to "quote sent" with a history entry.
    const [crm] = await t.admin<{ status: string }>("select status from leads where id = $1", [leadId]);
    expect(crm.status).toBe("quote_sent");
    const sentLog = await t.admin("select id from lead_activities where lead_id = $1 and to_status = 'quote_sent' and from_status = 'new'", [leadId]);
    expect(sentLog).toHaveLength(1);

    const view1 = await t.rpc<Record<string, unknown>>("anon", "get_public_quote", { p_token: token1 });
    expect(view1).toMatchObject({ status: "sent", version: 1, customer_name: "Meera Shah", booking_rule: 3 });

    // Revising needs a reason, creates version 2, and kills the old link.
    await expectDbError(
      t.rpc(manager, "revise_quote", {
        p_quote_id: quoteId, p_package_id: packageId, p_extra_pages: 1, p_addons: "{}", p_adjustment: 0,
        p_adjustment_reason: null, p_terms: "", p_valid_until: validUntil(), p_change_reason: " ",
      }),
      /Explain why/,
    );
    const v2 = await t.rpc<number>(founder, "revise_quote", {
      p_quote_id: quoteId, p_package_id: packageId, p_extra_pages: 1, p_addons: "{}", p_adjustment: 0,
      p_adjustment_reason: null, p_terms: "", p_valid_until: validUntil(), p_change_reason: "Customer asked for one more page",
    });
    expect(v2).toBe(2);
    await expectDbError(t.rpc("anon", "get_public_quote", { p_token: token1 }), /invalid or has expired/);
    const history = await t.admin<{ version: number; created_by: string; change_reason: string | null }>(
      "select version, created_by, change_reason from quote_versions where quote_id = $1 order by version",
      [quoteId],
    );
    expect(history).toEqual([
      { version: 1, created_by: manager, change_reason: null },
      { version: 2, created_by: founder, change_reason: "Customer asked for one more page" },
    ]);
    const [revised] = await t.admin<{ metadata: { total: { from: number; to: number }; reason: string } }>(
      "select metadata from audit_logs where action = 'quote.revised' and entity_id = $1",
      [quoteId],
    );
    expect(revised.metadata.reason).toBe("Customer asked for one more page");
    expect(revised.metadata.total.from).not.toBe(revised.metadata.total.to);

    await t.rpc(manager, "approve_quote", { p_quote_id: quoteId });
    const token2 = await t.rpc<string>(manager, "issue_quote_link", { p_quote_id: quoteId, p_days: 7 });
    // A customer who opened version 1 cannot accept a different price.
    await expectDbError(t.rpc("anon", "respond_to_quote", { p_token: token2, p_version: 1, p_accept: true, p_name: "Meera Shah" }), /updated after you opened/);
    await expectDbError(t.rpc("anon", "respond_to_quote", { p_token: token2, p_version: 2, p_accept: true, p_name: "" }), /Type your full name/);
    expect(await t.rpc("anon", "respond_to_quote", { p_token: token2, p_version: 2, p_accept: true, p_name: "Meera Shah" })).toBe("accepted");
    await expectDbError(t.rpc("anon", "respond_to_quote", { p_token: token2, p_version: 2, p_accept: false }), /already been accepted/);

    // Locked: no revisions, no withdrawal, not even by a superuser bypassing the functions.
    await expectDbError(
      t.rpc(founder, "revise_quote", {
        p_quote_id: quoteId, p_package_id: packageId, p_extra_pages: 0, p_addons: "{}", p_adjustment: 0,
        p_adjustment_reason: null, p_terms: "", p_valid_until: validUntil(), p_change_reason: "Try to change price",
      }),
      /locked/,
    );
    await expectDbError(t.rpc(founder, "withdraw_quote", { p_quote_id: quoteId, p_reason: "nope" }), /locked/);
    await expectDbError(t.admin("update quotes set current_version = 3 where id = $1", [quoteId]), /locked/);
    await expectDbError(t.admin("update quote_versions set total = 1 where quote_id = $1", [quoteId]), /cannot be changed/);
    await expectDbError(t.admin("delete from quote_versions where quote_id = $1", [quoteId]), /cannot be deleted/);
    const after = await t.rpc<Record<string, unknown>>("anon", "get_public_quote", { p_token: token2 });
    expect(after).toMatchObject({ status: "accepted", version: 2, accepted_by_name: "Meera Shah", payment: null });
  });

  it("show customers nothing internal and only work with a valid, unexpired token", async () => {
    const { id: packageId } = await createPackage({ mode: "quote" });
    const quoteId = await createQuote(manager, {
      p_lead_id: await createLead(),
      p_package_id: packageId,
      p_internal_note: "SECRET-NOTE",
    });
    await t.rpc(manager, "approve_quote", { p_quote_id: quoteId });
    const token = await t.rpc<string>(manager, "issue_quote_link", { p_quote_id: quoteId, p_days: 3 });
    const view = await t.rpc<Record<string, unknown>>("anon", "get_public_quote", { p_token: token });
    const text = JSON.stringify(view);
    expect(text).not.toMatch(/SECRET-NOTE|internal_note|created_by|approved_by/);
    expect(text).not.toContain(manager);
    expect(view.lines).not.toEqual(expect.arrayContaining([expect.objectContaining({ kind: "adjustment" })]));

    for (const bad of ["", "abc", token.slice(0, 63), "f".repeat(64), token.toUpperCase()]) {
      await expectDbError(t.rpc("anon", "get_public_quote", { p_token: bad }), /invalid or has expired/);
      await expectDbError(t.rpc("anon", "respond_to_quote", { p_token: bad, p_version: 1, p_accept: true, p_name: "X Y" }), /invalid or has expired/);
    }
    await t.admin("update quotes set token_expires_at = now() - interval '1 minute' where id = $1", [quoteId]);
    await expectDbError(t.rpc("anon", "get_public_quote", { p_token: token }), /invalid or has expired/);

    // A fresh link works; declining records the reason for staff.
    const token2 = await t.rpc<string>(founder, "issue_quote_link", { p_quote_id: quoteId, p_days: 3 });
    expect(await t.rpc("anon", "respond_to_quote", { p_token: token2, p_version: 1, p_accept: false, p_reason: "Too expensive" })).toBe("declined");
    const [row] = await t.query<{ status: string; decline_reason: string }>(manager, "select status, decline_reason from quotes where id = $1", [quoteId]);
    expect(row).toEqual({ status: "declined", decline_reason: "Too expensive" });
    const told = await t.admin("select id from notifications where user_id = $1 and title = 'Quote declined'", [founder]);
    expect(told.length).toBeGreaterThan(0);
  });

  it("cannot be accepted after the valid-until date", async () => {
    const { id: packageId } = await createPackage({ mode: "quote" });
    const quoteId = await createQuote(manager, { p_lead_id: await createLead(), p_package_id: packageId });
    await t.rpc(manager, "approve_quote", { p_quote_id: quoteId });
    const token = await t.rpc<string>(manager, "issue_quote_link", { p_quote_id: quoteId, p_days: 30 });
    // Simulate time passing (superuser bypasses the immutability trigger by disabling it for this setup step).
    await t.admin("alter table quote_versions disable trigger quote_versions_immutable");
    await t.admin("update quote_versions set valid_until = current_date - 1 where quote_id = $1", [quoteId]);
    await t.admin("alter table quote_versions enable trigger quote_versions_immutable");
    expect(await t.rpc<Record<string, unknown>>("anon", "get_public_quote", { p_token: token })).toMatchObject({ status: "expired" });
    await expectDbError(t.rpc("anon", "respond_to_quote", { p_token: token, p_version: 1, p_accept: true, p_name: "Meera Shah" }), /expired/);
  });

  it("turn into a normal payment request only after acceptance — never paid automatically", async () => {
    const { id: packageId } = await createPackage({ mode: "quote" });
    const projectId = await t.rpc<string>(sales, "save_project_draft", { p_project_id: null, ...intakePayload() });
    await t.rpc(sales, "submit_project", { p_project_id: projectId });
    const quoteId = await createQuote(manager, { p_project_id: projectId, p_package_id: packageId });
    await expectDbError(t.rpc(manager, "request_quote_payment", { p_quote_id: quoteId, p_kind: "advance" }), /after the customer accepts/);
    await t.rpc(manager, "approve_quote", { p_quote_id: quoteId });
    const token = await t.rpc<string>(manager, "issue_quote_link", { p_quote_id: quoteId, p_days: 7 });
    await t.rpc("anon", "respond_to_quote", { p_token: token, p_version: 1, p_accept: true, p_name: "Asha Rao" });
    // Prices normally come from the catalog; this quote is the agreed total here.
    await t.admin("update projects set quote_amount = (select total from quote_versions where quote_id = $2) where id = $1", [projectId, quoteId]);

    const [{ total }] = await t.admin<{ total: string }>("select total from quote_versions where quote_id = $1", [quoteId]);
    const [{ booking }] = await t.admin<{ booking: number }>("select private.rounded_booking_amount($1::bigint) as booking", [total]);
    await expectDbError(t.rpc(sales, "request_quote_payment", { p_quote_id: quoteId, p_kind: "advance" }), /permission/i);
    await expectDbError(
      t.rpc(manager, "request_quote_payment", { p_quote_id: quoteId, p_kind: "advance", p_amount: Number(total) + 1 }),
      /booking payment is INR/,
    );
    const advance = await t.rpc<string>(manager, "request_quote_payment", { p_quote_id: quoteId, p_kind: "advance", p_amount: booking });
    await expectDbError(t.rpc(manager, "request_quote_payment", { p_quote_id: quoteId, p_kind: "final" }), /after the manager approves the preview/);
    await expectDbError(t.rpc(manager, "request_quote_payment", { p_quote_id: quoteId, p_kind: "other" }), /Choose the booking payment or final payment stage/);

    const rows = await t.admin<{ id: string; status: string; amount: string; amount_paid: string; quote_id: string }>(
      "select id, status, amount, amount_paid, quote_id from payments where quote_id = $1 order by amount",
      [quoteId],
    );
    // The quote was staff-approved and accepted, so the booking is approved by
    // the rules (no second founder approval) — but it is still unpaid.
    expect(rows.map((r) => [r.id, r.status, Number(r.amount), Number(r.amount_paid)])).toEqual([[advance, "approved", booking, 0]]);
    const [audit] = await t.admin<{ action: string }>("select action from audit_logs where entity_id = $1 and action like 'payment.%'", [advance]);
    expect(audit.action).toBe("payment.booking_auto_approved");
    const view = await t.rpc<{ payment: { paid: boolean; pay_url: string | null } }>("anon", "get_public_quote", { p_token: token });
    expect(view.payment).toMatchObject({ paid: false, pay_url: null });
  });

  it("for an enquiry need a project before payment can be requested", async () => {
    const { id: packageId } = await createPackage({ mode: "quote" });
    const leadId = await createLead();
    const quoteId = await createQuote(manager, { p_lead_id: leadId, p_package_id: packageId });
    await t.rpc(manager, "approve_quote", { p_quote_id: quoteId });
    const token = await t.rpc<string>(manager, "issue_quote_link", { p_quote_id: quoteId, p_days: 7 });
    await t.rpc("anon", "respond_to_quote", { p_token: token, p_version: 1, p_accept: true, p_name: "Meera Shah" });
    await expectDbError(t.rpc(manager, "request_quote_payment", { p_quote_id: quoteId, p_kind: "advance" }), /Convert the enquiry/);
    const projectId = await t.rpc<string>(manager, "convert_lead_to_project", { p_lead_id: leadId });
    // Drafts cannot take payments (existing rule) — the project must be submitted first.
    await expectDbError(t.rpc(manager, "request_quote_payment", { p_quote_id: quoteId, p_kind: "advance" }), /draft project/);
    // The accepted (locked) quote may still be linked to the project.
    const [row] = await t.admin<{ project_id: string | null }>("select project_id from quotes where id = $1", [quoteId]);
    expect(row.project_id === null || row.project_id === projectId).toBe(true);
  });
});

describe("instant purchase", () => {
  it("is service-role only and re-prices on the server (tampering is refused)", async () => {
    const { slug } = await createPackage({ checkout_preapproved: true });
    for (const who of ["anon", sales, manager, founder, client]) {
      await expectDbError(
        t.rpc(who, "create_instant_order", { p_package_slug: slug, p_extra_pages: 0, p_addons: "{}", p_expected_total: 1, p_customer: {}, p_template: {}, p_referral_code: null, p_ip_hash: null }),
        /permission denied/,
      );
    }
    await expectDbError(instantOrder(slug, 100), /price has changed/);
    await expectDbError(instantOrder(slug, null), /price has changed/);
    await expectDbError(instantOrder(slug, 0, { p_extra_pages: 50 }), /up to 10 extra pages/);
    await expectDbError(instantOrder(slug, 0, { p_addons: "{free-everything}" }), /add-ons is not available/);
    const quoteOnly = await createPackage({ mode: "quote" });
    await expectDbError(instantOrder(quoteOnly.slug, 0), /cannot be bought online/);
    const inactive = await createPackage({ is_active: false });
    await expectDbError(instantOrder(inactive.slug, 0), /cannot be bought online/);
    expect(await t.admin("select id from payments where quote_id is not null and description like 'Online order%'")).toEqual([]);
  });

  it("creates an accepted, locked order and a pre-approved request that is paid only by a verified event", async () => {
    const { id: packageId, slug } = await createPackage({ checkout_preapproved: true });
    const preview = await t.rpc<{ price: { total: number } }>("anon", "price_public_package", { p_slug: slug, p_extra_pages: 1, p_addons: "{whatsapp}" });
    const order = await instantOrder(slug, preview.price.total, {
      p_extra_pages: 1,
      p_addons: "{whatsapp}",
      p_template: {
        template_id: "gym-power",
        template_version: 1,
        template_snapshot: { id: "gym-power", version: 1, name: "Power Gym", pages: ["Home", "Classes", "Contact"] },
      },
    });
    expect(order).toMatchObject({ payment_status: "approved", total: preview.price.total, approved_by: founder });

    const [payment] = await t.admin<{ status: string; amount: string; amount_paid: string; approved_by: string; requested_by: string; paid_at: string | null }>(
      "select status, amount, amount_paid, approved_by, requested_by, paid_at from payments where id = $1",
      [order.payment_id],
    );
    expect(payment).toMatchObject({ status: "approved", approved_by: founder, requested_by: founder, paid_at: null });
    const [{ booking }] = await t.admin<{ booking: number }>("select private.rounded_booking_amount($1::bigint) as booking", [preview.price.total]);
    expect(Number(payment.amount)).toBe(booking);
    expect(Number(payment.amount_paid)).toBe(0);

    const [project] = await t.admin<{ status: string; template_id: string; acquisition: string; discount_percent: string | null }>(
      "select status, template_id, acquisition, discount_percent from projects where id = $1",
      [order.project_id],
    );
    expect(project).toMatchObject({ status: "submitted", template_id: "gym-power", acquisition: "direct" });
    expect(Number(project.discount_percent)).toBe(0);
    const pages = await t.admin<{ name: string }>("select name from project_pages where project_id = $1 order by sort_order", [order.project_id]);
    expect(pages.map((p) => p.name)).toEqual(["Home", "Classes", "Contact"]);

    const [quote] = await t.admin<{ status: string; source: string; package_id: string }>(
      "select q.status, q.source, v.package_id from quotes q join quote_versions v on v.quote_id = q.id where q.id = $1",
      [order.quote_id],
    );
    expect(quote).toEqual({ status: "accepted", source: "instant", package_id: packageId });
    const [lead] = await t.admin<{ status: string; project_id: string }>("select l.status, l.project_id from leads l join quotes q on q.lead_id = l.id where q.id = $1", [order.quote_id]);
    expect(lead).toEqual({ status: "won", project_id: order.project_id });
    const activity = await t.admin<{ kind: string }>("select kind from lead_activities la join quotes q on q.lead_id = la.lead_id where q.id = $1", [order.quote_id]);
    expect(activity.map((a) => a.kind)).toEqual(expect.arrayContaining(["created", "converted"]));
    await expectDbError(t.admin("update quotes set status = 'declined' where id = $1", [order.quote_id]), /locked/);
    const audit = await t.admin<{ action: string }>("select action from audit_logs where entity_id in ($1, $2) order by created_at", [order.quote_id, order.payment_id]);
    expect(audit.map((a) => a.action)).toEqual(expect.arrayContaining(["order.created", "payment.requested", "payment.preapproved"]));

    // The customer page shows the order but no payment button until the link exists.
    let view = await t.rpc<{ status: string; payment: { paid: boolean; pay_url: string | null; status: string } }>("anon", "get_public_quote", { p_token: order.token });
    expect(view.status).toBe("accepted");
    expect(view.payment).toMatchObject({ status: "approved", paid: false, pay_url: null });

    // Provider link → customer pays → verified event. A wrong amount is refused first.
    const linkId = `plink_${crypto.randomUUID().slice(0, 12)}`;
    await t.rpc("service", "attach_payment_link", {
      p_payment_id: order.payment_id, p_mode: "test", p_link_id: linkId, p_link_url: "https://rzp.io/i/order", p_expires_at: null, p_actor: null,
    });
    view = await t.rpc("anon", "get_public_quote", { p_token: order.token });
    expect(view.payment).toMatchObject({ status: "created", paid: false, pay_url: "https://rzp.io/i/order" });
    const event = (amount: number) => ({
      p_event_id: `evt_${crypto.randomUUID()}`, p_event_type: "payment_link.paid", p_link_id: linkId, p_order_id: null,
      p_provider_payment_id: `pay_${crypto.randomUUID().slice(0, 12)}`, p_reference: null, p_amount: amount, p_currency: "INR",
      p_refund_id: null, p_refund_amount: null, p_occurred_at: new Date().toISOString(), p_summary: {},
    });
    await t.rpc("service", "apply_payment_event", event(booking - 1));
    view = await t.rpc("anon", "get_public_quote", { p_token: order.token });
    expect(view.payment.paid).toBe(false);
    await t.rpc("service", "apply_payment_event", event(booking));
    view = await t.rpc("anon", "get_public_quote", { p_token: order.token });
    expect(view.payment).toMatchObject({ status: "paid", paid: true, pay_url: null });
  });

  it("waits for founder approval when the package is not pre-approved", async () => {
    const { slug } = await createPackage({ checkout_preapproved: false, base_price: 999_900, gst_mode: "inclusive" });
    const order = await instantOrder(slug, 999_900);
    expect(order.payment_status).toBe("awaiting_approval");
    const told = await t.admin("select id from notifications where user_id = $1 and title = 'Online order needs payment approval'", [founder]);
    expect(told.length).toBeGreaterThan(0);
    // The link cannot be created before approval.
    await expectDbError(
      t.rpc("service", "attach_payment_link", { p_payment_id: order.payment_id, p_mode: "test", p_link_id: "plink_x", p_link_url: "https://rzp.io/i/x", p_expires_at: null, p_actor: null }),
      /after approval/,
    );
    await expectDbError(t.rpc(manager, "review_payment_request", { p_payment_id: order.payment_id, p_approve: true }), /permission/i);
    await t.rpc(founder, "review_payment_request", { p_payment_id: order.payment_id, p_approve: true });
    const [p] = await t.admin<{ status: string }>("select status from payments where id = $1", [order.payment_id]);
    expect(p.status).toBe("approved");
  });

  it("credits a referring agent and limits repeated orders", async () => {
    const { slug } = await createPackage({ base_price: 100_000, gst_mode: "none" });
    const [{ referral_code }] = await t.admin<{ referral_code: string }>("select referral_code from profiles where id = $1", [sales]);
    const order = await instantOrder(slug, 100_000, { p_referral_code: referral_code });
    const [project] = await t.admin<{ acquisition: string; referral_agent_id: string; sales_agent_id: string }>(
      "select acquisition, referral_agent_id, sales_agent_id from projects where id = $1",
      [order.project_id],
    );
    expect(project).toEqual({ acquisition: "agent_referral", referral_agent_id: sales, sales_agent_id: sales });
    expect(await t.query(sales, "select id from quotes where id = $1", [order.quote_id])).toHaveLength(0);

    const phone = "+91 70000 11111";
    const customer = { name: "Spam", phone, email: "spam@example.com", business_name: "", category: "", city: "", message: "" };
    for (let i = 0; i < 3; i++) await instantOrder(slug, 100_000, { p_customer: customer });
    await expectDbError(instantOrder(slug, 100_000, { p_customer: customer }), /several requests/);
  });
});

describe("booking after online acceptance", () => {
  it("creates an approved booking request when the client accepts, once, and only for the server", async () => {
    const { id: packageId } = await createPackage({ mode: "quote" });
    const projectId = await t.rpc<string>(sales, "save_project_draft", { p_project_id: null, ...intakePayload() });
    await t.rpc(sales, "submit_project", { p_project_id: projectId });
    const quoteId = await createQuote(manager, { p_project_id: projectId, p_package_id: packageId });
    await t.rpc(manager, "approve_quote", { p_quote_id: quoteId });
    const token = await t.rpc<string>(manager, "issue_quote_link", { p_quote_id: quoteId, p_days: 7 });

    // Not accepted yet: nothing is prepared.
    expect(await t.rpc("service", "prepare_booking_after_acceptance", { p_token: token })).toBeNull();
    await t.rpc("anon", "respond_to_quote", { p_token: token, p_version: 1, p_accept: true, p_name: "Asha Rao" });

    // Prices normally come from the catalog; this quote is the agreed total here.
    await t.admin("update projects set quote_amount = (select total from quote_versions where quote_id = $2) where id = $1", [projectId, quoteId]);
    await expectDbError(t.rpc("anon", "prepare_booking_after_acceptance", { p_token: token }), /permission denied/);
    await expectDbError(t.rpc(manager, "prepare_booking_after_acceptance", { p_token: token }), /permission denied/);
    const paymentId = await t.rpc<string>("service", "prepare_booking_after_acceptance", { p_token: token });
    const [{ total }] = await t.admin<{ total: string }>("select total from quote_versions where quote_id = $1", [quoteId]);
    const [{ booking }] = await t.admin<{ booking: number }>("select private.project_booking_amount($1, $2::bigint) as booking", [projectId, total]);
    const [row] = await t.admin<{ status: string; kind: string; amount: string; amount_paid: string }>(
      "select status, kind, amount, amount_paid from payments where id = $1",
      [paymentId],
    );
    expect([row.status, row.kind, Number(row.amount), Number(row.amount_paid)]).toEqual(["approved", "advance", Number(booking), 0]);
    // A second call (page reload) never creates a second booking.
    expect(await t.rpc("service", "prepare_booking_after_acceptance", { p_token: token })).toBeNull();
    // The sales person hears about it.
    const notes = await t.admin<{ title: string }>("select title from notifications where user_id = $1 order by created_at", [sales]);
    expect(notes.map((n) => n.title)).toEqual(expect.arrayContaining(["Your client accepted the quote", "Booking link ready"]));

    // ZEP's public payment page: preparing until the provider link exists, then payable.
    expect(await t.rpc<{ state: string }>("anon", "get_public_payment", { p_id: paymentId })).toMatchObject({ state: "preparing", pay_url: null });
    await t.rpc("service", "attach_payment_link", {
      p_payment_id: paymentId, p_mode: "test", p_link_id: "plink_quotepage01", p_link_url: "https://rzp.io/i/quotepage", p_expires_at: null, p_actor: null,
    });
    const page = await t.rpc<Record<string, unknown>>("anon", "get_public_payment", { p_id: paymentId });
    expect(page).toMatchObject({ state: "pay", pay_url: "https://rzp.io/i/quotepage", kind: "advance", amount: Number(booking) });
    expect(JSON.stringify(page)).not.toMatch(/commission|sales|manager|plink_|requested_by|internal/i);
    expect(await t.rpc("anon", "get_public_payment", { p_id: crypto.randomUUID() })).toBeNull();
    const ready = await t.admin<{ title: string }>("select title from notifications where user_id = $1 and title = 'Booking payment link ready'", [sales]);
    expect(ready).toHaveLength(1);
  });

  it("does nothing for an enquiry that has no project yet", async () => {
    const { id: packageId } = await createPackage({ mode: "quote" });
    const quoteId = await createQuote(manager, { p_lead_id: await createLead(), p_package_id: packageId });
    await t.rpc(manager, "approve_quote", { p_quote_id: quoteId });
    const token = await t.rpc<string>(manager, "issue_quote_link", { p_quote_id: quoteId, p_days: 7 });
    await t.rpc("anon", "respond_to_quote", { p_token: token, p_version: 1, p_accept: true, p_name: "Meera Shah" });
    expect(await t.rpc("service", "prepare_booking_after_acceptance", { p_token: token })).toBeNull();
    expect(await t.admin("select id from payments where quote_id = $1", [quoteId])).toEqual([]);
  });
});
