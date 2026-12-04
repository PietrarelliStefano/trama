// Reel 01 · «Con quello che hai»: martedì ne ho 11. Esercitazione 6 + portiere contro 4 su metà campo, uscita contro pressione.
// Nessuna voce: il testo a schermo basta da solo (PIANO_SOCIAL v3 §5, formato A). Chiusura «Salvala per martedì».
import fs from 'node:fs';
import { createCanvas } from '@napi-rs/canvas';
import { W, H, C, Segment, board, docLen, startOf, drawBoard, text, mark, tag, fadeIn, render } from './lib.ts';

const CAM = { x: 0, y: 0, w: 52, h: 68 };
const BOX = { x: 0, y: 600, w: W, h: 860 };

// Squad: A = portiere + 6 (chi esce), B = 4 (chi pressa). Porticine a 40 m, formate da coni.
const ents = [
  { id: 'a1', team: 'A' as const, label: '1', kind: 'goalkeeper' },
  { id: 'a4', team: 'A' as const, label: '4' }, { id: 'a5', team: 'A' as const, label: '5' },
  { id: 'a2', team: 'A' as const, label: '2' }, { id: 'a3', team: 'A' as const, label: '3' },
  { id: 'a6', team: 'A' as const, label: '6' }, { id: 'a8', team: 'A' as const, label: '8' },
  { id: 'b9', team: 'B' as const, label: '9' }, { id: 'b10', team: 'B' as const, label: '10' },
  { id: 'b7', team: 'B' as const, label: '7' }, { id: 'b11', team: 'B' as const, label: '11' },
  { id: 'g1', kind: 'cone' }, { id: 'g2', kind: 'cone' }, { id: 'g3', kind: 'cone' }, { id: 'g4', kind: 'cone' },
  { id: 'ball' },
];
const start = {
  a1: { x: 3, y: 34 }, a4: { x: 11, y: 24 }, a5: { x: 11, y: 44 }, a3: { x: 20, y: 9 }, a2: { x: 20, y: 59 },
  a6: { x: 22, y: 34 }, a8: { x: 33, y: 26 },
  b9: { x: 21, y: 29 }, b10: { x: 26, y: 39 }, b7: { x: 29, y: 17 }, b11: { x: 29, y: 52 },
  g1: { x: 40, y: 15 }, g2: { x: 40, y: 23 }, g3: { x: 40, y: 45 }, g4: { x: 40, y: 53 },
  ball: { x: 4, y: 34 },
};
const gates = [
  { id: 'z1', type: 'zone', shape: 'rect', points: [{ x: 39.4, y: 15 }, { x: 40.6, y: 23 }], fill: C.amber, opacity: 0.35 },
  { id: 'z2', type: 'zone', shape: 'rect', points: [{ x: 39.4, y: 45 }, { x: 40.6, y: 53 }], fill: C.amber, opacity: 0.35 },
];

// Timing (s): each phase holds long enough to read its caption.
const doc = board(ents, [
  { hold: 2.2, pos: start, ball: { type: 'carry', owner: 'a1' }, ann: gates },
  // 1. dal portiere al centrale; il 9 esce in pressione, il 10 copre il mediano
  { dur: 1.0, hold: 0.4, pos: { b9: { x: 15, y: 26 }, b10: { x: 25, y: 30 } }, ball: { type: 'pass', from: 'a1', to: 'a4' },
    ann: [...gates, { id: 'nc', type: 'zone', shape: 'ellipse', points: [{ x: 15, y: 22 }, { x: 31, y: 44 }], fill: C.no, opacity: 0.22, border: C.no, reveal: { at: 0.4, fade: 0.4 } },
      { id: 'nt', type: 'text', at: { x: 23, y: 47 }, text: 'centro chiuso', size: 'm', reveal: { at: 0.6, fade: 0.3 } }] },
  // 2. il 7 salta sul terzino: la palla va fuori al 3
  { dur: 1.0, hold: 1.0, pos: { b7: { x: 23, y: 12 }, a8: { x: 30, y: 20 } }, ball: { type: 'pass', from: 'a4', to: 'a3' },
    ann: [...gates, { id: 'r8', type: 'arrow', style: 'run', color: C.amber, from: { x: 33, y: 26 }, to: { x: 30, y: 20 }, reveal: { at: 0, fade: 0.4, mode: 'draw' } }] },
  // 3. la mezzala riceve alle spalle del 7, libera e girata
  { dur: 0.9, hold: 1.6, pos: { b7: { x: 24, y: 13 } }, ball: { type: 'pass', from: 'a3', to: 'a8' },
    ann: [...gates, { id: 's8', type: 'spotlight', target: 'a8', style: 'focus' }] },
  // 4. conduzione dentro la porticina: punto
  { dur: 1.6, hold: 2.4, pos: { a8: { x: 44, y: 19 }, b10: { x: 30, y: 28 } }, ball: { type: 'carry', owner: 'a8' },
    ann: [...gates, { id: 'd8', type: 'arrow', style: 'dribble', color: C.amber, from: { x: 30, y: 20 }, to: { x: 44, y: 19 }, reveal: { at: 0, fade: 0.3, mode: 'draw' } },
      { id: 'pt', type: 'text', at: { x: 46, y: 26 }, text: 'punto', size: 'l', reveal: { at: 0.8, fade: 0.3 } }] },
], CAM);
// The camera closes in on the side where the ball goes: from half pitch to the left channel.
doc.phases[2].camera = { mode: 'frame', x: 4, y: 0, w: 46, h: 46 };
doc.phases[3].camera = { mode: 'frame', x: 12, y: 2, w: 38, h: 38 };
doc.phases[4].camera = { mode: 'frame', x: 14, y: 4, w: 36, h: 36 };

