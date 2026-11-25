import type { User } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { keepUser } from "./authUser";

const user = (id: string) =>
  ({ id, aud: "authenticated", app_metadata: {}, user_metadata: {}, created_at: "" }) as User;

describe("keepUser", () => {
  it("keeps the same object when the token is refreshed for the same user", () => {
    const a = user("u1");
    expect(keepUser(a, user("u1"))).toBe(a);
  });
  it("takes the new user on sign-in, sign-out and account change", () => {
    const b = user("u2");
    expect(keepUser(null, b)).toBe(b);
    expect(keepUser(user("u1"), null)).toBeNull();
    expect(keepUser(user("u1"), b)).toBe(b);
  });
});
