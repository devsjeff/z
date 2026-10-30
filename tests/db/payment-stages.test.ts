import { beforeAll, describe, expect, it } from "vitest";
import { createTestDb, expectDbError, intakePayload, payProject, type TestDb } from "./harness";

let t: TestDb;
let founder: string, manager: string, sales: string, otherSales: string, dev: string, client: string;

beforeAll(async () => {
  t = await createTestDb({ salesHandoffGate: false });
  founder = await t.createStaff("founder");
  manager = await t.createStaff("manager");
  sales = await t.createStaff("sales");
  otherSales = await t.createStaff("sales");
  dev = await t.createStaff("developer");
  client = await t.createStaff("client" as never);
  await t.rpc(founder, "update_app_setting", { p_key: "developer_capacity", p_value: 20 });
});

async function submitted() {
  const id = await t.rpc<string>(sales, "save_project_draft", { p_project_id: null, ...intakePayload() });
  await t.rpc(sales, "submit_project", { p_project_id: id });
  return id;
}

const stages = (who: string, ids: string[]) => t.rpc<Record<string, string>>(who, "get_project_payment_stages", { p_project_ids: `{${ids.join(",")}}` });

describe("dashboard payment stages", () => {
  it("follow a project from no payment to fully paid, without exposing amounts", async () => {
    const id = await submitted();
    expect((await stages(sales, [id]))[id]).toBe("not_requested");

    const booking = await t.rpc<number>(manager, "project_booking_amount", { p_project_id: id });
    const paymentId = await t.rpc<string>(manager, "request_payment", {
      p_project_id: id, p_kind: "advance", p_amount: booking, p_currency: "INR", p_description: "Booking", p_notify_customer: false,
    });
    expect((await stages(sales, [id]))[id]).toBe("awaiting_approval");

    await t.rpc(founder, "review_payment_request", { p_payment_id: paymentId, p_approve: true, p_note: null });
    // Approved, but the client has no link yet.
    expect((await stages(manager, [id]))[id]).toBe("link_pending");

    // Customer pays the link; only a verified provider event records it.
    const linkId = `plink_${crypto.randomUUID().slice(0, 12)}`;
    await t.rpc("service", "attach_payment_link", {
      p_payment_id: paymentId, p_mode: "test", p_link_id: linkId, p_link_url: "https://rzp.io/i/test", p_expires_at: null, p_actor: founder,
    });
    expect((await stages(sales, [id]))[id]).toBe("link_sent");
    await t.rpc("service", "apply_payment_event", {
      p_event_id: `evt_${crypto.randomUUID()}`, p_event_type: "payment_link.paid", p_link_id: linkId, p_order_id: null,
      p_provider_payment_id: `pay_${crypto.randomUUID().slice(0, 12)}`, p_reference: null, p_amount: booking, p_currency: "INR",
      p_refund_id: null, p_refund_amount: null, p_occurred_at: new Date().toISOString(), p_summary: {},
    });
    const afterBooking = await stages(sales, [id]);
    expect(afterBooking[id]).toBe("booking_paid");
    // Only a word per project — no amounts, links or provider ids.
    expect(Object.values(afterBooking)).toEqual(["booking_paid"]);

    await t.rpc(manager, "assign_project", { p_project_id: id, p_developer_id: dev });
    expect((await stages(dev, [id]))[id]).toBe("booking_paid");
    await t.rpc(dev, "transition_project", { p_project_id: id, p_to: "in_progress" });
    await t.rpc(dev, "set_project_links", { p_project_id: id, p_repo_url: "https://github.com/zep/stages", p_preview_url: "https://preview.example.com", p_live_url: null });
    await t.rpc(dev, "transition_project", { p_project_id: id, p_to: "internal_review" });
    await t.rpc(manager, "transition_project", { p_project_id: id, p_to: "ready_for_delivery" });
    await payProject(t, id, manager, founder);
    expect((await stages(sales, [id]))[id]).toBe("fully_paid");
  });

  it("show only projects the caller can see", async () => {
    const id = await submitted();
    expect(await stages(otherSales, [id])).toEqual({});
    expect(await stages(dev, [id])).toEqual({});
    expect(Object.keys(await stages(founder, [id]))).toEqual([id]);
    await expectDbError(stages(client, [id]), /permission/i);
    await expectDbError(t.rpc("anon", "get_project_payment_stages", { p_project_ids: `{${id}}` }), /permission denied/);
  });

  it("report a price that is not agreed yet, and legacy projects as paid", async () => {
    const noPrice = await t.rpc<string>(sales, "save_project_draft", {
      p_project_id: null,
      ...intakePayload({ project: { quote_amount: null, design_mode: null } }),
    });
    expect((await stages(sales, [noPrice]))[noPrice]).toBe("no_total");

    const legacy = await submitted();
    await t.admin("update projects set payment_plan_version = 0 where id = $1", [legacy]);
    expect((await stages(sales, [legacy]))[legacy]).toBe("not_requested");
  });

  it("refuses very large requests", async () => {
    const ids = Array.from({ length: 201 }, () => crypto.randomUUID());
    await expectDbError(stages(manager, ids), /at most 200/);
  });
});
