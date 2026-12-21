import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";

// RazorpayX is never called for real in tests.
const rx = vi.hoisted(() => ({
  createPayout: vi.fn(),
  fetchPayout: vi.fn(),
  findPayoutByReference: vi.fn(),
  enabled: true,
}));
vi.mock("@/lib/payouts/razorpayx", async () => {
  class RazorpayXError extends Error {
    constructor(
      message: string,
      public readonly status: number,
    ) {
      super(message);
    }
  }
  return {
    RazorpayXError,
    createPayout: rx.createPayout,
    fetchPayout: rx.fetchPayout,
    findPayoutByReference: rx.findPayoutByReference,
    isRazorpayXEnabled: () => rx.enabled,
    payoutFailureText: () => null,
  };
});

import { reconcileOpenPayouts, runPayoutJob, submitPayout } from "@/lib/payouts/automatic";
import { RazorpayXError } from "@/lib/payouts/razorpayx";

type Call = { fn: string; args: Record<string, unknown> };

function fakeAdmin(
  open: Record<string, unknown>[] = [],
  account: Record<string, unknown> | null = null,
  approved: Record<string, unknown>[] = [],
) {
  const calls: Call[] = [];
  const query = (rows: unknown) => {
    const q: Record<string, unknown> = {};
    let reconciling = false;
    for (const m of ["select", "eq", "in", "limit", "order"])
      q[m] = (_column?: string, value?: unknown) => {
        if (m === "in" && Array.isArray(value) && value.includes("queued")) reconciling = true;
        return q;
      };
    q.maybeSingle = async () => ({ data: account });
    q.then = (resolve: (v: unknown) => unknown) => resolve({ data: reconciling ? rows : approved });
    return q;
  };
  const admin = {
    calls,
    rpc: async (fn: string, args: Record<string, unknown> = {}) => {
      calls.push({ fn, args });
      if (fn === "apply_payout_event") return { data: "processing", error: null };
      if (fn === "prepare_automatic_payouts") return { data: ["p1"], error: null };
      if (fn === "queue_provider_payout")
        return {
          data: { reference: "PO-AAAA1111", amount: 45000, currency: "INR", fund_account_id: "fa_SAMPLE01" },
          error: null,
        };
      return { data: null, error: null };
    },
    from: (table: string) => query(table === "payouts" ? open : []),
  };
  return admin as unknown as SupabaseClient & { calls: Call[] };
}

const job = { reference: "PO-AAAA1111", amount: 45000, currency: "INR", fund_account_id: "fa_SAMPLE01" };

const entity = {
  id: "pout_EXAMPLE1",
  reference_id: job.reference,
  amount: job.amount,
  currency: job.currency,
  fund_account_id: job.fund_account_id,
};
beforeEach(() => {
  rx.createPayout.mockReset();
  rx.fetchPayout.mockReset();
  rx.findPayoutByReference.mockReset();
  rx.enabled = true;
});

