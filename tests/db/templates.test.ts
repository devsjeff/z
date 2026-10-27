import { beforeAll, describe, expect, it } from "vitest";
import { buildTemplateSnapshot, getTemplate } from "@/lib/site-templates/catalog";
import { createTestDb, expectDbError, intakePayload, payProject, type TestDb } from "./harness";

let t: TestDb;
let founder: string, manager: string, sales: string, otherSales: string, dev: string, otherDev: string;

const gymDark = getTemplate("gym-dark-studio")!;
const gymBright = getTemplate("gym-bright-local")!;

function withTemplate(template = gymDark, extra: Record<string, unknown> = {}) {
  return intakePayload({
    project: {
      design_mode: "template",
      template_id: template.id,
      template_version: template.version,
      template_snapshot: buildTemplateSnapshot(template),
      ...extra,
    },
  });
}

interface DesignRow {
  design_mode: string | null;
  template_id: string | null;
  template_version: number | null;
  template_snapshot: { id: string; name: string; version: number } | null;
}

const designOf = (who: string, id: string) =>
  t.query<DesignRow>(who, "select design_mode, template_id, template_version, template_snapshot from projects where id = $1", [id]);

beforeAll(async () => {
  t = await createTestDb();
  founder = await t.createStaff("founder");
  manager = await t.createStaff("manager");
  sales = await t.createStaff("sales");
  otherSales = await t.createStaff("sales");
  dev = await t.createStaff("developer");
  otherDev = await t.createStaff("developer");
});

describe("saving and reopening a template selection", () => {
  it("allows a Sales order draft to start without a price, then prices it from the selected design", async () => {
    const leadId = await t.rpc<string>(sales, "create_lead", {
      p_lead: {
        name: "Ready Customer",
        phone: "98111 22777",
        email: "ready@example.com",
        business_name: "Ready Gym",
        category: "gym_fitness",
        service: "website",
        request_type: "project",
        template_id: gymDark.id,
      },
    });
    const projectId = await t.rpc<string>(sales, "convert_lead_to_project", { p_lead_id: leadId });
    const [draft] = await t.admin<{ design_mode: string | null; quote_amount: number | null }>(
      "select design_mode, quote_amount from projects where id = $1",
      [projectId],
    );
    expect(draft).toEqual({ design_mode: null, quote_amount: null });

    await t.rpc(sales, "save_project_draft", { p_project_id: projectId, ...withTemplate(gymDark) });
    const [priced] = await t.admin<{ design_mode: string; template_id: string; package_name: string; quote_amount: number }>(
      "select design_mode, template_id, package_name, quote_amount from projects where id = $1",
      [projectId],
    );
    expect(priced).toMatchObject({ design_mode: "template", template_id: gymDark.id, package_name: "Standard" });
    expect(Number(priced.quote_amount)).toBeGreaterThan(0);
  });

  it("persists id, version and snapshot, and keeps them when the draft is re-saved", async () => {
    const id = await t.rpc<string>(sales, "save_project_draft", { p_project_id: null, ...withTemplate() });
    const [row] = await designOf(sales, id);
    expect(row).toMatchObject({ design_mode: "template", template_id: "gym-dark-studio", template_version: gymDark.version });
    expect(row.template_snapshot?.name).toBe(gymDark.name);

    // Re-save with "keep": the stored snapshot is preserved even if a different one is sent.
    await t.rpc(sales, "save_project_draft", {
      p_project_id: id,
      ...withTemplate(gymDark, { template_keep: true, template_snapshot: { id: "gym-dark-studio", name: "Tampered", version: 1 } }),
    });
    const [kept] = await designOf(sales, id);
    expect(kept.template_snapshot?.name).toBe(gymDark.name);

    // Changing to another template replaces the snapshot.
    await t.rpc(sales, "save_project_draft", { p_project_id: id, ...withTemplate(gymBright) });
    const [changed] = await designOf(sales, id);
    expect(changed.template_id).toBe("gym-bright-local");

    // Switching to custom design clears the template fields.
    await t.rpc(sales, "save_project_draft", { p_project_id: id, ...intakePayload({ project: { design_mode: "custom" } }) });
    const [custom] = await designOf(sales, id);
    expect(custom).toEqual({ design_mode: "custom", template_id: null, template_version: null, template_snapshot: null });
  });

  it("rejects forged or malformed selections", async () => {
    const bad = [
      [{ template_id: "../etc/passwd" }, /valid design template/],
      [{ template_id: "x" }, /valid design template/],
      [{ template_snapshot: { ...buildTemplateSnapshot(gymDark), id: "gym-bright-local" } }, /details are not valid/],
      [{ template_version: gymDark.version + 1 }, /details are not valid/],
      [{ template_version: 0 }, /version is not valid/],
      [{ template_snapshot: null }, /details are not valid/],
      [{ template_snapshot: { ...buildTemplateSnapshot(gymDark), padding: "x".repeat(20000) } }, /details are not valid/],
      [{ design_mode: "premium" }, /template or custom design/],
    ] as const;
    for (const [extra, pattern] of bad) {
      await expectDbError(t.rpc(sales, "save_project_draft", { p_project_id: null, ...withTemplate(gymDark, extra) }), pattern);
    }
  });

  it("refuses to 'keep' a template the project never had", async () => {
    const id = await t.rpc<string>(sales, "save_project_draft", { p_project_id: null, ...withTemplate(gymDark) });
    await expectDbError(
      t.rpc(sales, "save_project_draft", { p_project_id: id, ...withTemplate(gymBright, { template_keep: true }) }),
      /not valid/,
    );
  });

  it("requires a design choice before submission", async () => {
    const id = await t.rpc<string>(sales, "save_project_draft", {
      p_project_id: null,
      ...intakePayload({ project: { design_mode: null } }),
    });
    await expectDbError(t.rpc(sales, "submit_project", { p_project_id: id }), /design template or "Custom design"/);
    await t.rpc(sales, "save_project_draft", { p_project_id: id, ...withTemplate() });
    await t.rpc(sales, "submit_project", { p_project_id: id });
    const [p] = await t.query<{ original_submission: { design: { template_id: string } } }>(
      sales,
      "select original_submission from projects where id = $1",
      [id],
    );
    expect(p.original_submission.design.template_id).toBe("gym-dark-studio");
  });

  it("blocks direct writes to the template columns", async () => {
    const id = await t.rpc<string>(sales, "save_project_draft", { p_project_id: null, ...withTemplate() });
    await expectDbError(t.query(sales, "update projects set template_id = 'clinic-modern' where id = $1", [id]), /permission denied/);
  });
});

