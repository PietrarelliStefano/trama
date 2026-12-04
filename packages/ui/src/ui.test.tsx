import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  AiButton,
  Chip,
  DayCard,
  RpeMeter,
  WeekDay,
  WeekSwitch,
  WeekSwitchLabel,
  AddCard,
  Card,
  MatchHero,
  MediaCard,
  MediaGrid,
  MediaLink,
  NavItem,
  NavList,
  SideLayout,
  ProductDot,
  Split,
  StatGrid,
  Summary,
  LineupPitch,
  ListRow,
  RowList,
  Button,
  DataTable,
  InlineForm,
  Menu,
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
  it("week: chip and card take the colour of the day, the day says today and match day", () => {
    expect(html(<Chip kind="ten">MD-3</Chip>)).toBe('<span class="tu-chip tu-kind--ten">MD-3</span>');
    expect(html(<RpeMeter value={7} />)).toContain('<i style="width:70%"></i>');
    const day = html(
      <WeekDay weekday="Mar" day={24} today matchday todayLabel="Oggi" chip={<Chip>MD</Chip>}>
        <DayCard kind="dur" open>
          x
        </DayCard>
      </WeekDay>,
    );
    expect(day).toContain('aria-current="date" class="tu-week-day is-today is-matchday"');
    expect(day).toContain('<span class="tu-week-day-today">Oggi</span>');
    expect(day).toContain('class="tu-day-card tu-kind--dur is-open"');
    const sw = html(
      <WeekSwitch label="Settimane" prevLabel="Prima" nextLabel="Dopo" onPrev={() => {}} onNext={() => {}}>
        <WeekSwitchLabel week="Settimana 48" range="23 nov – 29 nov" />
      </WeekSwitch>,
    );
    expect(sw).toContain('role="group" aria-label="Settimane"');
    expect(sw).toContain("<b>Settimana 48</b><span>23 nov – 29 nov</span>");
  });

  it("side layout: the list of places marks the chosen one and the one being dragged over", () => {
    const out = html(
      <SideLayout
        side={
          <NavList label="Cartelle">
            <NavItem active>Tutte</NavItem>
            <NavItem dropping>Uscite</NavItem>
          </NavList>
        }
      >
        x
      </SideLayout>,
    );
    expect(out).toContain('<nav class="tu-nav-list" aria-label="Cartelle">');
    expect(out).toContain('aria-current="true" class="tu-nav-item is-on"');
    expect(out).toContain('class="tu-nav-item is-drop"');
    expect(out).toContain('<div class="tu-side-layout-main">x</div>');
  });

  it("media card: the picture opens, title, facts and actions; extra attributes on the list item", () => {
    const out = html(
      <MediaGrid>
        <MediaCard
          draggable
          svg="<svg></svg>"
          openLabel="Apri: Uscita"
          onOpen={() => undefined}
          title="Uscita"
          meta="2 fasi"
          actions={<button>…</button>}
        />
      </MediaGrid>,
    );
    expect(out).toContain('<ul class="tu-media-grid"><li draggable="true" class="tu-media-card">');
    expect(out).toContain('aria-label="Apri: Uscita"');
    expect(out).toContain('<h2 class="tu-media-card-title">Uscita</h2>');
    expect(out).toContain('<p class="tu-media-card-meta">2 fasi</p>');
    expect(out).toContain('<div class="tu-media-card-actions"><button>…</button></div>');
  });

  it("match hero: us, where, them, facts and the countdown with its action", () => {
    const out = html(
      <MatchHero us="U19 Prova" where="in casa" them="Avversaria" meta="sab 5 dic · 18:00" countdown="Tra 3 giorni" />,
    );
    expect(out).toContain('<div class="tu-match-hero-vs">U19 Prova <em>in casa</em> Avversaria</div>');
    expect(out).toContain('<div class="tu-match-hero-meta">sab 5 dic · 18:00</div>');
    expect(out).toContain("<b>Tra 3 giorni</b>");
  });

  it("summary, stat grid, product dot, media link, wide split", () => {
    expect(html(<Summary title="Seduta" meta="18:00 · 90′" />)).toBe(
      '<p class="tu-summary"><b class="tu-summary-title">Seduta</b><span>18:00 · 90′</span></p>',
    );
    expect(html(<StatGrid>x</StatGrid>)).toBe('<div class="tu-stat-grid">x</div>');
    expect(html(<ProductDot product="squad" />)).toBe(
      '<i class="tu-product-dot tu-product-dot--squad" aria-hidden="true"></i>',
    );
    const link = html(<MediaLink href="#/b/1" svg="<svg></svg>" title="Uscita" />);
    expect(link).toContain('<a class="tu-media-link" href="#/b/1">');
    expect(link).toContain("<b>Uscita</b>");
    expect(
      html(
        <Split wide aside="a">
          m
        </Split>,
      ),
    ).toContain('class="tu-split tu-split--wide"');
  });

  it("card: tone, title and corner; the add card is a button only with an action", () => {
    const out = html(
      <Card title="Panchina" tone="accent" label="Panchina" corner={<button>x</button>}>
        <p>testo</p>
      </Card>,
    );
    expect(out).toContain('class="tu-card tu-card--accent is-cornered"');
    expect(out).toContain('<h3 class="tu-card-title">Panchina</h3>');
    expect(out).toContain('<span class="tu-card-corner">');
    expect(html(<Card>x</Card>)).toContain('<section class="tu-card">');
    expect(html(<AddCard onClick={() => undefined}>+</AddCard>)).toMatch(
      /^<button type="button" class="tu-card tu-card--add"/,
    );
    expect(html(<AddCard>+</AddCard>)).toMatch(/^<div class="tu-card tu-card--add"/);
  });

  it("line-up pitch: every player a button, own goal at the bottom, the chosen one pressed", () => {
    const out = html(
      <LineupPitch
        label="Campo"
        selected="b"
        onSelect={() => undefined}
        players={[
          { id: "a", x: 0.5, y: 0, mark: "1", name: "UNO", label: "Scegli Uno" },
          { id: "b", x: 0.5, y: 1, mark: "9", name: "NOVE", label: "Scegli Nove" },
        ]}
      />,
    );
    expect(out).toContain('aria-label="Campo"');
    expect(out.match(/role="button"/g)).toHaveLength(2);
    expect(out).toContain('aria-label="Scegli Nove" aria-pressed="true"');
    // y = 0 (goalkeeper) near the bottom line (105), y = 1 near the top.
    expect(out).toContain('cy="103"');
    expect(out).toMatch(/cy="4\.3\d*"/);
  });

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

  it("data table with details: the summary stays on the closed phone row, a button opens the rest", () => {
    const out = html(
      <DataTable
        label="Rosa"
        rows={[{ id: "a", name: "Giocatore Uno", role: "Portiere", today: "Disponibile" }]}
        rowKey={(r) => r.id}
        details={(r) => r.name}
        columns={[
          { key: "name", header: "Cognome", cell: (r) => r.name, primary: true },
          { key: "role", header: "Ruolo", cell: (r) => r.role },
          { key: "today", header: "Oggi", cell: (r) => r.today, summary: true },
        ]}
      />,
    );
    expect(out).toContain('class="tu-table tu-table--details"');
    expect(out).toContain('<td data-label="Oggi" class="is-summary">Disponibile</td>');
    expect(out).toContain('aria-expanded="false" aria-label="Dettagli: Giocatore Uno"');
    expect(out).not.toContain("is-open");
  });

  it("menu: the «…» button can be small, beside the small buttons of a card", () => {
    const out = html(<Menu size="sm" label="Altre azioni: Rondo" items={[{ label: "Elimina", onSelect: () => {} }]} />);
    expect(out).toContain('class="tu-btn tu-btn--quiet tu-icon-btn tu-btn--sm"');
    expect(out).toContain('aria-label="Altre azioni: Rondo"');
  });

  it("inline form: one line, the first control takes the room", () => {
    const out = html(
      <InlineForm aria-label="Da fare">
        <input aria-label="Cosa" />
        <button type="submit">Aggiungi</button>
      </InlineForm>,
    );
    expect(out).toMatch(/^<form aria-label="Da fare" class="tu-inline-form">/);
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

  it("microcycle profile as the thread: planned and done lines, knots with their number, the match knot, links, described for screen readers", () => {
    const out = html(
      <MicrocycleProfile
        days={[
          { label: "MD+1", planned: 200, real: 180 },
          { label: "MD-1", planned: 300, real: null, today: true },
          { label: "MD", planned: 0, real: null, match: true },
        ]}
      />,
    );
    // One thread: the planned line through every day; the done line needs two lived days (here only one).
    expect(out.match(/class="tu-profile-planned"/g)).toHaveLength(1);
    expect(out).not.toContain('class="tu-profile-real"');
    expect(out).toContain("tu-profile-knot is-match");
    expect(out).toContain("tu-profile-knot is-done");
    expect(out).toContain("tu-profile-knot is-today");
    expect(out).toContain("MD+1: previsto 200, svolto 180");
    // The number next to each knot: the done one once there is one, else the planned; none for an empty day.
    expect(out.match(/class="tu-profile-value"[^>]*>(\d+)</g)?.map((m) => m.split(">")[1]?.slice(0, -1))).toEqual([
      "180",
      "300",
    ]);
    // A day with an address is a link with its own name; the figures stand beside the drawing.
    const linked = html(
      <MicrocycleProfile
        days={[
          { label: "MD+2", planned: 400, real: 380, date: "mar 1", name: "Ripresa", href: "#/s", linkLabel: "Apri" },
          { label: "MD+3", planned: 0, real: 0 },
        ]}
        note="644 UA"
      />,
    );
    expect(linked).toContain('<a class="tu-profile-link" href="#/s" aria-label="Apri">');
    expect(linked).toContain('<span class="tu-profile-date">mar 1</span>');
    expect(linked).toContain('class="tu-profile-real"');
    expect(linked).toContain('<span class="tu-profile-note">644 UA</span>');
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

  it("no upper case except the brand and the MD days", () => {
    const lines = css.split("\n").filter((l) => l.includes("text-transform: uppercase"));
    expect(lines.every((l) => l.includes("MD days") || l.includes("the brand"))).toBe(true);
  });

  it("every class is ours (tu-) so the apps' styles never collide", () => {
    const classes = [...code.matchAll(/\.([a-z][\w-]*)/g)].map((m) => m[1]!);
    expect(classes.filter((c) => !c.startsWith("tu-") && !c.startsWith("is-"))).toEqual([]);
  });
});

describe("assistant actions (E2)", () => {
  it("carry the assistant's icon on a neutral button, never the amber one", () => {
    const out = renderToStaticMarkup(<AiButton>Crea con l'assistente</AiButton>);
    expect(out).toContain("tu-btn--secondary");
    expect(out).toContain("tu-btn--ai");
    expect(out).not.toContain("tu-btn--primary");
    expect(out).toContain("<svg");
  });
});
