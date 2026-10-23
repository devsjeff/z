import { writeFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ActionList, FlowProjectList, JourneyStrip, type FlowProject } from "@/components/dashboard/flow";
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
          { count: 2, title: "previews to review", detail: "Approve or request changes.", href: "/projects?status=internal_review" },
          { count: 0, title: "refunds to decide", detail: "", href: "/refunds" },
        ]}
      />,
    );
    expect(html).toContain("previews to review");
    expect(html).not.toContain("refunds to decide");
    expect(renderToStaticMarkup(<ActionList items={[]} emptyText="All clear" />)).toContain("All clear");
  });

  it("shows the six steps with counts that link to the project list", () => {
    const html = renderToStaticMarkup(<JourneyStrip counts={countJourney(projects)} title="Where every project is" />);
    for (const label of ["Request", "Booking &amp; setup", "Building", "Preview check", "Handed over", "Done"]) expect(html).toContain(label);
    expect(html).toContain('href="/projects?stage=building"');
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
    expect(html).toContain("Overdue");
    if (process.env.DASHBOARD_PREVIEW_OUT) {
      const strip = renderToStaticMarkup(<JourneyStrip counts={countJourney(projects)} title="Where every project is" />);
      const actions = renderToStaticMarkup(
        <ActionList
          items={[
            { count: 1, title: "payment request to approve", detail: "Only you can approve. The customer gets the secure link straight after.", href: "#" },
            { count: 1, title: "project past the deadline", detail: "Talk to the developer and agree a new date.", href: "#", tone: "danger" },
            { count: 1, title: "project paid and ready to hand over", detail: "Fully paid. Share the live site and mark it delivered.", href: "#" },
            { count: 1, title: "customer hasn't paid a payment link", detail: "Ask the sales agent to remind them.", href: "#", tone: "info" },
          ]}
        />,
      );
      writeFileSync(process.env.DASHBOARD_PREVIEW_OUT, `<div class="grid gap-6">${actions}${strip}${html}</div>`);
    }
  });
});
