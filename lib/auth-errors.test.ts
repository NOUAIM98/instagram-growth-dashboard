import { describe, expect, it } from "vitest";
import { loginErrorMessage } from "./auth-errors";

describe("loginErrorMessage", () => {
  it("invalid credentials (message)", () =>
    expect(loginErrorMessage(new Error("Invalid login credentials"))).toBe("Email ou mot de passe incorrect."));
  it("invalid credentials (code)", () =>
    expect(loginErrorMessage({ code: "invalid_credentials", message: "x" })).toBe("Email ou mot de passe incorrect."));
  it("anything else", () => {
    expect(loginErrorMessage(new Error("Failed to fetch"))).toBe("Connexion impossible. Réessayez.");
    expect(loginErrorMessage(null)).toBe("Connexion impossible. Réessayez.");
  });
});
