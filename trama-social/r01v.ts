// Reel 01 with an Artlist voice: the board phases follow the pauses of the voice (silencedetect). Usage:
//   npx tsx r01v.ts <voice.mp3> <name> <p5> <p6> <p7> <p8> <p10>
// pN = start (s) of phrase N in the voice file: 5 «Il pressing chiude il centro», 6 «Allora si gioca fuori», 7 «La mezzala…»,
// 8 «E si segna solo così», 10 «Salvala per martedì». The voice is split before phrase 10, which plays on the end card.
import fs from 'node:fs';
import { execSync } from 'node:child_process';
import { W, C, Segment, board, startOf, drawBoard, text, mark, tag, fadeIn, render } from './lib.ts';

const [vo, name, ...ps] = process.argv.slice(2);
const [p5, p6, p7, p8, p10] = ps.map(Number) as [number, number, number, number, number];
const O = 0.3;
fs.mkdirSync('out', { recursive: true });
execSync(`ffmpeg -loglevel error -y -i ${vo} -t ${p10 - 0.15} out/${name}-voA.wav`);
execSync(`ffmpeg -loglevel error -y -ss ${p10 - 0.1} -i ${vo} out/${name}-voB.wav`);
const voB = parseFloat(execSync(`ffprobe -v error -show_entries format=duration -of csv=p=0 out/${name}-voB.wav`).toString());

const T1 = O + p5 - 0.2, T2 = O + p6, T3 = O + p7 + 0.3, T4 = O + p8 + 0.2, L = O + p10 - 0.1;
const CAM = { x: 0, y: 0, w: 52, h: 68 };
const BOX = { x: 0, y: 600, w: W, h: 860 };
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
// The four pressers start deep and step up while the voice introduces the drill: the board moves from the first frame.
const deep = { b9: { x: 30, y: 30 }, b10: { x: 34, y: 39 }, b7: { x: 36, y: 20 }, b11: { x: 36, y: 49 } };
const doc = board(ents, [
  { hold: 0.5, pos: { ...start, ...deep }, ball: { type: 'carry', owner: 'a1' }, ann: gates },
  { dur: 2.2, hold: T1 - 0.5 - 2.2, pos: { b9: start.b9, b10: start.b10, b7: start.b7, b11: start.b11 }, ball: { type: 'carry', owner: 'a1' },
    ann: [...gates, { id: 'pr', type: 'arrow', style: 'press', color: C.no, from: { x: 30, y: 30 }, to: { x: 22, y: 29.5 }, reveal: { at: 0, fade: 0.3, mode: 'draw' } }] },
  { dur: 1.0, hold: T2 - T1 - 1.0, pos: { b9: { x: 15, y: 26 }, b10: { x: 25, y: 30 } }, ball: { type: 'pass', from: 'a1', to: 'a4' },
    ann: [...gates, { id: 'nc', type: 'zone', shape: 'ellipse', points: [{ x: 15, y: 22 }, { x: 31, y: 44 }], fill: C.no, opacity: 0.22, border: C.no, reveal: { at: 0.4, fade: 0.4 } },
      { id: 'nt', type: 'text', at: { x: 23, y: 47 }, text: 'centro chiuso', size: 'm', reveal: { at: 0.6, fade: 0.3 } }] },
  { dur: 1.0, hold: T3 - T2 - 1.0, pos: { b7: { x: 23, y: 12 }, a8: { x: 30, y: 20 } }, ball: { type: 'pass', from: 'a4', to: 'a3' },
    ann: [...gates, { id: 'r8', type: 'arrow', style: 'run', color: C.amber, from: { x: 33, y: 26 }, to: { x: 30, y: 20 }, reveal: { at: 0, fade: 0.4, mode: 'draw' } }] },
  { dur: 0.9, hold: T4 - T3 - 0.9, pos: { b7: { x: 24, y: 13 } }, ball: { type: 'pass', from: 'a3', to: 'a8' },
    ann: [...gates, { id: 's8', type: 'spotlight', target: 'a8', style: 'focus' }] },
  { dur: 1.6, hold: L - T4 - 1.6, pos: { a8: { x: 44, y: 19 }, b10: { x: 30, y: 28 } }, ball: { type: 'carry', owner: 'a8' },
    ann: [...gates, { id: 'd8', type: 'arrow', style: 'dribble', color: C.amber, from: { x: 30, y: 20 }, to: { x: 44, y: 19 }, reveal: { at: 0, fade: 0.3, mode: 'draw' } },
      { id: 'pt', type: 'text', at: { x: 46, y: 26 }, text: 'punto', size: 'l', reveal: { at: 0.8, fade: 0.3 } }] },
], CAM);
doc.phases[3].camera = { mode: 'frame', x: 4, y: 0, w: 46, h: 46 };
doc.phases[4].camera = { mode: 'frame', x: 12, y: 2, w: 38, h: 38 };
doc.phases[5].camera = { mode: 'frame', x: 14, y: 4, w: 36, h: 36 };

