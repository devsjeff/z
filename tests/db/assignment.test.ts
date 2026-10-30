import { beforeAll, describe, expect, it } from "vitest";
import { createTestDb, expectDbError, intakePayload, payProject, type TestDb } from "./harness";

let t: TestDb;
let founder: string, manager: string, sales: string, devA: string, devB: string, devC: string, inactiveDev: string;

beforeAll(async () => {
  t = await createTestDb({ salesHandoffGate: false });
  founder = await t.createStaff("founder");
  manager = await t.createStaff("manager");
  sales = await t.createStaff("sales");
  devA = await t.createStaff("developer", "Dev A");
  devB = await t.createStaff("developer", "Dev B");
  devC = await t.createStaff("developer", "Dev C");
  inactiveDev = await t.createStaff("developer", "Dev Inactive");
  await t.admin("update profiles set is_active = false where id = $1", [inactiveDev]);
});

/** uuid[] argument (PostgREST converts JSON arrays the same way). */
const ids = (...xs: string[]) => `{${xs.join(",")}}`;

async function submitted() {
  const id = await t.rpc<string>(sales, "save_project_draft", { p_project_id: null, ...intakePayload() });
  await t.rpc(sales, "submit_project", { p_project_id: id });
  await payProject(t, id, manager, founder);
  return id;
}

const project = async (id: string) =>
  (await t.admin<{ status: string; developer_id: string | null; co_developer_id: string | null }>(
    "select status, developer_id, co_developer_id from projects where id = $1",
    [id],
  ))[0];

async function complete(id: string) {
  await t.admin("update projects set status = 'completed' where id = $1", [id]);
}

