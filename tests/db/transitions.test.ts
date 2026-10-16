import { beforeAll, describe, expect, it } from "vitest";
import { PROJECT_STATUSES, isTransitionAllowed, type TransitionActor } from "@/lib/domain/project-status";
import { createTestDb, type TestDb } from "./harness";

let t: TestDb;
beforeAll(async () => {
  t = await createTestDb();
});

describe("TypeScript and SQL transition rules agree", () => {
  it("for every (from, to, actor) combination", async () => {
    const actors: TransitionActor[] = ["sales_owner", "developer_assignee", "manager", "founder"];
    const rows = await t.admin<{ f: string; t: string; a: string; allowed: boolean }>(
      `select f::text as f, t::text as t, a, private.project_transition_allowed(f, t, a) as allowed
       from unnest(enum_range(null::public.project_status)) f
       cross join unnest(enum_range(null::public.project_status)) t
       cross join unnest($1::text[]) a`,
      [actors],
    );
    expect(rows.length).toBe(PROJECT_STATUSES.length ** 2 * actors.length);
    const mismatches = rows.filter(
      (r) => r.allowed !== isTransitionAllowed(r.f as never, r.t as never, r.a as TransitionActor),
    );
    expect(mismatches).toEqual([]);
  });

  it("has the same status list in both places", async () => {
    const [row] = await t.admin<{ v: string[] }>("select enum_range(null::public.project_status)::text[] as v");
    expect(row.v).toEqual([...PROJECT_STATUSES]);
  });
});
