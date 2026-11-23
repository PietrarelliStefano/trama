/**
 * A drawing guessed from the text of an exercise (TrainMind's `autoSchema`, board.js): space, players
 * («4c4+3», «coppie», «gruppi da 5», portieri), rondo in a circle, goals or small goals, cones at the corners,
 * a ball. In TrainMind's schema, to be turned into a board with `fromTrainMind`. Pure, no DOM.
 */
import type { TrainMindElement, TrainMindField, TrainMindSchema } from "./trainmind";

export interface ExerciseText {
  name?: string;
  space?: string;
  players?: string;
  description?: string;
}

const r1 = (v: number) => Math.round(v * 10) / 10;

/** «30x20» / «30 × 20,5» → the two numbers. */
function parseDims(space: string): [number, number] | null {
  const m = /(\d+(?:[.,]\d+)?)\s*[x×]\s*(\d+(?:[.,]\d+)?)/i.exec(space);
  return m ? [Number(m[1]!.replace(",", ".")), Number(m[2]!.replace(",", "."))] : null;
}

export function autoSchema(e: ExerciseText): TrainMindSchema & { auto: true } {
  const sp = (e.space ?? "").toLowerCase();
  const gi = (e.players ?? "").toLowerCase();
  const nm = (e.name ?? "").toLowerCase();
  const ds = (e.description ?? "").toLowerCase();
  let campo: TrainMindField = "rett";
  let w = 40;
  let h = 30;
  const d = parseDims(sp);
  if (d) {
    w = Math.max(d[0], d[1]);
    h = Math.min(d[0], d[1]);
    if (w >= 90) {
      campo = "intero";
      w = 105;
      h = 68;
    }
  } else if (/intero/.test(sp)) {
    campo = "intero";
    w = 105;
    h = 68;
  } else if (/met[àa]|3\/4/.test(sp)) {
    campo = "meta";
    w = 52.5;
    h = 68;
  } else if (/area|porta/.test(sp)) {
    campo = "area";
    w = 36;
    h = 44;
  }
  const el: TrainMindElement[] = [];
  const add = (k: TrainMindElement["k"], x: number, y: number) => el.push({ k, x, y } as TrainMindElement);
  let A = 0;
  let B = 0;
  let J = 0;
  let P = 0;
  const mm = /(\d+)\s*(\+\s*p\s*)?c\s*(\d+)/.exec(gi);
  if (mm) {
    A = Number(mm[1]);
    B = Number(mm[3]);
    if (mm[2]) P = 1;
    const rest = gi.slice(mm.index + mm[0].length);
    const jm = /\+\s*(\d+)/.exec(rest);
    if (jm && !/recupero/.test(rest)) J = Number(jm[1]);
    if (/recupero/.test(rest) && jm) B += Number(jm[1]);
  } else if (/coppie/.test(gi)) A = 6;
  else {
    const g = /gruppi da (\d+)/.exec(gi);
    if (g) A = Number(g[1]);
  }
  if (/portier/.test(gi)) P = 2;
  A = Math.min(A, 11);
  B = Math.min(B, 11);
  J = Math.min(J, 4);
  const pr = Math.min(1.8, Math.max(0.6, Math.max(w, h) / 55));
  const grid = (n: number, x0: number, x1: number, off: number) => {
    const out: { x: number; y: number }[] = [];
    if (!n) return out;
    const cols = Math.max(1, Math.round(Math.sqrt((n * (x1 - x0)) / h)));
    const rows = Math.ceil(n / cols);
    for (let i = 0; i < n; i++) {
      const c = i % cols;
      const r = Math.floor(i / cols);
      out.push({
        x: r1(x0 + (x1 - x0) * (cols === 1 ? 0.5 : c / (cols - 1)) + (r % 2 ? off : 0)),
        y: r1((h * (r + 1)) / (rows + 1)),
      });
    }
    return out;
  };
  if (/rondo/.test(nm) && A) {
    const R = Math.min(w, h) * 0.42;
    for (let i = 0; i < A; i++) {
      const a = (2 * Math.PI * i) / A - Math.PI / 2;
      add("A", r1(w / 2 + R * Math.cos(a)), r1(h / 2 + R * Math.sin(a)));
    }
    for (let i = 0; i < B; i++) add("B", r1(w / 2 + (i - (B - 1) / 2) * pr * 2.2), r1(h / 2));
  } else {
    for (const p of grid(A, w * 0.12, w * 0.44, w * 0.04)) add("A", p.x, p.y);
    for (const p of grid(B, w * 0.56, w * 0.88, -w * 0.04)) add("B", p.x, p.y);
  }
  const jolly: [number, number][] = [
    [w / 2, 0.6],
    [w / 2, h - 0.6],
    [0.6, h / 2],
    [w - 0.6, h / 2],
  ];
  for (const [x, y] of jolly.slice(0, J)) add("J", r1(x), r1(y));
  const all = `${gi} ${nm} ${ds}`;
  const small = /porticin|porte piccole|porticine/.test(all);
  const goals = P > 0 || /porte|porta|portier/.test(all);
  if (campo === "meta" || campo === "area") {
    if (goals || campo === "area") {
      add("porta", w, h / 2);
      if (P || campo === "area") add("P", r1(w - 1.2), h / 2);
    }
  } else if (small) {
    add("porticina", 0, h / 2);
    add("porticina", w, h / 2);
  } else if (goals) {
    add("porta", 0, h / 2);
    add("porta", w, h / 2);
    if (P) {
      add("P", 1.2, h / 2);
      if (P > 1) add("P", r1(w - 1.2), h / 2);
    }
  }
  if (campo === "rett")
    for (const [x, y] of [
      [0, 0],
      [w, 0],
      [0, h],
      [w, h],
    ] as const)
      add("cono", x, y);
  const a0 = el.find((x) => x.k === "A");
  if (a0) add("palla", r1(a0.x + pr * 1.3), r1(a0.y + pr * 0.6));
  return { campo, w, h, el, auto: true };
}
