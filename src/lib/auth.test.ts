import { describe, it, expect } from "vitest";
import { authError, validateCredentials } from "./auth";
describe("credentials", () => {
  it("validates signup without trimming passwords", () => {
    const signup = (name: string, confirmation = " pass123456 ") => ({
      name,
      confirmation,
    });
    const check = validateCredentials;
    expect(check("ana@example.com", " pass123456 ", signup("Ana"))).toBe("");
    expect(check("ana@example.com", " pass123456 ", signup("  "))).not.toBe("");
    expect(check("bad", " pass123456 ", signup("Ana"))).not.toBe("");
    expect(check("a@example.com", "short", signup("Ana", "short"))).not.toBe(
      "",
    );
    expect(
      check("a@example.com", " pass123456 ", signup("Ana", "pass123456")),
    ).toContain("iguais");
    expect(check("a@example.com", "oldpass")).toBe("");
    expect(check("a@example.com", "")).not.toBe("");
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
