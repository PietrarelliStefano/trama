import { describe, expect, it, vi } from "vitest";
import { backupFileName } from "./backup";

// The core in memory, without the browser's archive (no IndexedDB under Node).
vi.mock("../store", async () => {
  const { MemoryCoreData } = await import("@trama/core-data");
  return { core: new MemoryCoreData(), supabase: null };
});

describe("team backup (TrainMind's «Scarica un backup»)", () => {
  it("names the file with the team and the day", () => {
    expect(backupFileName({ name: "U19 / Prova" }, new Date(2026, 10, 24))).toBe(
      "Trama backup U19 Prova 24-11-2026.json",
    );
  });
});
