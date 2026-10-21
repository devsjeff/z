import { beforeAll, describe, expect, it } from "vitest";
import { createTestDb, expectDbError, type TestDb } from "./harness";

let t: TestDb;
let founder: string, manager: string, dev: string, sales: string;
const PHONE = "+91 98765 43210";

beforeAll(async () => {
  t = await createTestDb();
  founder = await t.createStaff("founder");
  manager = await t.createStaff("manager");
  dev = await t.createStaff("developer", "Dev Block");
  sales = await t.createStaff("sales", "Sales City");
});

const edit = (actor: string, id: string, role: string, active: boolean, extra: Record<string, unknown> = {}) =>
  t.rpc(actor, "admin_update_staff", { p_user_id: id, p_role: role, p_is_active: active, p_full_name: "Person", p_phone: PHONE, p_city: "Pune", p_district: "Pune", ...extra });

describe("required contact details", () => {
  it("requires a phone for every account and city + district for developers and sales agents", async () => {
    const id = crypto.randomUUID();
    await t.admin("insert into auth.users (id, email) values ($1, $2)", [id, `${id.slice(0, 8)}@example.test`]);
    const create = (extra: Record<string, unknown>) =>
      t.rpc("service", "create_staff_profile", {
        p_user_id: id, p_email: `${id.slice(0, 8)}@example.test`, p_full_name: "New Dev", p_role: "developer", p_phone: PHONE, p_created_by: founder, p_city: "Pune", p_district: "Pune", ...extra,
      });
    await expectDbError(create({ p_phone: null }), /phone number is required/);
    await expectDbError(create({ p_city: null }), /City and district are required/);
    await create({});
    const [row] = await t.admin<{ city: string; district: string; phone: string }>("select city, district, phone from profiles where id = $1", [id]);
    expect(row).toMatchObject({ city: "Pune", district: "Pune", phone: PHONE });
  });

  it("refuses to activate accounts without the details, but deactivation never needs them", async () => {
    await expectDbError(edit(manager, sales, "sales", true, { p_phone: null }), /phone number is required/);
    await expectDbError(edit(manager, sales, "sales", true, { p_city: null, p_district: null }), /City and district/);
    await edit(manager, sales, "sales", true);
    await edit(manager, sales, "sales", false, { p_phone: null, p_city: null });
  });

  it("stops anyone clearing their phone, city or district afterwards", async () => {
    await expectDbError(t.rpc(dev, "update_my_profile", { p_full_name: "Me", p_phone: "" }), /phone number is required/);
    await expectDbError(t.rpc(dev, "update_my_profile", { p_full_name: "Me", p_phone: PHONE }), /City and district/);
    await t.rpc(dev, "update_my_profile", { p_full_name: "Me", p_phone: PHONE, p_city: "Nagpur", p_district: "Nagpur" });
    // A direct column update (allowed for name/phone) still cannot remove the phone.
    await expectDbError(t.query(dev, "update profiles set phone = null where id = $1", [dev]), /phone number is required/);
    // Founder accounts only need a valid phone if given.
    await t.rpc(founder, "update_my_profile", { p_full_name: "Founder", p_phone: PHONE });
  });
});

describe("founder blocks", () => {
  it("a founder-blocked account cannot be unblocked or changed by a manager", async () => {
    await edit(founder, dev, "developer", false);
    const [row] = await t.admin<{ blocked_by_founder: boolean; is_active: boolean }>("select blocked_by_founder, is_active from profiles where id = $1", [dev]);
    expect(row).toEqual({ blocked_by_founder: true, is_active: false });
    await expectDbError(edit(manager, dev, "developer", true), /blocked by the founder/);
    await expectDbError(edit(manager, dev, "sales", false), /blocked by the founder/);
    // Password / email / access-link actions are checked with assert_can_manage_account on the server.
    await expectDbError(t.rpc(manager, "assert_can_manage_account", { p_target_role: null, p_user_id: dev }), /blocked by the founder/);
    const [log] = await t.admin("select id from audit_logs where action = 'staff.blocked_by_founder' and entity_id = $1", [dev]);
    expect(log).toBeDefined();
  });

  it("lets managers revoke sales, while restoration and developer access stay founder controlled", async () => {
    await edit(founder, dev, "developer", true);
    const [row] = await t.admin<{ blocked_by_founder: boolean }>("select blocked_by_founder from profiles where id = $1", [dev]);
    expect(row.blocked_by_founder).toBe(false);
    await expectDbError(edit(manager, dev, "developer", false), /Only the founder can revoke or restore/);
    await edit(founder, sales, "sales", true);
    await edit(manager, sales, "sales", false);
    await expectDbError(edit(manager, sales, "sales", true), /Only the founder can revoke or restore/);
    await edit(founder, sales, "sales", true);
    const [salesRow] = await t.admin<{ is_active: boolean; blocked_by_founder: boolean }>("select is_active, blocked_by_founder from profiles where id = $1", [sales]);
    expect(salesRow).toEqual({ is_active: true, blocked_by_founder: false });
    // Nobody can set the flag directly.
    await expectDbError(t.query(manager, "update profiles set blocked_by_founder = false where id = $1", [dev]), /permission denied/);
  });
});