describe("team assignment", () => {
  it("lets a manager assign two developers who both get access and notifications", async () => {
    const id = await submitted();
    await t.rpc(manager, "assign_project_team", { p_project_id: id, p_developer_ids: ids(devA, devB) });
    expect(await project(id)).toMatchObject({ status: "assigned", developer_id: devA, co_developer_id: devB });
    expect(await t.query(devB, "select id from projects where id = $1", [id])).toHaveLength(1);
    // The second developer can work on it like the lead.
    await t.rpc(devB, "transition_project", { p_project_id: id, p_to: "in_progress" });
    const notes = await t.admin<{ user_id: string }>("select user_id from notifications where link = $1", [`/projects/${id}`]);
    expect(notes.map((n) => n.user_id)).toEqual(expect.arrayContaining([devA, devB]));
    await complete(id);
  });

  it("enforces one or two different, active developers", async () => {
    const id = await submitted();
    await expectDbError(t.rpc(manager, "assign_project_team", { p_project_id: id, p_developer_ids: ids(devA, devB, devC) }), /one or two/);
    await expectDbError(t.rpc(manager, "assign_project_team", { p_project_id: id, p_developer_ids: ids(devA, devA) }), /different/);
    await expectDbError(t.rpc(manager, "assign_project_team", { p_project_id: id, p_developer_ids: ids(inactiveDev) }), /active developer/);
    await expectDbError(t.rpc(manager, "assign_project_team", { p_project_id: id, p_developer_ids: ids(sales) }), /active developer/);
    await expectDbError(t.admin("update projects set developer_id = $2, co_developer_id = $2 where id = $1", [id, devA]), /co_developer/);
  });

  it("refuses sales agents and developers", async () => {
    const id = await submitted();
    await expectDbError(t.rpc(sales, "assign_project_team", { p_project_id: id, p_developer_ids: ids(devA) }), /permission|not allowed/i);
    await expectDbError(t.rpc(devA, "assign_project_team", { p_project_id: id, p_developer_ids: ids(devA) }), /permission|not allowed/i);
    await expectDbError(t.query(devA, "select * from get_developer_workload()"), /permission|not allowed/i);
  });

  it("keeps developers occupied until completion and enforces capacity", async () => {
    // Capacity defaults to 2 unfinished projects.
    const p1 = await submitted();
    const p2 = await submitted();
    const p3 = await submitted();
    await t.rpc(manager, "assign_project", { p_project_id: p1, p_developer_id: devC });
    await t.rpc(manager, "assign_project", { p_project_id: p2, p_developer_id: devC });
    // Delivering work does not free the developer.
    await t.admin("update projects set status = 'delivered' where id = $1", [p2]);
    await expectDbError(t.rpc(manager, "assign_project", { p_project_id: p3, p_developer_id: devC }), /unfinished project\(s\) \(limit 2\)/);
    await expectDbError(t.rpc(manager, "assign_project_team", { p_project_id: p3, p_developer_ids: ids(devA, devC) }), /Dev C/);

    const [load] = await t.query<{ developer_id: string; active_projects: number; available: boolean }>(
      manager,
      "select * from get_developer_workload() where developer_id = $1",
      [devC],
    );
    expect(load).toMatchObject({ active_projects: 2, available: false });

    // Manager-approved completion releases one slot.
    await complete(p2);
    await t.rpc(manager, "assign_project", { p_project_id: p3, p_developer_id: devC });
    expect((await project(p3)).developer_id).toBe(devC);

    // The founder can raise the limit.
    await t.rpc(founder, "update_app_setting", { p_key: "developer_capacity", p_value: 5 });
    const p4 = await submitted();
    await t.rpc(manager, "assign_project", { p_project_id: p4, p_developer_id: devC });
    await expectDbError(t.rpc(manager, "update_app_setting", { p_key: "developer_capacity", p_value: 50 }), /permission|not allowed|founder/i);
    await expectDbError(t.rpc(founder, "update_app_setting", { p_key: "developer_capacity", p_value: 0 }), /between 1 and 20/);
    await t.rpc(founder, "update_app_setting", { p_key: "developer_capacity", p_value: 2 });
    for (const id of [p1, p3, p4]) await complete(id);
  });

  it("serialises concurrent assignments so capacity cannot be exceeded", async () => {
    await t.rpc(founder, "update_app_setting", { p_key: "developer_capacity", p_value: 1 });
    const [a, b] = [await submitted(), await submitted()];
    const results = await Promise.allSettled([
      t.rpc(manager, "assign_project", { p_project_id: a, p_developer_id: devB }),
      t.rpc(manager, "assign_project", { p_project_id: b, p_developer_id: devB }),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const [{ count }] = await t.admin<{ count: number }>(
      "select count(*)::int as count from projects where (developer_id = $1 or co_developer_id = $1) and status not in ('completed','cancelled')",
      [devB],
    );
    expect(count).toBe(1);
    await t.rpc(founder, "update_app_setting", { p_key: "developer_capacity", p_value: 2 });
    await complete(a);
    await complete(b);
  });

  it("reassignment keeps history, notifies people and moves access", async () => {
    const id = await submitted();
    await t.rpc(manager, "assign_project_team", { p_project_id: id, p_developer_ids: ids(devA, devB) });
    await t.rpc(manager, "assign_project_team", { p_project_id: id, p_developer_ids: ids(devC), p_note: "Dev A on leave" });
    expect(await project(id)).toMatchObject({ developer_id: devC, co_developer_id: null });
    expect(await t.query(devA, "select id from projects where id = $1", [id])).toEqual([]);
    expect(await t.query(devB, "select id from projects where id = $1", [id])).toEqual([]);
    const audit = await t.admin<{ metadata: { to_developer: string; from_developer: string; from_co_developer: string } }>(
      "select metadata from audit_logs where action = 'project.assigned' and entity_id = $1 order by created_at",
      [id],
    );
    expect(audit.at(-1)?.metadata).toMatchObject({ from_developer: devA, from_co_developer: devB, to_developer: devC });
    const told = await t.admin<{ user_id: string }>("select user_id from notifications where title = 'Project reassigned' and body like $1", [`%`]);
    expect(told.map((n) => n.user_id)).toEqual(expect.arrayContaining([devA, devB]));

    // The lead-only control keeps an existing second developer.
    await t.rpc(manager, "assign_project_team", { p_project_id: id, p_developer_ids: ids(devC, devA) });
    await t.rpc(manager, "remove_co_developer", { p_project_id: id });
    expect((await project(id)).co_developer_id).toBeNull();
    await complete(id);
  });
});
