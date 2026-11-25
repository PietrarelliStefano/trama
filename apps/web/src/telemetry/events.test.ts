import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { EVENTS, propsProblem, routeTemplate } from "./events";
import { browserName, fingerprint, pendingEvents, stopTelemetry, track, trackOnce } from "./telemetry";

/** The list of events in the latest migration that writes one (between `$events$` markers). */
function catalogInMigrations(): unknown {
  const dir = join(import.meta.dirname, "../../../../supabase/migrations");
  const files = readdirSync(dir)
    .filter((f) => f.endsWith(".sql"))
    .sort();
  for (const f of files.reverse()) {
    const m = /\$events\$([\s\S]*?)\$events\$/.exec(readFileSync(join(dir, f), "utf8"));
    if (m) return JSON.parse(m[1]!);
  }
  throw new Error("nessuna migrazione con l'elenco degli eventi");
}

describe("closed list of events (docs/BETA_ADMIN.md §5)", () => {
  it("is the same list the database accepts", () => {
    expect(catalogInMigrations()).toEqual(JSON.parse(JSON.stringify(EVENTS)));
  });

  it("no property can carry free text", () => {
    for (const spec of Object.values(EVENTS))
      for (const s of Object.values(spec)) expect(s === "int" || s === "bool" || Array.isArray(s)).toBe(true);
  });

  it("refuses what the database refuses", () => {
    expect(propsProblem("attendance.saved", { with_rpe: true })).toBeNull();
    expect(propsProblem("player.deleted", {})).toMatch("sconosciuto");
    expect(propsProblem("player.created", { name: "Rossi" })).toMatch("non prevista");
    expect(propsProblem("event.created", { kind: "Rossi" })).toMatch("non previsto");
    expect(propsProblem("fieldmode.synced", { ops: 1.5 })).toMatch("numero");
    expect(propsProblem("ai.used", { ok: "sì" })).toMatch("non valido");
  });
});

describe("addresses as models", () => {
  it("keeps the words of the route and hides ids and codes", () => {
    expect(routeTemplate("")).toBe("#/");
    expect(routeTemplate("#/")).toBe("#/");
    expect(routeTemplate("#/oggi")).toBe("#/oggi");
    expect(routeTemplate("#/settimana/seduta/2026-11-16/0b9f2c3e-1d2a-4b5c-8d9e-0f1a2b3c4d5e")).toBe(
      "#/settimana/seduta/:id/:id",
    );
    expect(routeTemplate("#/lavagna/AbCdEfGhIjKlMnOpQrStUv")).toBe("#/lavagna/:id");
    expect(routeTemplate("#/squadra/giocatore/Mario%20Rossi?x=1")).toBe("#/squadra/giocatore/:id");
  });

  it("matches what the database allows in `route`", () => {
    for (const h of ["#/settimana/campo/abc-123", "#/b/%E2%9C%93", "#/x/../../y"])
      expect(routeTemplate(h)).toMatch(/^#\/[A-Za-z0-9/:_-]*$/);
  });
});

describe("queue", () => {
  afterEach(() => stopTelemetry());

  it("queues valid events with the page and drops invalid ones", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    track("event.created", { kind: "training" });
    // @ts-expect-error not in the list
    track("player.deleted");
    expect(pendingEvents()).toHaveLength(1);
    expect(pendingEvents()[0]).toMatchObject({ name: "event.created", props: { kind: "training" }, route: "#/" });
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });

  it("an autosave counts once per key in the window", () => {
    trackOnce("session.saved", "s1");
    trackOnce("session.saved", "s1");
    trackOnce("session.saved", "s2");
    expect(pendingEvents()).toHaveLength(2);
  });
});

describe("errors", () => {
  it("the same error in another place of the code or with other numbers has the same fingerprint", () => {
    const a = fingerprint(
      "TypeError: Cannot read 'items' of undefined at 12",
      "TypeError\n    at f (https://a.app/assets/index-AbCd1234.js:1:200)",
    );
    const b = fingerprint(
      "TypeError: Cannot read 'groups' of undefined at 99",
      "TypeError\n    at f (https://b.app/assets/index-ZzZz9999.js:1:977)",
    );
    const c = fingerprint("RangeError: x", null);
    expect(a).toBe(b);
    expect(a).not.toBe(c);
    expect(a).toMatch(/^[0-9a-f]{8}$/);
  });

  it("names the browser from the user agent", () => {
    expect(browserName("Mozilla/5.0 (iPad; CPU OS 17_0) AppleWebKit/605 Version/17.0 Safari/604.1")).toBe("safari");
    expect(browserName("Mozilla/5.0 Chrome/120.0 Safari/537.36")).toBe("chrome");
    expect(browserName("Mozilla/5.0 Chrome/120.0 Safari/537.36 Edg/120.0")).toBe("edge");
  });
});