describe("sending a payout", () => {
  it("records the status RazorpayX returns — accepted is not paid", async () => {
    rx.createPayout.mockResolvedValue({ ...entity, status: "processing" });
    const admin = fakeAdmin();
    expect(await submitPayout(admin, job)).toEqual({ ok: true, status: "processing" });
    expect(admin.calls).toEqual([
      {
        fn: "apply_payout_event",
        args: {
          p_reference: job.reference,
          p_provider_payout_id: entity.id,
          p_amount: job.amount,
          p_currency: job.currency,
          p_fund_account_id: job.fund_account_id,
          p_utr: null,
          p_provider_status: "processing",
          p_failure: null,
        },
      },
    ]);
  });

  it.each([408, 409, 429, 503])("keeps HTTP %i reserved", async (status) => {
    rx.createPayout.mockRejectedValue(new RazorpayXError("Unconfirmed", status));
    const admin = fakeAdmin();
    expect((await submitPayout(admin, job)).ok).toBe(false);
    expect(admin.calls.map((c) => c.fn)).toEqual(["flag_payout_reconciliation"]);
  });

  it("flags a mismatched reference without applying the status", async () => {
    rx.createPayout.mockResolvedValue({ ...entity, reference_id: "PO-DIFFERENT", status: "processed" });
    const admin = fakeAdmin();
    expect((await submitPayout(admin, job)).ok).toBe(false);
    expect(admin.calls.map((c) => c.fn)).toEqual(["flag_payout_reconciliation"]);
  });

  it("flags an unknown outcome for reconciliation instead of retrying", async () => {
    rx.createPayout.mockRejectedValue(new RazorpayXError("RazorpayX: gateway timeout", 504));
    const admin = fakeAdmin();
    const result = await submitPayout(admin, job);
    expect(result.ok).toBe(false);
    expect(rx.createPayout).toHaveBeenCalledTimes(1);
    expect(admin.calls.map((c) => c.fn)).toEqual(["flag_payout_reconciliation"]);
  });

  it("fails the payout (money back on the balance) when RazorpayX refuses it", async () => {
    rx.createPayout.mockRejectedValue(new RazorpayXError("RazorpayX: invalid fund account", 400));
    const admin = fakeAdmin();
    await submitPayout(admin, job);
    expect(admin.calls[0]).toMatchObject({ fn: "apply_payout_event", args: { p_provider_status: "rejected" } });
  });

  it("passes unknown provider statuses through so the database flags them", async () => {
    rx.createPayout.mockResolvedValue({ ...entity, status: "something_new" });
    const admin = fakeAdmin();
    await submitPayout(admin, job);
    expect(admin.calls[0].args.p_provider_status).toBe("something_new");
  });
});

describe("reconciliation", () => {
  const open = {
    id: "p1",
    reference: "PO-AAAA1111",
    amount: 45000,
    currency: "INR",
    beneficiary_id: "u1",
    provider_payout_id: null,
  };

  it("looks the payout up by reference and records it when found", async () => {
    rx.findPayoutByReference.mockResolvedValue({ ...entity, status: "processed" });
    const admin = fakeAdmin([{ ...open, provider_attempted_at: new Date().toISOString() }]);
    expect(await reconcileOpenPayouts(admin)).toEqual({ checked: 1, unresolved: 0 });
    expect(rx.createPayout).not.toHaveBeenCalled();
  });

  it("never resubmits after a negative lookup, even after the old timeout", async () => {
    rx.findPayoutByReference.mockResolvedValue(null);
    const old = fakeAdmin([{ ...open, provider_attempted_at: new Date(Date.now() - 3600_000).toISOString() }], {
      razorpayx_fund_account_id: "fa_DIFFERENT",
      status: "verified",
    });
    expect(await reconcileOpenPayouts(old)).toEqual({ checked: 0, unresolved: 1 });
    expect(rx.createPayout).not.toHaveBeenCalled();
    expect(old.calls[0].fn).toBe("flag_payout_reconciliation");
  });

  it("does not re-send to a destination that is no longer verified", async () => {
    rx.findPayoutByReference.mockResolvedValue(null);
    const admin = fakeAdmin([{ ...open, provider_attempted_at: new Date(Date.now() - 3600_000).toISOString() }], {
      razorpayx_fund_account_id: "fa_SAMPLE01",
      status: "unverified",
    });
    await reconcileOpenPayouts(admin);
    expect(rx.createPayout).not.toHaveBeenCalled();
    expect(admin.calls.map((c) => c.fn)).toEqual(["flag_payout_reconciliation"]);
  });
});

describe("the daily job", () => {
  it("does nothing unless RazorpayX payouts are enabled", async () => {
    rx.enabled = false;
    const admin = fakeAdmin();
    expect((await runPayoutJob(admin)).skipped).toMatch(/not enabled/);
    expect(admin.calls).toEqual([]);
  });

  it("reconciles first, then creates, queues and sends eligible payouts", async () => {
    rx.createPayout.mockResolvedValue({ ...entity, status: "processing" });
    const admin = fakeAdmin([], null, [{ id: "p1" }]);
    expect(await runPayoutJob(admin)).toEqual({ reconciled: 0, unresolved: 0, created: 1, sent: 1, failed: 0 });
    expect(admin.calls.map((c) => c.fn)).toEqual(["prepare_automatic_payouts", "queue_provider_payout", "apply_payout_event"]);
    expect(admin.calls[1].args).toEqual({ p_payout_id: "p1", p_actor: null });
  });
});
