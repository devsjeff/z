import { describe, expect, it } from "vitest";
import { mustChangePassword, passwordProblem } from "@/lib/auth/first-password";

describe("mustChangePassword", () => {
  it("is only true when the server set the flag", () => {
    expect(mustChangePassword({ app_metadata: { must_change_password: true } })).toBe(true);
    expect(mustChangePassword({ app_metadata: { must_change_password: false } })).toBe(false);
    expect(mustChangePassword({ app_metadata: {} })).toBe(false);
    expect(mustChangePassword({ app_metadata: undefined, user_metadata: { must_change_password: true } })).toBe(false);
    expect(mustChangePassword(null)).toBe(false);
  });
});

describe("passwordProblem", () => {
  it("requires letters and numbers even for clients", () => {
    expect(passwordProblem("9876543210")).toMatch(/letter/);
    expect(passwordProblem("12345")).toMatch(/10 characters/);
    const letters = "a".repeat(10);
    expect(passwordProblem(letters)).toMatch(/number/);
    expect(passwordProblem(letters.slice(1) + "1")).toBeNull();
    expect(passwordProblem("a1" + "अ".repeat(30))).toMatch(/shorter/);
  });
});
