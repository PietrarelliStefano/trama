import { describe, expect, it } from "vitest";
import { cleanCode, emailCallback, emailErrorKey, validEmail } from "./email";

describe("sign-in by email", () => {
  it("checks the address before asking Supabase", () => {
    expect(validEmail("mister@squadra.it")).toBe(true);
    expect(validEmail("  mister@squadra.it ")).toBe(true);
    expect(validEmail("mister@squadra")).toBe(false);
    expect(validEmail("mister squadra@x.it")).toBe(false);
    expect(validEmail("")).toBe(false);
  });

  it("keeps the 6 digits of a pasted code", () => {
    expect(cleanCode("123 456")).toBe("123456");
    expect(cleanCode("Codice: 987-654-3")).toBe("987654");
  });

  it("reads the email's link from the address", () => {
    expect(emailCallback("?token_hash=abc&type=email")).toEqual({ tokenHash: "abc", type: "email" });
    expect(emailCallback("?token_hash=abc&type=magiclink")).toEqual({ tokenHash: "abc", type: "magiclink" });
    expect(emailCallback("?token_hash=abc&type=boh")).toEqual({ tokenHash: "abc", type: "email" });
    expect(emailCallback("?code=xyz")).toBeNull();
    expect(emailCallback("")).toBeNull();
  });

  it("turns Supabase's refusals into reasons", () => {
    expect(emailErrorKey("Email rate limit exceeded")).toBe("rate");
    expect(emailErrorKey("For security purposes, you can only request this after 42 seconds.")).toBe("rate");
    expect(emailErrorKey("Token has expired or is invalid")).toBe("expired");
    expect(emailErrorKey("Unable to validate email address: invalid format")).toBe("invalid");
    expect(emailErrorKey("Signups not allowed for otp")).toBe("disabled");
    expect(emailErrorKey("Database error")).toBeNull();
  });
});
