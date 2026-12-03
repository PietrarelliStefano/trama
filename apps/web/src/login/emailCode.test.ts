import { describe, expect, it as test } from "vitest";
import { it } from "../it";
import { codeDigits } from "./emailCode";

describe("email code", () => {
  test("keeps only the digits of a pasted code", () => {
    expect(codeDigits(" 1234 5678 ")).toBe("12345678");
    expect(codeDigits("123-456")).toBe("123456");
  });

  test("Supabase's answers in Italian", () => {
    expect(it.emailLogin.error("Token has expired or is invalid")).toContain("sbagliato o scaduto");
    expect(it.emailLogin.error("email rate limit exceeded")).toContain("troppi codici");
    expect(it.emailLogin.error("For security purposes, you can only request this after 42 seconds.")).toContain(
      "troppi codici",
    );
    expect(it.emailLogin.error('Email address "x@y" is invalid')).toContain("non è valido");
    expect(it.emailLogin.error("Error sending magic link email")).toContain("mandare l'email");
    expect(it.emailLogin.error("Signups not allowed for otp")).toContain("non è abilitato");
  });
});
