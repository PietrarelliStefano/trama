import { describe, expect, it } from "vitest";
import { createBoard } from "./create";
import { richBoard } from "./fixtures";
import { LIMITS } from "./limits";
import type { BoardDoc, Phase } from "./types";
import { assertBoard, BoardValidationError, documentBytes, formatIssue, validateBoard } from "./validate";
import { totalDuration } from "./timeline";

/** Deep copy as loose JSON, to build invalid documents the types would not allow. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Loose = any;
const loose = (doc: BoardDoc = richBoard()): Loose => JSON.parse(JSON.stringify(doc));

function errorsOf(input: unknown) {
  const result = validateBoard(input);
  if (result.ok) throw new Error("atteso un documento non valido");
  return result.errors;
}

/** The document is invalid and one error is on `path` with a message containing `text`. */
function expectError(input: unknown, path: string, text: string | RegExp) {
  const errors = errorsOf(input);
  const match = errors.find((e) => e.path === path);
  expect(match, `nessun errore su "${path}"; trovati: ${errors.map(formatIssue).join(" | ")}`).toBeDefined();
  expect(match?.message).toMatch(text);
}

let phaseCounter = 0;
const phase = (over: Partial<Phase> = {}): Phase => ({
  id: `fx${++phaseCounter}`,
  duration: 1,
  hold: 0,
  positions: {},
  annotations: [],
  ...over,
});

describe("valid documents", () => {
  it("accepts the empty board and the rich fixture without warnings", () => {
    for (const doc of [createBoard(), richBoard()]) {
      const result = validateBoard(doc);
      expect(result).toEqual({ ok: true, doc, warnings: [] });
    }
  });

  it("round-trips through JSON unchanged", () => {
    const doc = richBoard();
    const back = assertBoard(JSON.parse(JSON.stringify(doc)));
    expect(back).toEqual(doc);
    expect(JSON.stringify(back)).toBe(JSON.stringify(doc));
  });

  it("normalises key order to the schema order, then is stable", () => {
    const { meta, ...rest } = richBoard();
    const shuffled = { meta, ...rest };
    const once = JSON.stringify(assertBoard(shuffled));
    expect(Object.keys(JSON.parse(once))[0]).toBe("schema");
    expect(JSON.stringify(assertBoard(JSON.parse(once)))).toBe(once);
  });

  it("accepts the limits exactly", () => {
    const doc = createBoard();
    doc.entities = Array.from({ length: LIMITS.maxEntities }, (_, i) => ({ id: `c${i}`, kind: "cone" as const }));
    doc.phases = Array.from({ length: LIMITS.maxPhases }, (_, i) =>
      phase({ id: `f${i}`, duration: i === 0 ? 0 : 5, hold: 300 / 40 - (i === 0 ? 0 : 5) }),
    );
    doc.phases[0]!.annotations = Array.from({ length: LIMITS.maxAnnotationsPerPhase }, (_, i) => ({
      id: `t${i}`,
      type: "text" as const,
      at: { x: 1, y: 1 },
      text: "x",
      size: "s" as const,
    }));
    expect(totalDuration(doc)).toBeCloseTo(300);
    expect(validateBoard(doc).ok).toBe(true);
  });

  it("accepts positions up to 5 m outside the lines", () => {
    const doc = richBoard();
    doc.phases[0]!.positions.a1 = { x: -5, y: 73 };
    doc.phases[0]!.positions.a4 = { x: 110, y: -5 };
    expect(validateBoard(doc).ok).toBe(true);
  });
});

