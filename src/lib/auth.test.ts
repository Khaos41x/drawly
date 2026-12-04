import { describe, it, expect } from "vitest";
import { authError, validateCredentials } from "./auth";
describe("credentials", () => {
  it("validates email and signup handles without trimming passwords", () => {
    expect(
      validateCredentials("ana@example.com", " pass123456 ", "ana_1"),
    ).toBe("");
    expect(validateCredentials("bad", "pass123456", "ana")).not.toBe("");
    expect(validateCredentials("a@example.com", "short", "ana")).not.toBe("");
    expect(
      validateCredentials("a@example.com", "pass123456", "<script>"),
    ).not.toBe("");
    expect(validateCredentials("a@example.com", "oldpass")).toBe("");
  });
  it("keeps account errors generic and requires email confirmation", () => {
    expect(authError({ code: "invalid_credentials" })).toBe(
      "E-mail ou senha incorretos.",
    );
    expect(authError({ code: "email_not_confirmed" })).toContain("Confirme");
    expect(authError(new Error("secret backend failure"))).not.toContain(
      "secret",
    );
  });
});
