import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  clearFirstPasswordFlag: vi.fn(),
  createClient: vi.fn(),
  from: vi.fn(),
  getClaims: vi.fn(),
  getUser: vi.fn(),
  redirect: vi.fn(),
  signInWithPassword: vi.fn(),
  signOut: vi.fn(),
  updateUser: vi.fn(),
  profile: { role: "manager", is_active: true },
}));

vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));
vi.mock("@/lib/env", () => ({ isSupabaseConfigured: () => true }));
vi.mock("@/lib/supabase/server", () => ({ createClient: mocks.createClient }));
vi.mock("@/lib/auth/clear-first-password", () => ({ clearFirstPasswordFlag: mocks.clearFirstPasswordFlag }));

import { updatePasswordAction } from "@/app/(auth)/actions";

describe("updatePasswordAction", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.profile.role = "manager";
    mocks.profile.is_active = true;
    const profileQuery = {
      select: vi.fn(),
      eq: vi.fn(),
      maybeSingle: vi.fn().mockImplementation(async () => ({ data: mocks.profile, error: null })),
    };
    profileQuery.select.mockReturnValue(profileQuery);
    profileQuery.eq.mockReturnValue(profileQuery);
    mocks.from.mockReturnValue(profileQuery);
    mocks.getUser.mockResolvedValue({ data: { user: { id: "user-1", email: "manager@example.test" } } });
    mocks.getClaims.mockResolvedValue({ data: { claims: { sub: "user-1", email: "manager@example.test" } } });
    mocks.updateUser.mockResolvedValue({ error: null });
    mocks.signOut.mockResolvedValue({ error: null });
    mocks.signInWithPassword.mockResolvedValue({ error: null });
    mocks.clearFirstPasswordFlag.mockResolvedValue(undefined);
    mocks.createClient.mockResolvedValue({
      auth: {
        getClaims: mocks.getClaims,
        getUser: mocks.getUser,
        updateUser: mocks.updateUser,
        signOut: mocks.signOut,
        signInWithPassword: mocks.signInWithPassword,
      },
      from: mocks.from,
    });
    mocks.redirect.mockImplementation((path: string) => {
      throw new Error(`REDIRECT:${path}`);
    });
  });

  it.each(["founder", "manager"])("signs a %s in after a successful reset", async (role) => {
    mocks.profile.role = role;
    const formData = new FormData();
    formData.set("password", "newpassword123");
    formData.set("confirm", "newpassword123");

    await expect(updatePasswordAction({}, formData)).rejects.toThrow("REDIRECT:/dashboard");
    expect(mocks.signOut).toHaveBeenCalledWith({ scope: "global" });
    expect(mocks.signInWithPassword).toHaveBeenCalledWith({ email: "manager@example.test", password: "newpassword123" });
  });

  it("refuses an inactive account or an unverified legacy password session", async () => {
    const formData = new FormData();
    formData.set("password", "newpassword123");
    formData.set("confirm", "newpassword123");
    mocks.profile.is_active = false;
    expect((await updatePasswordAction({}, formData)).error).toMatch(/access/);
    mocks.profile.is_active = true;
    mocks.getUser.mockResolvedValue({ data: { user: { id: "user-1", app_metadata: { must_change_password: true } } } });
    expect((await updatePasswordAction({}, formData)).error).toMatch(/reset link/);
    expect(mocks.updateUser).not.toHaveBeenCalled();
  });

  it("falls back to manual sign-in if re-authentication fails", async () => {
    mocks.signInWithPassword.mockResolvedValue({ error: { status: 400, code: "invalid_credentials" } });
    const formData = new FormData();
    formData.set("password", "newpassword123");
    formData.set("confirm", "newpassword123");

    await expect(updatePasswordAction({}, formData)).rejects.toThrow("REDIRECT:/login?passwordChanged=1");
    expect(mocks.signOut).toHaveBeenCalledWith({ scope: "global" });
  });
});