const L = docLen(doc) + 0.4;
const caps: { at: number; s: string }[] = [
  { at: 0, s: '6 + portiere contro 4, metà campo. Chi esce ha sempre due uomini in più.' },
  { at: startOf(doc, 2), s: 'Il pressing chiude il centro: si gioca sull’esterno.' },
  { at: startOf(doc, 3), s: 'La mezzala riceve alle spalle di chi pressa, già girata.' },
  { at: startOf(doc, 4), s: 'Si segna solo superando una porticina in conduzione.' },
];
const capAt = (t: number) => [...caps].reverse().find((c) => t >= c.at)!;

function top(ctx: any, a = 1) {
  ctx.save(); ctx.globalAlpha = a; ctx.font = "800 46px 'Barlow Condensed'"; ctx.fillStyle = C.amber; ctx.fillText('CON QUELLO CHE HAI', 60, 190); ctx.restore();
  mark(ctx, 880, 150, 28, a);
}

const main: Segment = { dur: L, draw: (ctx, t) => {
  top(ctx);
  text(ctx, 'Martedì ne ho 11. Come faccio un lavoro tattico vero?', 60, 300, "700 76px Archivo", C.text, 960, 1.08, Math.min(1, 0.7 + t * 3));
  drawBoard(ctx, doc, t, BOX);
  const c = capAt(t);
  text(ctx, c.s, 60, BOX.y + BOX.h + 90, "600 46px Inter", C.soft, 960, 1.3, fadeIn(t, c.at, 0.3));
} };

const RULES = [
  '6 + portiere contro 4, metà campo',
  'si segna in conduzione dentro una delle due porticine',
  'chi pressa recupera e tira in porta entro 6 secondi',
  'blocchi da 4 minuti, poi si cambiano i ruoli',
];
const rules: Segment = { dur: 4.6, draw: (ctx, t) => {
  top(ctx);
  tag(ctx, 'REGOLE', C.amber, 60, 300, fadeIn(t, 0, 0.25));
  RULES.forEach((r, i) => {
    const a = fadeIn(t, 0.25 + i * 0.35, 0.3);
    ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = C.amber; ctx.fillRect(60, 455 + i * 170, 10, 70); ctx.restore();
    text(ctx, r, 100, 505 + i * 170, "700 54px Archivo", C.text, 900, 1.12, a);
  });
  drawBoard(ctx, doc, 0.1, { x: 0, y: 1180, w: W, h: 560 });
} };

const end: Segment = { dur: 2.8, draw: (ctx, t) => {
  text(ctx, 'Salvala per martedì.', 60, 820, "800 120px 'Barlow Condensed'", C.amber, 960, 1, fadeIn(t, 0));
  text(ctx, 'La prossima: metà campo, un’ora, 16 giocatori.', 60, 960, "700 60px Archivo", C.text, 960, 1.12, fadeIn(t, 0.15));
  text(ctx, 'Fatto con Trama Board', 60, 1250, "600 42px Inter", C.soft, 960, 1.3, fadeIn(t, 0.3));
  text(ctx, '@tramafootball.app', 60, 1310, "600 42px Inter", C.muted, 960, 1.3, fadeIn(t, 0.35));
  mark(ctx, 60, 1380, 38, fadeIn(t, 0.2));
} };

// Sound: a kick on every pass, a tap on the focus, the two notes on the goal, whooshes between segments.
const ev: { t: number; s: string }[] = [];
[1, 2, 3].forEach((i) => ev.push({ t: startOf(doc, i), s: 'kick' }));
ev.push({ t: startOf(doc, 3) + 0.9, s: 'pop' });
ev.push({ t: startOf(doc, 4) + 1.5, s: 'yes' });
ev.push({ t: L - 0.3, s: 'whoosh' });
RULES.forEach((_, i) => ev.push({ t: L + 0.25 + i * 0.35, s: 'tick' }));
ev.push({ t: L + rules.dur - 0.3, s: 'whoosh' });
ev.push({ t: L + rules.dur + 0.1, s: 'tile' });

fs.mkdirSync('out', { recursive: true });
const { total, stills } = await render([main, rules, end], 'out/r01-video.mp4', [0.5, startOf(doc, 3) + 1, startOf(doc, 4) + 2, L + 3, L + rules.dur + 1.5]);
fs.writeFileSync('out/r01-events.json', JSON.stringify({ total, ev }, null, 1));
Object.entries(stills).forEach(([k, b]) => fs.writeFileSync(`out/r01-peek-${parseFloat(k).toFixed(1)}.png`, b));

// Cover: the moment the midfielder receives free, with the problem in one line.
const cv = createCanvas(W, H); const cx: any = cv.getContext('2d'); cx.fillStyle = C.bg; cx.fillRect(0, 0, W, H);
top(cx);
text(cx, 'Martedì ne ho 11. Come faccio un lavoro tattico vero?', 60, 340, "700 88px Archivo", C.text, 960, 1.06);
drawBoard(cx, doc, startOf(doc, 3) + 1.2, { x: 0, y: 820, w: W, h: 860 });
fs.writeFileSync('out/r01-copertina.png', cv.toBuffer('image/png'));
console.log('total', total.toFixed(2));
