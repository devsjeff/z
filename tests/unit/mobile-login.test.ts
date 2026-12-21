import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { randomUUID } from "node:crypto";

const auth = vi.hoisted(() => ({ signInWithPassword: vi.fn(), getUser: vi.fn(), signOut: vi.fn() }));
vi.mock("@/lib/env", () => ({ isSupabaseConfigured: () => true }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ auth }) }));
import { GET, POST } from "@/app/auth/sign-in/route";

const origin = "https://app.example.test";
const url = origin + "/auth/sign-in";
const password = " " + randomUUID() + " ";
const email = "teammate@example.test";
const valid = { data: { user: { id: "one" }, session: {} }, error: null };

function submit(fields: Record<string, string> = {}, headers: Record<string, string> = {}) {
  return POST(
    new NextRequest(url, {
      method: "POST",
      headers: { host: "app.example.test", origin, accept: "application/json", ...headers },
      body: new URLSearchParams({ email, password, ...fields }),
    }),
  );
}
const finish = (next: string) => GET(new NextRequest(url + "?next=" + encodeURIComponent(next)));

describe("mobile sign-in", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    auth.signInWithPassword.mockResolvedValue(valid);
    auth.getUser.mockResolvedValue(valid);
  });
  it("cleans pasted email but preserves the exact autofilled password and only tries once", async () => {
    const response = await submit({ email: " \u200BTeamMate@Example.Test\u00a0" });
    expect(auth.signInWithPassword).toHaveBeenCalledExactlyOnceWith({ email, password });
    expect(response.headers.get("cache-control")).toContain("no-store");
    const { path } = await response.json();
    expect(path).toBe("/auth/sign-in?next=%2Fdashboard");
    expect((await GET(new NextRequest(origin + path))).headers.get("location")).toBe("/dashboard");
  });
  it("rejects login CSRF before submitting any credentials", async () => {
    expect((await submit({}, { origin: "https://another.example.test" })).status).toBe(403);
    expect((await submit({}, { "sec-fetch-site": "cross-site" })).status).toBe(403);
    expect(auth.signInWithPassword).not.toHaveBeenCalled();
  });
  it.each([
    [{ status: 400, code: "invalid_credentials" }, "credentials"],
    [{ status: 400, code: "email_not_confirmed" }, "activation"],
    [{ status: 429 }, "limited"],
    [{ status: 503 }, "unavailable"],
  ])("distinguishes provider errors without returning raw details", async (error, issue) => {
    auth.signInWithPassword.mockResolvedValue({ data: {}, error });
    expect(await (await submit()).json()).toEqual({ issue });
  });
  it("works with native form submissions and never puts the password or email into the URL", async () => {
    const res = await submit({ next: "/projects" }, { accept: "text/html" });
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("/auth/sign-in?next=%2Fprojects");
    const bad = await submit({ email: "bad" }, { accept: "text/html" });
    expect(bad.headers.get("location")).toBe("/login?issue=email");
  });
  it("does not send a legacy account through without verified recovery", async () => {
    auth.signInWithPassword.mockResolvedValue({
      data: { user: { app_metadata: { must_change_password: true } }, session: {} },
      error: null,
    });
    expect(await (await submit()).json()).toEqual({ path: "/forgot-password" });
    expect(auth.signOut).toHaveBeenCalledWith({ scope: "local" });
  });
  it("detects dropped cookies and restricts redirects to local pages", async () => {
    for (const path of ["//example.test", "/.//example.test", "/\\example.test"]) {
      expect((await finish(path)).headers.get("location")).toBe("/dashboard");
    }
    auth.getUser.mockResolvedValue({ data: { user: null }, error: { name: "AuthSessionMissingError" } });
    expect((await finish("/team")).headers.get("location")).toBe("/login?issue=session&next=%2Fteam");
  });
});
