import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  ListRow,
  RowList,
  Button,
  DataTable,
  DurationBar,
  EmptyState,
  filterCommands,
  MatchSteps,
  MicrocycleProfile,
  NumberStepper,
  PageHeader,
  PlayerNumber,
  Section,
  SaveIndicator,
  Segmented,
  StatusDot,
  Switch,
} from "./index";

const html = (node: ReactElement) => renderToStaticMarkup(node);

describe("components", () => {
  it("buttons say their variant; the primary is the amber one", () => {
    expect(html(<Button variant="primary">Salva</Button>)).toContain('class="tu-btn tu-btn--primary"');
    expect(html(<Button>Annulla</Button>)).toContain("tu-btn--secondary");
    expect(html(<Button>Annulla</Button>)).toContain('type="button"');
  });

  it("data table: headers, phone labels on the facts, none on the title and actions", () => {
    const out = html(
      <DataTable
        label="Rosa"
        rows={[{ id: "a", name: "Giocatore Uno", role: "Portiere" }]}
        rowKey={(r) => r.id}
        columns={[
          { key: "name", header: "Cognome", cell: (r) => r.name, primary: true },
          { key: "role", header: "Ruolo", cell: (r) => r.role },
          { key: "act", header: "", cell: () => "x", actions: true },
        ]}
      />,
    );
    expect(out).toContain('aria-label="Rosa"');
    expect(out).toContain('<td data-label="Ruolo">Portiere</td>');
    expect(out).toContain('<td class="is-primary">Giocatore Uno</td>');
    expect(out).toContain('<td class="is-actions">x</td>');
  });

  it("data table: a row can stand out or step back", () => {
    const out = html(
      <DataTable
        label="Classifica"
        rows={[
          { id: "a", ours: true, out: false },
          { id: "b", ours: false, out: true },
          { id: "c", ours: false, out: false },
          { id: "d", ours: false, out: false, warn: true },
        ]}
        rowKey={(r) => r.id}
        rowTone={(r) => (r.ours ? "highlight" : r.out ? "muted" : "warn" in r ? "warn" : undefined)}
        columns={[{ key: "id", header: "Squadra", cell: (r) => r.id, primary: true }]}
      />,
    );
    expect(out).toContain('<tr class="is-highlight">');
    expect(out).toContain('<tr class="is-muted">');
    expect(out).toContain('<tr class="is-warn">');
    expect(out).toContain("<tr><td");
  });

  it("row list: a plain list of rows, named for screen readers", () => {
    const out = html(
      <RowList label="Prontezza">
        <ListRow title="Giocatore Uno" meta="Verde" />
      </RowList>,
    );
    expect(out).toMatch(/^<ul class="tu-rows" aria-label="Prontezza"><li class="tu-row">/);
    expect(out).toContain('<span class="tu-row-title">Giocatore Uno</span>');
  });

  it("data table shows the empty state when there are no rows", () => {
    const out = html(
      <DataTable
        label="Rosa"
        rows={[]}
        rowKey={() => ""}
        columns={[]}
        empty={<EmptyState title="Nessun giocatore" />}
      />,
    );
    expect(out).not.toContain("<table");
    expect(out).toContain("Nessun giocatore");
  });

  it("match steps mark the current one and the done ones", () => {
    const out = html(
      <MatchSteps
        steps={[
          { label: "Convocazione", state: "done", detail: "16 convocati" },
          { label: "Distinta", state: "current" },
          { label: "Risultato", state: "todo" },
        ]}
      />,
    );
    expect(out).toContain('aria-current="step"');
    expect(out).toContain("16 convocati");
    expect(out).toContain("da fare");
  });

  it("duration bar: segments as wide as their minutes, total read aloud", () => {
    const out = html(
      <DurationBar
        segments={[
          { label: "Attivazione", minutes: 15, tone: "warm" },
          { label: "Partita", minutes: 30, tone: "game" },
        ]}
      />,
    );
    expect(out).toContain("flex-grow:15");
    expect(out).toContain("flex-grow:30");
    expect(out).toContain("45 minuti in tutto");
  });

  it("microcycle profile: planned outline, real bar, match in amber, described for screen readers", () => {
    const out = html(
      <MicrocycleProfile
        days={[
          { label: "MD+1", planned: 200, real: 180 },
          { label: "MD-1", planned: 300, real: null, today: true },
          { label: "MD", planned: 0, real: null, match: true },
        ]}
      />,
    );
    expect(out.match(/tu-profile-planned/g)).toHaveLength(2);
    expect(out.match(/class="tu-profile-real"/g)).toHaveLength(1);
    expect(out).toContain("tu-profile-match");
    expect(out).toContain("MD+1: previsto 200, svolto 180");
  });

  it("small pieces say their state in words too", () => {
    expect(html(<StatusDot status="warn" />)).toContain("limitato");
    expect(html(<PlayerNumber number={null} />)).toContain('aria-label="Senza numero"');
    expect(html(<Switch checked label="Mostra passati" onChange={() => undefined} />)).toContain(
      'role="switch" aria-checked="true"',
    );
    const seg = html(
      <Segmented
        label="Vista"
        value="list"
        onChange={() => undefined}
        options={[
          { value: "month", label: "Mese" },
          { value: "list", label: "Elenco" },
        ]}
      />,
    );
    expect(seg).toContain('role="radiogroup"');
    expect(seg).toContain("tu-segment is-on");
    const stepper = html(<NumberStepper label="Gol" value={0} onChange={() => undefined} />);
    expect(stepper).toContain('aria-label="Meno gol"');
    expect(stepper).toMatch(/aria-label="Meno gol" disabled=""/);
  });

  it("page header and section", () => {
    expect(html(<PageHeader eyebrow="Squad" title="Rosa" actions={<Button>Aggiungi</Button>} />)).toContain(
      '<h1 class="tu-page-title">Rosa</h1>',
    );
    expect(html(<Section title="Staff">x</Section>)).toContain('<h2 class="tu-section-title">Staff</h2>');
  });
});

