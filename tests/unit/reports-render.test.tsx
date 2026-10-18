import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

// Render the real Reports page against a mocked database.
const founder = { id: "00000000-0000-0000-0000-000000000001", email: "f@example.test", fullName: "Founder", role: "founder", phone: null };
type Result = { data: unknown; error: { code: string; message: string } | null; count?: number };
let tables: Record<string, Result> = {};

vi.mock("@/lib/auth/session", () => ({ requireCapability: async () => founder, requireUser: async () => founder }));
vi.mock("@/lib/supabase/server", () => {
  const make = (table: string) => {
    const builder: Record<string, unknown> = {};
    for (const m of ["select", "eq", "in", "order", "limit", "not", "is", "lt", "gte", "lte", "or", "range"]) builder[m] = () => builder;
    builder.then = (resolve: (v: unknown) => void) => resolve(tables[table] ?? { data: [], error: null, count: 0 });
    return builder;
  };
  return { createClient: async () => ({ from: make, rpc: async () => ({ data: null, error: null }) }) };
});

async function render() {
  const { default: ReportsPage } = await import("@/app/(app)/reports/page");
  return renderToStaticMarkup(await ReportsPage({ params: Promise.resolve({}), searchParams: Promise.resolve({}) }));
}

describe("reports page", () => {
  beforeEach(() => {
    tables = {};
  });

  it("renders on a fresh installation with no data", async () => {
    const html = await render();
    expect(html).toContain("Reports");
    expect(html).toContain("No projects yet.");
  });

  it("does not crash when newer tables are missing (migration not applied)", async () => {
    const missing = { data: null, error: { code: "PGRST205", message: "Could not find the table" } };
    tables = { leads: missing, support_tickets: missing, maintenance_runs: missing };
    const html = await render();
    expect(html).toContain("Available after the latest database update.");
  });

  it("shows unknown categories, commission per agent and enquiries", async () => {
    const agent = "00000000-0000-0000-0000-0000000000a1";
    tables = {
      projects: {
        data: [
          { id: "p1", status: "in_progress", deadline: null, developer_id: null, sales_agent_id: agent, acquisition: "agent", referral_agent_id: agent, commission_percent: "10.00", discount_percent: null, client: { category: "real_estate" } },
          { id: "p2", status: "draft", deadline: null, developer_id: null, sales_agent_id: null, acquisition: "direct", referral_agent_id: null, commission_percent: null, discount_percent: "10.00", client: { category: "brand_new_category" } },
        ],
        error: null,
      },
      payments: { data: [{ project_id: "p1", status: "paid", amount: 100000, amount_paid: 100000, amount_refunded: 0, mode: "razorpay" }], error: null },
      profiles: { data: [{ id: agent, full_name: "Asha Agent", role: "sales", is_active: true }], error: null },
      leads: { data: [{ status: "new", source: "agent_link", referred_by: agent }], error: null },
    };
    const html = await render();
    expect(html).toContain("Real estate / Builder");
    expect(html).toContain("brand new category");
    expect(html).toContain("Asha Agent");
    expect(html).toContain("1 via agent links");
  });
});