describe("manager corrections and developer visibility", () => {
  it("records a template change in the history and audit log, keeping the original submission", async () => {
    const id = await t.rpc<string>(sales, "save_project_draft", { p_project_id: null, ...withTemplate(gymDark) });
    await t.rpc(sales, "submit_project", { p_project_id: id });

    // Sales can no longer change it after submission.
    await expectDbError(t.rpc(sales, "save_project_draft", { p_project_id: id, ...withTemplate(gymBright) }), /Only draft projects/);
    await expectDbError(
      t.rpc(sales, "update_project_requirements", { p_project_id: id, ...withTemplate(gymBright), p_reason: "x" }),
      /permission/,
    );

    await t.rpc(manager, "update_project_requirements", {
      p_project_id: id,
      ...withTemplate(gymBright),
      p_reason: "Client preferred the brighter design",
    });

    const [change] = await t.query<{ before: { design: { template_id: string } }; after: { design: { template_id: string } } }>(
      sales,
      "select before, after from project_requirement_changes where project_id = $1",
      [id],
    );
    expect(change.before.design.template_id).toBe("gym-dark-studio");
    expect(change.after.design.template_id).toBe("gym-bright-local");

    const updates = await t.query<{ body: string }>(sales, "select body from project_updates where project_id = $1", [id]);
    expect(updates.map((u) => u.body)).toContain(`Design changed from ${gymDark.name} to ${gymBright.name}.`);

    const [audit] = await t.query<{ metadata: { design_after: { template_id: string } } }>(
      founder,
      "select metadata from audit_logs where entity_id = $1 and action = 'project.requirements_corrected'",
      [id],
    );
    expect(audit.metadata.design_after.template_id).toBe("gym-bright-local");

    const [p] = await t.query<{ original_submission: { design: { template_id: string } } }>(
      manager,
      "select original_submission from projects where id = $1",
      [id],
    );
    expect(p.original_submission.design.template_id).toBe("gym-dark-studio");
  });

  it("shows the selection to the assigned developer only", async () => {
    const id = await t.rpc<string>(sales, "save_project_draft", { p_project_id: null, ...withTemplate(gymDark) });
    await t.rpc(sales, "submit_project", { p_project_id: id });
    await payProject(t, id, manager, founder);
    await t.rpc(manager, "assign_project", { p_project_id: id, p_developer_id: dev });
    const [row] = await designOf(dev, id);
    expect(row.template_snapshot?.name).toBe(gymDark.name);
    expect(await designOf(otherDev, id)).toEqual([]);
    expect(await designOf(otherSales, id)).toEqual([]);
  });

  it("keeps working for older projects without a template", async () => {
    const id = await t.rpc<string>(sales, "save_project_draft", { p_project_id: null, ...intakePayload() });
    await t.rpc(sales, "submit_project", { p_project_id: id });
    // Simulate a record created before the migration (no design recorded).
    await t.admin("update projects set design_mode = null where id = $1", [id]);
    const [legacy] = await designOf(manager, id);
    expect(legacy.design_mode).toBeNull();
    // A manager can still correct other details without being forced to pick a design.
    await t.rpc(manager, "update_project_requirements", {
      p_project_id: id,
      ...intakePayload({ client: { city: "Nashik" }, project: { design_mode: null } }),
      p_reason: "City corrected",
    });
    const [after] = await designOf(manager, id);
    expect(after.design_mode).toBeNull();
  });
});

describe("new categories and address details", () => {
  it("accepts the new business categories and validates PIN codes", async () => {
    for (const category of ["salon_spa", "coaching_education", "hotel_travel", "retail_shop", "home_services"]) {
      const id = await t.rpc<string>(sales, "save_project_draft", {
        p_project_id: null,
        ...intakePayload({ client: { category, state: "Maharashtra", pincode: "411001", address: "12 Sample Road" } }),
      });
      const [c] = await t.query<{ category: string; pincode: string }>(
        sales,
        "select c.category, c.pincode from clients c join projects p on p.client_id = c.id where p.id = $1",
        [id],
      );
      expect(c).toEqual({ category, pincode: "411001" });
    }
    await expectDbError(
      t.rpc(sales, "save_project_draft", { p_project_id: null, ...intakePayload({ client: { pincode: "012345" } }) }),
      /PIN code/,
    );
  });
});