const caps = [
  { at: 0, s: '6 + portiere contro 4, metà campo. Chi esce ha sempre due uomini in più.' },
  { at: T1, s: 'Il pressing chiude il centro: si gioca sull’esterno.' },
  { at: T3 - 0.3, s: 'La mezzala riceve alle spalle di chi pressa, già girata.' },
  { at: T4 - 0.2, s: 'Si segna solo superando una porticina in conduzione.' },
];
const capAt = (t: number) => [...caps].reverse().find((c) => t >= c.at)!;
function top(ctx: any) {
  ctx.save(); ctx.font = "800 46px 'Barlow Condensed'"; ctx.fillStyle = C.amber; ctx.fillText('CON QUELLO CHE HAI', 60, 190); ctx.restore();
  mark(ctx, 880, 150, 28);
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
const rules: Segment = { dur: 4.4, draw: (ctx, t) => {
  top(ctx);
  tag(ctx, 'REGOLE', C.amber, 60, 300, fadeIn(t, 0, 0.25));
  RULES.forEach((r, i) => {
    const a = fadeIn(t, 0.25 + i * 0.35, 0.3);
    ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = C.amber; ctx.fillRect(60, 455 + i * 170, 10, 70); ctx.restore();
    text(ctx, r, 100, 505 + i * 170, "700 54px Archivo", C.text, 900, 1.12, a);
  });
  drawBoard(ctx, doc, 0.1, { x: 0, y: 1180, w: W, h: 560 });
} };
const end: Segment = { dur: Math.max(2.8, voB + 1.2), draw: (ctx, t) => {
  text(ctx, 'Salvala per martedì.', 60, 820, "800 120px 'Barlow Condensed'", C.amber, 960, 1, fadeIn(t, 0));
  text(ctx, 'La prossima: metà campo, un’ora, 16 giocatori.', 60, 960, "700 60px Archivo", C.text, 960, 1.12, fadeIn(t, 0.15));
  text(ctx, 'Fatto con Trama Board', 60, 1250, "600 42px Inter", C.soft, 960, 1.3, fadeIn(t, 0.3));
  text(ctx, '@tramafootball.app', 60, 1310, "600 42px Inter", C.muted, 960, 1.3, fadeIn(t, 0.35));
  mark(ctx, 60, 1380, 38, fadeIn(t, 0.2));
} };

const ev: { t: number; s: string }[] = [{ t: O, s: `vo:out/${name}-voA.wav` }];
[2, 3, 4].forEach((i) => ev.push({ t: startOf(doc, i), s: 'kick' }));
ev.push({ t: 0.5, s: 'whoosh' }, { t: startOf(doc, 4) + 0.9, s: 'pop' }, { t: startOf(doc, 5) + 1.5, s: 'yes' }, { t: L - 0.3, s: 'whoosh' });
RULES.forEach((_, i) => ev.push({ t: L + 0.25 + i * 0.35, s: 'tick' }));
ev.push({ t: L + rules.dur - 0.3, s: 'whoosh' }, { t: L + rules.dur + 0.1, s: 'tile' }, { t: L + rules.dur + 0.25, s: `vo:out/${name}-voB.wav` });
const { total } = await render([main, rules, end], `out/${name}-video.mp4`);
fs.writeFileSync(`out/${name}-events.json`, JSON.stringify({ total, ev }, null, 1));
console.log(name, 'total', total.toFixed(2), 'T', [T1, T2, T3, T4, L].map((x) => x.toFixed(2)).join(' '));
