import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const manager = { id: "m1", email: "m@example.test", fullName: "Manny Manager", role: "manager", phone: "+91 90000 00001" };
let renderUser = manager;
const profiles = [
  { id: "m1", email: "m@example.test", full_name: "Manny Manager", role: "manager", phone: "+91 90000 00001", is_active: true, city: "Pune", district: "Pune", blocked_by_founder: false, created_at: "2026-01-01", last_invited_at: null, deactivated_at: null },
  { id: "s1", email: "s1@example.test", full_name: "Sita Sales", role: "sales", phone: "+91 90000 00002", is_active: true, city: "Indore", district: "Indore", blocked_by_founder: false, created_at: "2026-01-01", last_invited_at: null, deactivated_at: null },
  { id: "d1", email: "d1@example.test", full_name: "Dev Blocked", role: "developer", phone: "+91 90000 00003", is_active: false, city: "Pune", district: "Haveli", blocked_by_founder: true, created_at: "2026-01-01", last_invited_at: null, deactivated_at: "2026-10-01" },
  { id: "d2", email: "d2@example.test", full_name: "Dev Nophone", role: "developer", phone: null, is_active: true, city: null, district: null, blocked_by_founder: false, created_at: "2026-01-01", last_invited_at: null, deactivated_at: null },
];
const tables: Record<string, unknown[]> = {
  profiles,
  projects: [
    { id: "p1", client_id: "c1", status: "completed", submitted_at: "2026-09-01T00:00:00Z", completed_at: "2026-09-20T00:00:00Z", deadline: null, sales_agent_id: "s1", developer_id: "d2", reference: "AOP-1", title: "Site" },
  ],
  project_status_history: [{ project_id: "p1", from_status: "delivered", to_status: "completed", changed_by: "m1", created_at: "2026-09-20T00:00:00Z" }],
  payments: [{ project_id: "p1", status: "paid", amount_paid: 2500000, mode: "razorpay", paid_at: "2026-09-10T00:00:00Z" }],
};

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: () => undefined, push: () => undefined, replace: () => undefined }),
  usePathname: () => "/team",
  useSearchParams: () => new URLSearchParams(),
  redirect: () => undefined,
  notFound: () => undefined,
}));
vi.mock("@/lib/auth/session", () => ({ requireCapability: async () => renderUser, requireUser: async () => renderUser }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    from: (table: string) => {
      const b: Record<string, unknown> = {};
      for (const m of ["select", "eq", "in", "order", "limit", "not", "neq", "is", "lt", "gte", "or", "maybeSingle"]) b[m] = () => b;
      b.then = (resolve: (v: unknown) => void) => resolve({ data: tables[table] ?? [], error: null });
      return b;
    },
    rpc: async () => ({ data: null, error: { code: "PGRST202" } }),
  }),
}));

async function render(searchParams: Record<string, string> = {}) {
  const { default: TeamPage } = await import("@/app/(app)/team/page");
  return renderToStaticMarkup(await TeamPage({ searchParams: Promise.resolve(searchParams), params: Promise.resolve({}) } as never));
}

describe("team page", () => {
  it("shows the founder a direct revoke action for active manager and developer accounts", async () => {
    renderUser = { ...manager, id: "f1", role: "founder", fullName: "Founder" };
    const html = await render();
    expect(html).toContain("Revoke access");
    expect(html.match(/Revoke access/g)).toHaveLength(3); // manager, sales and active developer rows
    renderUser = manager;
  });

  it("shows permanent deletion only to the founder, for inactive accounts", async () => {
    profiles.push(
      { id: "s2", email: "s2@example.test", full_name: "Revoked Sales", role: "sales", phone: "+91 90000 00004", is_active: false, city: "Pune", district: "Pune", blocked_by_founder: false, created_at: "2026-01-01", last_invited_at: null, deactivated_at: "2026-10-01" },
      { id: "d3", email: "d3@example.test", full_name: "Revoked Developer", role: "developer", phone: "+91 90000 00005", is_active: false, city: "Pune", district: "Pune", blocked_by_founder: false, created_at: "2026-01-01", last_invited_at: null, deactivated_at: "2026-10-01" },
    );

    renderUser = manager;
    const managerHtml = await render();
    // Permanent deletion is founder-only: managers never see the button.
    expect(managerHtml).not.toContain("Delete permanently");
    expect(managerHtml).toContain("Revoked Sales");
    expect(managerHtml).not.toContain("Permanently delete Revoked Developer's account?");

    renderUser = { ...manager, id: "f1", role: "founder", fullName: "Founder" };
    const founderHtml = await render();
    expect(founderHtml.match(/Delete permanently/g)).toHaveLength(3); // includes the founder-blocked developer

    profiles.splice(-2);
    renderUser = manager;
  });

  it("shows areas, founder blocks, missing details and lifetime numbers", async () => {
    const html = await render();
    expect(html).toContain("Blocked by founder");
    expect(html).toContain("Blocked by founder — founder only"); // a manager gets no actions on it
    expect(html).toContain("Phone missing");
    expect(html).toContain("City missing");
    expect(html).toContain("1 shipped"); // Sita: 1 completed deal
    expect(html).toContain("1 customers");
    expect(html).toMatch(/25,000/); // collected ₹25,000
    expect(html).toContain("missing a phone number or city / district");
    expect(html).toContain("ID d1");
  });

  it("filters by city and district", async () => {
    const pune = await render({ city: "Pune" });
    expect(pune).toContain("Dev Blocked");
    expect(pune).not.toContain("Sita Sales");
    const haveli = await render({ city: "Pune", district: "Haveli" });
    expect(haveli).toContain("Dev Blocked");
    expect(haveli).not.toContain("Manny Manager");
    const search = await render({ q: "sita" });
    expect(search).toContain("Sita Sales");
    expect(search).not.toContain("Dev Nophone");
    const byId = await render({ q: "d1" });
    expect(byId).toContain("Dev Blocked");
    expect(byId).not.toContain("Sita Sales");
  });
});
