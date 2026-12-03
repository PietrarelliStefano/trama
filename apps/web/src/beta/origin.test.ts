import { describe, expect, it } from "vitest";
import { readDa, withoutDa } from "./origin";

describe("origin of the tester (?da=)", () => {
  it("reads the value the site passes", () => {
    expect(readDa("?da=ig-bio")).toBe("ig-bio");
    expect(readDa("?code=1&da=%20tiktok%20")).toBe("tiktok");
    expect(readDa("?da=")).toBeNull();
    expect(readDa("")).toBeNull();
    expect(readDa(`?da=${"x".repeat(200)}`)).toHaveLength(80);
  });

  it("takes it off the address and keeps the rest", () => {
    expect(withoutDa("https://tramafootball.app/?da=ig-bio#/oggi")).toBe("/#/oggi");
    expect(withoutDa("https://tramafootball.app/?token_hash=t&da=yt&type=email")).toBe("/?token_hash=t&type=email");
  });
});