describe("schema errors name the wrong field in Italian", () => {
  it("missing required field", () => {
    const doc = loose();
    delete doc.title;
    expectError(doc, "title", "campo obbligatorio mancante");
  });

  it("wrong type", () => {
    const doc = loose();
    doc.phases[1].positions.a4.x = "18";
    expectError(doc, "phases[1].positions.a4.x", "atteso un numero, trovato un testo");
  });

  it("non-finite numbers", () => {
    // JSON cannot carry them, but an object built in memory can.
    const inf = loose();
    inf.pitch.w = Infinity;
    expectError(inf, "pitch.w", "deve essere un numero finito");
    const nan = loose();
    nan.phases[0].positions.a1.y = Number.NaN;
    expectError(nan, "phases[0].positions.a1.y", "deve essere un numero finito");
  });

  it("wrong schema version literal", () => {
    expectError({ ...loose(), schema: "board/2" }, "schema", 'atteso "board/1"');
  });

  it("enum out of range", () => {
    const doc = loose();
    doc.pitch.kind = "mini";
    expectError(doc, "pitch.kind", 'uno tra "full", "half", "box", "rect"');
  });

  it("unknown field", () => {
    const doc = loose();
    doc.entities[0].colour = "#fff";
    expectError(doc, "entities[0]", 'campo non previsto: "colour"');
  });

  it("invalid colour", () => {
    const doc = loose();
    doc.teams[1].text = "white";
    expectError(doc, "teams[1].text", "colore non valido");
  });

  it("invalid date", () => {
    const doc = loose();
    doc.meta.updatedAt = "18/11/2026";
    expectError(doc, "meta.updatedAt", "ISO 8601");
  });

  it("unknown entity kind", () => {
    const doc = loose();
    doc.entities[6].kind = "flag";
    expectError(doc, "entities[6].kind", "valore non ammesso");
  });

  it("unknown annotation type", () => {
    const doc = loose();
    doc.phases[0].annotations[0].type = "circle";
    expectError(doc, "phases[0].annotations[0].type", '"type" non valido: atteso uno tra "arrow"');
  });

  it("invalid anchor", () => {
    const doc = loose();
    doc.phases[1].annotations[0].to = { x: 3 };
    expectError(doc, "phases[1].annotations[0].to", "ancora non valida");
  });

  it("negative duration and hold", () => {
    const doc = loose();
    doc.phases[1].duration = -1;
    doc.phases[2].hold = -0.1;
    expectError(doc, "phases[1].duration", "deve essere almeno 0");
    expectError(doc, "phases[2].hold", "deve essere almeno 0");
  });

  it("motion and reveal outside 0–1", () => {
    const doc = loose();
    doc.phases[1].motion.b9.end = 1.5;
    doc.phases[1].annotations[1].reveal.at = -0.1;
    expectError(doc, "phases[1].motion.b9.end", "deve essere al massimo 1");
    expectError(doc, "phases[1].annotations[1].reveal.at", "deve essere almeno 0");
  });

  it("non-positive pitch size", () => {
    const doc = loose();
    doc.pitch.h = 0;
    expectError(doc, "pitch.h", "maggiore di 0");
  });

  it("zero phases", () => {
    expectError({ ...loose(), phases: [] }, "phases", "serve almeno una fase");
  });

  it("not an object at all", () => {
    expectError("lavagna", "", "atteso un oggetto, trovato un testo");
  });

  it("collects several errors at once", () => {
    const doc = loose();
    delete doc.id;
    doc.settings.playerSize = "xl";
    expect(errorsOf(doc).map((e) => e.path)).toEqual(expect.arrayContaining(["id", "settings.playerSize"]));
  });
});

describe("limits (§4.5)", () => {
  it("more than 60 entities", () => {
    const doc = loose(createBoard());
    doc.entities = Array.from({ length: 61 }, (_, i) => ({ id: `c${i}`, kind: "cone" }));
    expectError(doc, "entities", "troppe entità: al massimo 60");
  });

  it("more than 40 phases", () => {
    const doc = loose(createBoard());
    doc.phases = Array.from({ length: 41 }, (_, i) => phase({ id: `f${i}`, duration: 0, hold: 0 }));
    expectError(doc, "phases", "troppe fasi: al massimo 40");
  });

  it("more than 80 annotations in a phase", () => {
    const doc = loose(createBoard());
    doc.phases[0].annotations = Array.from({ length: 81 }, (_, i) => ({
      id: `t${i}`,
      type: "text",
      at: { x: 1, y: 1 },
      text: "x",
      size: "s",
    }));
    expectError(doc, "phases[0].annotations", "troppe annotazioni nella fase: al massimo 80");
  });

  it("total duration over 5 minutes", () => {
    const doc = createBoard();
    doc.phases.push(phase({ id: "f2", duration: 200, hold: 100 }));
    expectError(doc, "phases", /durata totale 300\.6 s: il massimo è 5 minuti/);
  });

  it("the duration of phase 0 does not count (and gets a warning)", () => {
    const doc = createBoard();
    doc.phases[0]!.duration = 1000;
    const result = validateBoard(doc);
    expect(result.ok).toBe(true);
    expect(result.warnings).toEqual([{ path: "phases[0].duration", message: expect.stringContaining("ignorata") }]);
  });

  it("document over 512 KB", () => {
    const doc = createBoard();
    doc.title = "x".repeat(LIMITS.maxDocumentBytes);
    expect(documentBytes(doc)).toBeGreaterThan(LIMITS.maxDocumentBytes);
    expectError(doc, "", /documento troppo grande: \d+ KB, il massimo è 512 KB/);
  });

  it("counts the size in UTF-8 bytes, not characters", () => {
    expect(documentBytes("è")).toBe(4); // quotes + 2 bytes
    expect(documentBytes("⚽")).toBe(5);
    expect(documentBytes("🥅")).toBe(6);
  });

  it("rejects documents that cannot be serialised", () => {
    const doc: Loose = loose();
    doc.self = doc;
    expectError(doc, "", "non si può convertire in JSON");
  });
});

