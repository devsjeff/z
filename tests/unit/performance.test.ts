import { describe, expect, it } from "vitest";
import { periodRange } from "@/lib/reports/periods";
import { computePerformance, type PerfHistory, type PerfPayment, type PerfProject } from "@/lib/reports/performance";

const NOW = new Date("2026-10-16T06:30:00Z"); // 12:00 IST
const TODAY = "2026-10-16";
const people = [
  { id: "s1", full_name: "Sales One", role: "sales", is_active: true },
  { id: "s2", full_name: "Sales Two", role: "sales", is_active: true },
  { id: "d1", full_name: "Dev One", role: "developer", is_active: true },
  { id: "d2", full_name: "Dev Two", role: "developer", is_active: true },
  { id: "m1", full_name: "Manager", role: "manager", is_active: true },
];
const projects: PerfProject[] = [
  { id: "p1", status: "completed", submitted_at: "2026-10-10T05:00:00Z", completed_at: "2026-10-15T05:00:00Z", deadline: "2026-10-20", sales_agent_id: "s1", developer_id: "d1", co_developer_id: "d2" },
  { id: "p2", status: "in_progress", submitted_at: "2026-10-14T05:00:00Z", completed_at: null, deadline: "2026-10-12", sales_agent_id: "m1", developer_id: "d1", referral_agent_id: "s2" },
  { id: "p3", status: "delivered", submitted_at: "2026-09-01T05:00:00Z", completed_at: null, deadline: "2026-10-01", sales_agent_id: "s1", developer_id: "d2" },
];
const history: PerfHistory[] = [
  { project_id: "p1", from_status: "submitted", to_status: "assigned", changed_by: "m1", created_at: "2026-10-11T05:00:00Z" },
  { project_id: "p1", from_status: "internal_review", to_status: "revision_requested", changed_by: "m1", created_at: "2026-10-13T05:00:00Z" },
  // Completion recorded twice (e.g. a retried request) is counted once.
  { project_id: "p1", from_status: "delivered", to_status: "completed", changed_by: "m1", created_at: "2026-10-15T05:00:00Z" },
  { project_id: "p1", from_status: "delivered", to_status: "completed", changed_by: "m1", created_at: "2026-10-15T05:00:01Z" },
  // Delivered is not completed.
  { project_id: "p3", from_status: "ready_for_delivery", to_status: "delivered", changed_by: "m1", created_at: "2026-10-14T05:00:00Z" },
];
const payments: PerfPayment[] = [
  { project_id: "p1", status: "paid", amount_paid: 1500000, mode: "razorpay", paid_at: "2026-10-15T06:00:00Z" },
  { project_id: "p1", status: "paid", amount_paid: 999900, mode: "simulated", paid_at: "2026-10-15T06:00:00Z" }, // never revenue
  { project_id: "p2", status: "created", amount_paid: 0, mode: "razorpay", paid_at: null }, // pending: not revenue
  { project_id: "p2", status: "paid", amount_paid: 500000, mode: "razorpay", paid_at: "2026-10-16T04:00:00Z" },
];

describe("team and business performance", () => {
  const run = (period: "today" | "7d" | "lifetime") =>
    computePerformance(
      { projects, history, payments, refunds: [{ status: "processed", amount: 100000, processed_at: "2026-10-16T05:00:00Z" }, { status: "requested", amount: 900000, processed_at: null }], leads: [{ created_at: "2026-10-16T03:00:00Z", status: "converted", referred_by: "s2" }, { created_at: "2026-10-12T03:00:00Z", status: "new", referred_by: null }], people },
      periodRange(period, NOW),
      TODAY,
    );

  it("counts only manager-approved completions, once", () => {
    const week = run("7d");
    expect(week.business.completed).toBe(1);
    expect(week.business.completionsPerDay.find((d) => d.day === "2026-10-15")?.n).toBe(1);
    expect(run("today").business.completed).toBe(0);
  });

  it("counts real collected money only, with refunds separate", () => {
    expect(run("7d").business.collected).toBe(2000000);
    expect(run("today").business.collected).toBe(500000);
    expect(run("today").business.refunded).toBe(100000);
  });

  it("credits sales to the filing agent, or the referring agent for referral enquiries", () => {
    const week = run("7d");
    expect(week.sales.find((s) => s.id === "s1")).toMatchObject({ requests: 1, completed: 1, collected: 1500000 });
    expect(week.sales.find((s) => s.id === "s2")).toMatchObject({ requests: 1, completed: 0, collected: 500000, leadsFromLink: 1 });
  });

  it("credits both developers on a completed project and keeps delivered work as current load", () => {
    const week = run("7d");
    expect(week.developers.find((d) => d.id === "d1")).toMatchObject({ completed: 1, current: 1, overdue: 1, revisions: 1, avgDeliveryDays: 5 });
    expect(week.developers.find((d) => d.id === "d2")).toMatchObject({ completed: 1, current: 1, lifetimeCompleted: 1 });
  });

  it("tracks manager actions and handles empty periods", () => {
    expect(run("7d").managers.find((m) => m.id === "m1")).toMatchObject({ assigned: 1, revisions: 1, completed: 1 });
    const today = run("today");
    expect(today.business.leads).toBe(1);
    expect(today.business.leadConversion).toBe(100);
    expect(run("today").business.avgDeliveryDays).toBeNull();
  });
});