describe("command palette and save indicator", () => {
  const cmds = [
    { id: "a", label: "Settimana", group: "Train", onSelect: () => undefined },
    { id: "b", label: "Partite", group: "Squad", keywords: "convocazione distinta", onSelect: () => undefined },
    { id: "c", label: "Libreria", group: "Train", onSelect: () => undefined },
  ];
  it("filters by label, group and keywords, ignoring accents and case", () => {
    expect(filterCommands(cmds, "").map((c) => c.id)).toEqual(["a", "b", "c"]);
    expect(filterCommands(cmds, "CONVOCAZIONE").map((c) => c.id)).toEqual(["b"]);
    expect(filterCommands(cmds, "train").map((c) => c.id)).toEqual(["a", "c"]);
    expect(filterCommands(cmds, "li").map((c) => c.id)[0]).toBe("c");
  });
  it("save indicator: one sentence per state, read aloud", () => {
    expect(html(<SaveIndicator state={{ kind: "saving" }} />)).toContain("Salvataggio…");
    expect(html(<SaveIndicator state={{ kind: "error", message: "rete" }} />)).toContain("Non salvato: rete");
    expect(html(<SaveIndicator state={{ kind: "saved" }} />)).toContain('class="tu-save is-saved" role="status"');
    expect(html(<SaveIndicator state={{ kind: "idle" }} />)).toBe("");
  });
});

describe("ui.css (BRAND §10, plan 2.0)", () => {
  const css = readFileSync(join(import.meta.dirname, "ui.css"), "utf8");
  const code = css.replace(/\/\*[\s\S]*?\*\//g, (c) => (c.includes("MD days: allowed") ? c : ""));

  it("colours only from the token variables", () => {
    const colours = [...code.matchAll(/(?:color|background|fill|stroke|border[a-z-]*|box-shadow):\s*([^;]+);/g)]
      .map((m) => m[1]!.replace(/\bin srgb\b/g, ""))
      .filter((v) => !/^(none|transparent|inherit|currentColor|0|var\(--(trama-|prod|tu-)[^)]*\)?.*)$/.test(v.trim()))
      .filter((v) => /#|rgb|hsl|\b(white|black|red|blue|green)\b/.test(v));
    expect(colours).toEqual([]);
  });

  it("the component's own colour variables (--tu-…) are set only from the tokens", () => {
    const own = [...code.matchAll(/(--tu-[\w-]+):\s*([^;]+);/g)].filter(([, name]) => !name!.includes("offset"));
    expect(own.length).toBeGreaterThan(0);
    expect(own.filter(([, , v]) => !/^var\(--trama-[\w-]+\)$/.test(v!.trim()))).toEqual([]);
  });

  it("no upper case except the MD days", () => {
    const lines = css.split("\n").filter((l) => l.includes("text-transform: uppercase"));
    expect(lines.every((l) => l.includes("MD days"))).toBe(true);
  });

  it("every class is ours (tu-) so the apps' styles never collide", () => {
    const classes = [...code.matchAll(/\.([a-z][\w-]*)/g)].map((m) => m[1]!);
    expect(classes.filter((c) => !c.startsWith("tu-") && !c.startsWith("is-"))).toEqual([]);
  });
});
