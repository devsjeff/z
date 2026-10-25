import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { Inbox, PhoneCall } from "lucide-react";
import { idleLevel, personMatches, phoneDigits } from "@/lib/domain/workspace";
import { badgeFor, MOBILE_TABS, navFor } from "@/components/app-shell/nav-items";
import { BigTiles, QuickActions, SectionTitle } from "@/components/workspace/blocks";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => undefined, push: () => undefined }), usePathname: () => "/dashboard" }));
vi.mock("@/app/(app)/workspace/actions", () => ({
  recordCallAction: async () => ({ ok: true }),
  setTaskDoneAction: async () => ({ ok: true }),
  markAnnouncementReadAction: async () => ({ ok: true }),
  addNoteAction: async () => ({ ok: true }),
  setNoteDoneAction: async () => ({ ok: true }),
  deleteNoteAction: async () => ({ ok: true }),
}));

const person = { id: "u1", full_name: "Ravi Kumar", email: "ravi.k@example.com", phone: "+91 98765 43210", city: "Pune", district: "Haveli" };

describe("finding a person", () => {
  it("matches phone numbers on digits only, with or without +91 and spaces", () => {
    expect(phoneDigits("+91 98765 43210")).toBe("9876543210");
    for (const q of ["9876543210", "98765 43210", "+919876543210", "43210"]) expect(personMatches(person, q), q).toBe(true);
    expect(personMatches(person, "12345678")).toBe(false);
  });

  it("matches email, name words in any order, and city", () => {
    expect(personMatches(person, "RAVI.K@EXAMPLE.COM")).toBe(true);
    expect(personMatches(person, "kumar ravi")).toBe(true);
    expect(personMatches(person, "pune")).toBe(true);
    expect(personMatches(person, "meera")).toBe(false);
    expect(personMatches(person, "  ")).toBe(true);
  });
});

describe("activity levels", () => {
  it("flags 2 days as watch and 3+ as quiet", () => {
    expect(idleLevel(0)).toBe("ok");
    expect(idleLevel(2)).toBe("watch");
    expect(idleLevel(5)).toBe("quiet");
  });
});

describe("menu counts", () => {
  it("shows each role the right number on each item", () => {
    const badges = { tasks: 2, calls_due: 7, leads_new: 3, changes: 1, to_assign: 4, drafts: 5, payouts: 6 };
    const sales = navFor("sales");
    expect(badgeFor(sales.find((i) => i.href === "/calls")!, badges)).toBe(7);
    expect(sales.some((i) => i.href === "/projects")).toBe(false);
    expect(badgeFor(navFor("developer").find((i) => i.href === "/projects")!, badges)).toBe(1);
    expect(badgeFor(navFor("manager").find((i) => i.href === "/projects")!, badges)).toBe(4);
    expect(navFor("manager").find((i) => i.href === "/payouts")?.badge).toBeUndefined();
    expect(badgeFor(navFor("founder").find((i) => i.href === "/payouts")!, badges)).toBe(6);
    // Menu items cross to client components: no functions allowed.
    for (const role of ["sales", "developer", "manager", "founder"] as const) {
      for (const item of navFor(role)) expect(typeof item.badge === "function").toBe(false);
    }
  });

  it("gives sales a Calls tab and every staff role a Home tab", () => {
    expect(MOBILE_TABS.sales.map((t) => t.href)).toContain("/calls");
    for (const tabs of Object.values(MOBILE_TABS)) expect(tabs[0].href).toBe("/dashboard");
  });
});

describe("dashboard blocks", () => {
  it("render big numbers with labels and links", () => {
    const html = renderToStaticMarkup(
      <BigTiles
        tiles={[
          { label: "Calls to make", count: 7, href: "/calls", icon: PhoneCall, tone: "red" },
          { label: "New clients", count: 0, href: "/leads", icon: Inbox, tone: "amber" },
        ]}
      />,
    );
    expect(html).toContain('href="/calls"');
    expect(html).toContain(">7<");
    expect(html).toContain("Calls to make");
    expect(renderToStaticMarkup(<QuickActions actions={[{ label: "Add client", href: "/leads/new", icon: Inbox, primary: true }]} />)).toContain("Add client");
    expect(renderToStaticMarkup(<SectionTitle icon={PhoneCall} title="Today's calls" count={3} />)).toContain(">3<");
  });

  it("show a call card with call, WhatsApp and all six outcomes", async () => {
    const { CallList } = await import("@/components/workspace/call-list");
    const html = renderToStaticMarkup(
      <CallList
        leads={[
          {
            id: "l1", reference: "LEAD-1", name: "Ramesh", business_name: "Power Gym", phone: "98765 43210", category: "gym_fitness", city: "Pune",
            status: "new", follow_up_on: null, callback_at: null, last_outcome: null, call_attempts: 0, message: "",
          },
        ]}
        callsToday={4}
        later={2}
      />,
    );
    expect(html).toContain('href="tel:9876543210"');
    // WhatsApp opens with a ready message that fits the client's stage.
    expect(html).toContain('href="https://wa.me/919876543210?text=Namaste%20Ramesh%20ji');
    expect(html).toContain("Introduce ZEP");
    for (const label of ["Interested", "Call back", "No answer", "Busy", "Not interested", "Wrong number"]) expect(html).toContain(label);
    expect(html).toContain("Calls made today");
    expect(html).toContain("NEW");
  });

  it("shows tasks with urgency and who gave them", async () => {
    const { TaskList } = await import("@/components/workspace/task-list");
    const html = renderToStaticMarkup(
      <TaskList
        today="2026-10-24"
        tasks={[{ id: "t1", title: "Call 10 gyms", details: "", due_on: "2026-10-24", priority: "high", project_id: null, created_by_name: "Manu", done: false, group_task: true }]}
      />,
    );
    expect(html).toContain("Urgent");
    expect(html).toContain("From Manu");
    expect(html).toContain("Today");
    expect(html).toContain('aria-pressed="false"');
  });
});
