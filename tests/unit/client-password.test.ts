import { describe, expect, it } from "vitest";
import { defaultClientPassword } from "@/lib/domain/contact";
import { mustChangePassword } from "@/lib/auth/first-password";

describe("defaultClientPassword", () => {
  it.each([
    ["98765 43210", "9876543210"],
    ["+91 98765 43210", "9876543210"],
    ["098765-43210", "9876543210"],
    ["91 9876543210", "9876543210"],
    ["020 2612 3456", "2026123456"],
    ["+44 20 7946 0958", "442079460958"],
  ])("%s -> %s", (input, expected) => {
    expect(defaultClientPassword(input)).toBe(expected);
  });

  it("refuses invalid numbers", () => {
    expect(defaultClientPassword("")).toBeNull();
    expect(defaultClientPassword("12345")).toBeNull();
    expect(defaultClientPassword("abc")).toBeNull();
  });
});

describe("mustChangePassword", () => {
  it("is only true when the server set the flag", () => {
    expect(mustChangePassword({ app_metadata: { must_change_password: true } })).toBe(true);
    expect(mustChangePassword({ app_metadata: { must_change_password: false } })).toBe(false);
    expect(mustChangePassword({ app_metadata: {} })).toBe(false);
    expect(mustChangePassword({ app_metadata: undefined, user_metadata: { must_change_password: true } })).toBe(false);
    expect(mustChangePassword(null)).toBe(false);
  });
});