describe("coherence beyond the schema", () => {
  it("duplicate entity ids", () => {
    const doc = richBoard();
    doc.entities.push({ id: "a4", kind: "cone" });
    expectError(doc, "entities[8].id", 'id "a4" duplicato (già usato in entities[1])');
  });

  it("duplicate phase and annotation ids", () => {
    const doc = richBoard();
    doc.phases[1]!.id = "f1";
    doc.phases[2]!.annotations[1]!.id = "z1";
    expectError(doc, "phases[1].id", 'id "f1" duplicato');
    expectError(doc, "phases[2].annotations[1].id", 'id "z1" duplicato');
  });

  it("duplicate or missing teams", () => {
    const doc = richBoard();
    doc.teams[2] = { ...doc.teams[0]! };
    expectError(doc, "teams[2].id", 'id "A" duplicato');

    const noB = richBoard();
    noB.teams = noB.teams.filter((t) => t.id !== "B");
    expectError(noB, "teams", 'manca la squadra "B"');
  });

  it("position of a missing entity", () => {
    const doc = richBoard();
    doc.phases[1]!.positions.x9 = { x: 1, y: 1 };
    expectError(doc, "phases[1].positions.x9", 'entità "x9" inesistente');
  });

  it("position more than 5 m outside the pitch", () => {
    const doc = richBoard();
    doc.phases[2]!.positions.a4 = { x: 110.5, y: -5.1 };
    expectError(doc, "phases[2].positions.a4.x", "fuori dal campo: ammesso tra -5 e 110");
    expectError(doc, "phases[2].positions.a4.y", "fuori dal campo: ammesso tra -5 e 73");
  });

  it("enter and exit of missing entities", () => {
    const doc = richBoard();
    doc.phases[2]!.enter = ["n1", "ghost"];
    doc.phases[2]!.exit = ["nobody"];
    expectError(doc, "phases[2].enter[1]", 'entità "ghost" inesistente');
    expectError(doc, "phases[2].exit[0]", 'entità "nobody" inesistente');
  });

  it("the same entity entering and leaving, or listed twice", () => {
    const doc = richBoard();
    doc.phases[2]!.exit = ["c1", "n1", "c1"];
    expectError(doc, "phases[2].enter[0]", 'l\'entità "n1" entra ed esce nella stessa fase');
    expectError(doc, "phases[2].exit[2]", 'entità "c1" ripetuta');
  });

  it("motion of a missing entity, start not before end", () => {
    const doc = richBoard();
    doc.phases[1]!.motion = { ghost: {}, b9: { start: 0.8, end: 0.8 }, a4: { start: 0.5, end: 0.2 } };
    expectError(doc, "phases[1].motion.ghost", 'entità "ghost" inesistente');
    expectError(doc, "phases[1].motion.b9", '"start" (0.8) deve essere minore di "end" (0.8)');
    expectError(doc, "phases[1].motion.a4", '"start" (0.5)');
  });

  it("anchors on missing entities", () => {
    const doc = richBoard();
    doc.phases[1]!.annotations[0] = {
      id: "p1",
      type: "arrow",
      style: "pass",
      from: { entity: "zz" },
      to: { x: 1, y: 1 },
    };
    doc.phases[2]!.annotations[0] = {
      id: "z1",
      type: "zone",
      shape: "ellipse",
      points: [{ x: 1, y: 1 }, { entity: "yy" }],
      fill: "#000",
      opacity: 1,
    };
    doc.phases[2]!.annotations[2] = {
      id: "l1",
      type: "line",
      points: [{ entity: "a4" }, { entity: "ww" }],
      style: "solid",
    };
    doc.phases[0]!.annotations[0] = { id: "t1", type: "text", at: { entity: "vv", dy: -1 }, text: "?", size: "m" };
    doc.phases[2]!.annotations[3] = { id: "s1", type: "spotlight", target: "uu" };
    expectError(doc, "phases[1].annotations[0].from.entity", 'entità "zz" inesistente');
    expectError(doc, "phases[2].annotations[0].points[1].entity", 'entità "yy" inesistente');
    expectError(doc, "phases[2].annotations[2].points[1].entity", 'entità "ww" inesistente');
    expectError(doc, "phases[0].annotations[0].at.entity", 'entità "vv" inesistente');
    expectError(doc, "phases[2].annotations[3].target", 'entità "uu" inesistente');
  });

  it("zones and lines with the wrong number of points", () => {
    const doc = richBoard();
    const zone = doc.phases[2]!.annotations[0]!;
    if (zone.type === "zone") zone.points = zone.points.slice(0, 2);
    const rect = doc.phases[2]!.annotations[1]!;
    if (rect.type === "zone") rect.points = [{ x: 1, y: 1 }];
    const line = doc.phases[2]!.annotations[2]!;
    if (line.type === "line") line.points = [{ x: 1, y: 1 }];
    expectError(doc, "phases[2].annotations[0].points", 'zona "polygon" richiede almeno 3 punti (trovati 2)');
    expectError(doc, "phases[2].annotations[1].points", 'zona "rect" richiede esattamente 2 punti');
    expectError(doc, "phases[2].annotations[2].points", "linea richiede almeno 2 punti (trovati 1)");
  });

  it("team on an entity that is not a player or goalkeeper", () => {
    const doc = richBoard();
    doc.entities[6] = { id: "c1", kind: "cone", team: "A" };
    expectError(doc, "entities[6].team", '"team" è ammesso solo per giocatori e portieri, non per "cone"');
  });

  it("player or goalkeeper without a team", () => {
    const doc = richBoard();
    doc.entities[0] = { id: "a1", kind: "goalkeeper" };
    expectError(doc, "entities[0]", "devono avere una squadra");
  });

  it("player of a team missing from `teams`", () => {
    const doc = createBoard();
    doc.entities = [{ id: "n1", kind: "player", team: "N" }];
    expectError(doc, "entities[0].team", 'squadra "N" inesistente');
  });

  it("ball rules citing missing entities or the ball itself", () => {
    const carry = richBoard();
    carry.phases[0]!.ball = { type: "carry", owner: "ghost" };
    expectError(carry, "phases[0].ball.owner", 'entità "ghost" inesistente');

    const pass = richBoard();
    pass.phases[1]!.ball = { type: "pass", from: "ghost", to: "ball" };
    expectError(pass, "phases[1].ball.from", 'entità "ghost" inesistente');
    expectError(pass, "phases[1].ball.to", "è un pallone");
  });

  it("pass to self, pass with start not before end", () => {
    const doc = richBoard();
    doc.phases[1]!.ball = { type: "pass", from: "a4", to: "a4", start: 0.9, end: 0.3 };
    expectError(doc, "phases[1].ball.to", "passatore e ricevitore devono essere entità diverse");
    expectError(doc, "phases[1].ball", '"start" (0.9) deve essere minore di "end" (0.3)');
  });

  it("pass to a receiver who leaves in the same phase (§12)", () => {
    const doc = richBoard();
    doc.phases[1]!.exit = ["a4"];
    expectError(doc, "phases[1].ball.to", 'il ricevitore "a4" esce nella stessa fase');
  });

  it("carry and pass in the same phase (§12)", () => {
    for (const ball of [
      { type: "carry", owner: "a1", from: "a1", to: "a4" },
      { type: "pass", from: "a1", to: "a4", owner: "a1" },
    ]) {
      const doc = loose();
      doc.phases[1].ball = ball;
      expectError(doc, "phases[1].ball", "due regole nella stessa fase (conduzione e passaggio)");
      expect(errorsOf(doc).filter((e) => e.path.startsWith("phases[1].ball"))).toHaveLength(1);
    }
  });

  it("warns, without failing, above 11 players per team", () => {
    const doc = createBoard();
    doc.entities = Array.from({ length: 12 }, (_, i) => ({ id: `a${i}`, kind: "player" as const, team: "A" as const }));
    const result = validateBoard(doc);
    expect(result.ok).toBe(true);
    expect(result.warnings).toEqual([{ path: "entities", message: expect.stringContaining('"A" ha 12 giocatori') }]);
  });
});

describe("assertBoard", () => {
  it("returns a validated copy of the document", () => {
    const doc = richBoard();
    const out = assertBoard(doc);
    expect(out).toEqual(doc);
    expect(out).not.toBe(doc);
  });

  it("throws a recognisable error listing every issue", () => {
    const doc = loose();
    delete doc.title;
    doc.pitch.kind = "mini";
    try {
      assertBoard(doc);
      expect.unreachable();
    } catch (e) {
      expect(e).toBeInstanceOf(BoardValidationError);
      const err = e as BoardValidationError;
      expect(err.code).toBe("BOARD_INVALID");
      expect(err.issues).toHaveLength(2);
      expect(err.message).toContain("la lavagna non è valida: 2 errori");
      expect(err.message).toContain("title: campo obbligatorio mancante");
    }
  });
});
