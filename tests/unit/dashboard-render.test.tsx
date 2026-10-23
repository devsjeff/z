import { writeFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ActionList, DashboardHero, FlowProjectList, JourneyStrip, PaymentMix, type FlowProject } from "@/components/dashboard/flow";
import { countJourney } from "@/lib/queries/dashboard";

const projects: FlowProject[] = [
  { id: "p1", reference: "AOP-11111111", status: "awaiting_assignment", deadline: "2030-01-10", client: { business_name: "Iron Temple Gym", category: "gym_fitness" }, sales: { full_name: "Sameer" } },
  { id: "p2", reference: "AOP-22222222", status: "in_progress", deadline: "2020-01-10", progress_percent: 40, client: { business_name: "CarePlus Clinic", category: "hospital_clinic" }, developer: { full_name: "Dev Patel" } },
  { id: "p3", reference: "AOP-33333333", status: "ready_for_delivery", deadline: null, client: { business_name: "Spice Route", category: "restaurant" }, developer: { full_name: "Divya" } },
];

describe("dashboard building blocks", () => {
  it("show only open to-dos, or an all-clear message", () => {
    const html = renderToStaticMarkup(
      <ActionList
        items={[
          { count: 2, kind: "review", title: "previews to review", detail: "Approve or request changes.", href: "/projects?status=internal_review" },
          { count: 0, title: "refunds to decide", detail: "", href: "/refunds" },
        ]}
      />,
    );
    expect(html).toContain("previews to review");
    expect(html).toContain('href="/projects?status=internal_review"');
    expect(html).not.toContain("refunds to decide");
    expect(renderToStaticMarkup(<ActionList items={[]} emptyText="All clear" />)).toContain("All clear");
  });

  it("opens a quick-view panel instead of navigating when a to-do lists projects", () => {
    const html = renderToStaticMarkup(
      <ActionList
        items={[
          {
            count: 1,
            kind: "handover",
            title: "project ready to hand over",
            detail: "Fully paid.",
            href: "/projects?status=ready_for_delivery",
            preview: [{ id: "p3", label: "Spice Route", sub: "AOP-33333333", href: "/projects/p3" }],
          },
        ]}
      />,
    );
    expect(html).toContain('aria-haspopup="dialog"');
    expect(html).not.toContain('href="/projects?status=ready_for_delivery"'); // shown inside the panel once opened
  });

  it("shows the six steps with counts that link to the project list", () => {
    const html = renderToStaticMarkup(<JourneyStrip counts={countJourney(projects)} title="Where every project is" />);
    for (const label of ["Request", "Booking &amp; setup", "Building", "Preview check", "Handed over", "Done"]) expect(html).toContain(label);
    expect(html).toContain('href="/projects?stage=building"');
  });

  it("charts payment state with a labelled legend (never colour alone)", () => {
    const html = renderToStaticMarkup(
      <PaymentMix payments={["link_sent", "link_sent", "fully_paid", "booking_paid"]} title="Payments" description="Where the money stands." />,
    );
    expect(html).toContain('role="img"');
    expect(html).toMatch(/aria-label="Payment status of 4 open projects: 2 link sent, not paid, 1 booking paid, 1 paid in full\."/);
    for (const label of ["No payment yet", "Waiting for founder", "Link sent, not paid", "Booking paid", "Paid in full"]) expect(html).toContain(label);
    expect(renderToStaticMarkup(<PaymentMix payments={[]} title="Payments" description="" />)).toContain("No open projects yet");
  });

  it("shows payment state and who acts next, and marks the viewer's turn", () => {
    const html = renderToStaticMarkup(
      <FlowProjectList
        title="Active projects"
        projects={projects}
        payments={{ p1: "link_sent", p2: "booking_paid", p3: "fully_paid" }}
        role="manager"
        emptyText="none"
        showPeople="both"
      />,
    );
    expect(html).toContain("Link sent — not paid yet");
    // React separates adjacent text with <!-- -->.
    expect(html).toMatch(/Customer: (<!-- -->)?Pay the booking payment link/);
    expect(html).toMatch(/Your turn: (<!-- -->)?Hand over the live website/);
    expect(html).toContain("40% built");
    expect(html).toContain("Overdue");

    if (process.env.DASHBOARD_PREVIEW_OUT) {
      const hero = renderToStaticMarkup(
        <DashboardHero
          todo={3}
          stats={[
            { label: "Active projects", value: 12, href: "#" },
            { label: "Customers to pay", value: 2, href: "#", tone: "warning" },
            { label: "Ready to hand over", value: 1, href: "#", tone: "success" },
            { label: "Overdue", value: 1, href: "#", tone: "danger" },
          ]}
        />,
      );
      const actions = renderToStaticMarkup(
        <ActionList
          items={[
            { count: 1, kind: "payment", title: "payment request to approve", detail: "Only you can approve. The customer gets the secure link straight after.", href: "#" },
            { count: 1, kind: "deadline", title: "project past the deadline", detail: "Talk to the developer and agree a new date.", href: "#", tone: "danger" },
            { count: 1, kind: "handover", title: "project paid and ready to hand over", detail: "Fully paid. Share the live site and mark it delivered.", href: "#", preview: [{ id: "p3", label: "Spice Route", sub: "x", href: "#" }] },
            { count: 2, kind: "payment", title: "customers haven't paid a payment link", detail: "Ask the sales agent to remind them.", href: "#", tone: "info" },
          ]}
        />,
      );
      const strip = renderToStaticMarkup(<JourneyStrip counts={countJourney(projects)} title="Where every project is" />);
      const mix = renderToStaticMarkup(
        <PaymentMix
          payments={["link_sent", "link_sent", "fully_paid", "booking_paid", "booking_paid", "booking_paid", "awaiting_approval", "not_requested"]}
          title="Payments across open projects"
          description="Where the money stands. Hover a colour for the number."
        />,
      );
      writeFileSync(process.env.DASHBOARD_PREVIEW_OUT, `<div class="grid gap-6">${hero}${actions}${strip}<div class="grid gap-6 xl:grid-cols-2">${mix}</div>${html}</div>`);
    }
  });

  it("greets with the to-do count or an all-clear trophy", () => {
    expect(renderToStaticMarkup(<DashboardHero todo={2} stats={[]} />)).toContain("things need");
    expect(renderToStaticMarkup(<DashboardHero todo={0} stats={[]} />)).toContain("all caught up");
  });
});
