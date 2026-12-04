// Reel di recupero «Le prime 3 caselle» (4/12): intro + caselle 01–03 con voce + chiusura.
// Ogni casella dura quanto la sua voce: le fasi della lavagna sono allineate alle pause del parlato.
import fs from 'node:fs';
import { execSync } from 'node:child_process';
import { createCanvas } from '@napi-rs/canvas';
import { W, H, C, Segment, board, docLen, startOf, drawBoard, text, mark, tag, fadeIn, render } from './lib.ts';

const CAM = { x: 2, y: 0, w: 50, h: 68 };
const VO_AT = 0.3; // voice starts 0.3 s into each casella
const dur = (f: string) => parseFloat(execSync(`ffprobe -v error -show_entries format=duration -of csv=p=0 ${f}`).toString());
const v1 = dur('voci/casella-01.mp3'), v2 = dur('voci/casella-02.mp3'), v3 = dur('voci/casella-03.mp3');
const L1 = VO_AT + v1 + 0.7, L2 = VO_AT + v2 + 0.7, L3 = VO_AT + v3 + 0.7;

// 01 · terzo uomo. Voce: domanda 0–3.3 s, spiegazione da 3.96 s, giocata del terzo uomo da 8.4 s.
const d1 = board(
  [{ id: 'a4', team: 'A', label: '4' }, { id: 'a6', team: 'A', label: '6' }, { id: 'a8', team: 'A', label: '8' },
   { id: 'b9', team: 'B', label: '9' }, { id: 'b10', team: 'B', label: '10' }, { id: 'b8', team: 'B', label: '8' }, { id: 'ball' }],
  [
    { hold: 4.2, pos: { a4: { x: 14, y: 30 }, a6: { x: 27, y: 34 }, a8: { x: 21, y: 49 }, b9: { x: 20, y: 25 }, b10: { x: 31, y: 34 }, b8: { x: 35, y: 46 }, ball: { x: 15, y: 30 } }, ball: { type: 'carry', owner: 'a4' },
      ann: [{ id: 'm6', type: 'spotlight', target: 'b10', style: 'focus', reveal: { at: 0.25, fade: 0.4 } }] },
    { dur: 1.0, hold: 0.5, pos: { a8: { x: 29, y: 46 }, b10: { x: 29.6, y: 34 }, b9: { x: 17, y: 28 } }, ball: { type: 'pass', from: 'a4', to: 'a6' },
      ann: [{ id: 'r8', type: 'arrow', style: 'run', from: { x: 21, y: 49 }, to: { x: 29, y: 46 }, reveal: { at: 0, fade: 0.4, mode: 'draw' } }] },
    { dur: 0.9, hold: 2.1, pos: { a8: { x: 31, y: 45 } }, ball: { type: 'pass', from: 'a6', to: 'a8' } },
    { dur: 1.5, hold: L1 - 8.7 - 1.5, pos: { a8: { x: 42, y: 43 }, b8: { x: 39, y: 36 } }, ball: { type: 'carry', owner: 'a8' },
      ann: [{ id: 's8', type: 'spotlight', target: 'a8', style: 'focus' }] },
  ], CAM);

// 02 · cosa faresti? Voce: A da 4.5 s, B da 6.1 s, C da 7.7 s (+ VO_AT).
const ABC = [4.5, 6.12, 7.74].map((x) => x + VO_AT);
const arrow = (k: 'a' | 'b' | 'c', fade: number) => {
  const to = { a: 'a9', b: 'a1', c: 'a6' }[k], style = k === 'a' ? 'long' : 'pass';
  const at = { a: { entity: 'a9', dx: 4.5, dy: 0 }, b: { entity: 'a1', dx: 0, dy: 5 }, c: { entity: 'a6', dx: 4.5, dy: 0 } }[k];
  return [
    { id: `p${k}`, type: 'arrow', style, from: { entity: 'a4' }, to: { entity: to }, reveal: { at: 0, fade: fade || 0, mode: 'draw' } },
    { id: `t${k}`, type: 'text', at, text: k.toUpperCase(), size: 'l', reveal: { at: 0, fade: fade ? 0.3 : 0 } },
  ];
};
const d2 = board(
  [{ id: 'a1', team: 'A', label: '1', kind: 'goalkeeper' }, { id: 'a4', team: 'A', label: '4' }, { id: 'a5', team: 'A', label: '5' }, { id: 'a6', team: 'A', label: '6' },
   { id: 'a2', team: 'A', label: '2' }, { id: 'a3', team: 'A', label: '3' }, { id: 'a9', team: 'A', label: '9' },
   { id: 'b9', team: 'B', label: '9' }, { id: 'b10', team: 'B', label: '10' }, { id: 'b8', team: 'B', label: '8' }, { id: 'ball' }],
  [
    { hold: 0.9, pos: { a1: { x: 4, y: 34 }, a4: { x: 13, y: 25 }, a5: { x: 13, y: 44 }, a6: { x: 25, y: 34 }, a2: { x: 22, y: 6 }, a3: { x: 22, y: 62 }, a9: { x: 47, y: 34 },
      b9: { x: 23, y: 27 }, b10: { x: 25, y: 40 }, b8: { x: 33, y: 37 }, ball: { x: 14, y: 25 } }, ball: { type: 'carry', owner: 'a4' } },
    { dur: 1.1, hold: ABC[0]! - 2.0, pos: { b9: { x: 17.5, y: 22.5 }, b10: { x: 18, y: 30.5 } } },
    { dur: 0.4, hold: ABC[1]! - ABC[0]! - 0.4, ann: [...arrow('a', 0.5)] },
    { dur: 0.4, hold: ABC[2]! - ABC[1]! - 0.4, ann: [...arrow('a', 0), ...arrow('b', 0.5)] },
    { dur: 0.4, hold: L2 - ABC[2]! - 0.4, ann: [...arrow('a', 0), ...arrow('b', 0), ...arrow('c', 0.5)] },
  ], CAM);

// 03 · l'errore comune. Voce: domanda 0–2.4, «così no» 3.0–9.3, «così sì» da 10.0.
const base3 = { a4: { x: 12, y: 26 }, a5: { x: 12, y: 42 }, a6: { x: 27, y: 34 } };
const NO3 = 3.0 + VO_AT, SI3 = 10.0 + VO_AT;
const d3 = board(
  [{ id: 'a1', team: 'A', label: '1', kind: 'goalkeeper' }, { id: 'a4', team: 'A', label: '4' }, { id: 'a5', team: 'A', label: '5' }, { id: 'a6', team: 'A', label: '6' },
   { id: 'b9', team: 'B', label: '9' }, { id: 'b10', team: 'B', label: '10' }, { id: 'b8', team: 'B', label: '8' }, { id: 'ball' }],
  [
    { hold: NO3, pos: { a1: { x: 4, y: 34 }, ...base3, b9: { x: 19, y: 34 }, b10: { x: 35, y: 27 }, b8: { x: 35, y: 42 }, ball: { x: 13, y: 26 } }, ball: { type: 'carry', owner: 'a4' } },
    { dur: 1.2, hold: SI3 - NO3 - 1.2 - 0.7, pos: { a6: { x: 9, y: 34 }, a4: { x: 12, y: 17 }, a5: { x: 12, y: 51 } }, ball: { type: 'carry', owner: 'a4' },
      ann: [{ id: 'hole', type: 'text', at: { x: 28, y: 34 }, text: 'qui non c’è nessuno', size: 'm', reveal: { at: 1, fade: 0.4 } }] },
    { dur: 0.6, hold: 0.1, pos: base3, ball: { type: 'carry', owner: 'a4' } },
    { dur: 1.0, hold: L3 - SI3 - 1.0, pos: { a6: { x: 24, y: 28 } }, ball: { type: 'pass', from: 'a4', to: 'a6' } },
  ], CAM);

const BOX = { x: 0, y: 560, w: W, h: 860 };
type Ev = { t: number; s: string };
type Spec = { n: number; format: string; hook: string; cap: string; capAt: number; doc: any; L: number; vo: string;
  over?: (ctx: any, t: number, y?: number) => void; sfx: (add: (t: number, s: string) => void) => void };

function smallTop(ctx: any, n: number, format: string, a: number) {
  ctx.save(); ctx.globalAlpha = a; ctx.font = "800 54px 'Barlow Condensed'"; ctx.fillStyle = C.amber; const num = `${String(n).padStart(2, '0')}/24`; ctx.fillText(num, 60, 200);
  const w = ctx.measureText(num).width; ctx.font = "600 30px Inter"; ctx.fillStyle = C.muted; ctx.fillText(`L’avvento del mister · ${format}`, 60 + w + 20, 193); ctx.restore();
  mark(ctx, 880, 160, 28, a);
}
function main(sp: Spec): Segment {
  return { dur: sp.L, draw: (ctx, t) => {
    smallTop(ctx, sp.n, sp.format, 1);
    text(ctx, sp.hook, 60, 300, "700 76px Archivo", C.text, 960, 1.08, Math.min(1, 0.6 + t * 3));
    drawBoard(ctx, sp.doc, t, BOX);
    sp.over?.(ctx, t);
    text(ctx, sp.cap, 60, BOX.y + BOX.h + 80, "600 44px Inter", C.soft, 960, 1.3, fadeIn(t, sp.capAt));
  } };
}

const specs: Spec[] = [
  { n: 1, format: 'La parola del mister', doc: d1, L: L1, vo: 'voci/casella-01.mp3', capAt: startOf(d1, 3),
    hook: 'Il mediano è marcato alle spalle? Usalo lo stesso.',
    cap: 'Il terzo uomo: riceve libero e già girato verso la porta.',
    sfx: (add) => { add(startOf(d1, 1), 'kick'); add(startOf(d1, 2), 'kick'); add(startOf(d1, 3) + 0.1, 'pop'); } },
  { n: 2, format: 'Cosa faresti?', doc: d2, L: L2, vo: 'voci/casella-02.mp3', capAt: 9.96 + VO_AT,
    hook: 'Ti pressano in due sul centrale. Dove la giochi?',
    cap: 'A, B o C? Scrivilo nei commenti. Domani la risposta.',
    sfx: (add) => { add(startOf(d2, 1), 'tick'); ABC.forEach((a) => add(a, 'pop')); } },
  { n: 3, format: 'L’errore comune', doc: d3, L: L3, vo: 'voci/casella-03.mp3', capAt: SI3 + 0.4,
    hook: 'Il tuo 6 si abbassa tra i centrali? Contro una punta sola è un errore.',
    cap: 'I centrali sono già 2 contro 1: il 6 resta davanti e dà la linea.',
    over: (ctx, t, y = BOX.y) => { const s1 = startOf(d3, 1), e1 = startOf(d3, 2), s3 = startOf(d3, 3);
      if (t >= s1 && t < e1) tag(ctx, 'COSÌ NO', C.no, 60, y + 24, fadeIn(t, s1, 0.25));
      if (t >= s3) tag(ctx, 'COSÌ SÌ', C.yes, 60, y + 24, fadeIn(t, s3, 0.25)); },
    sfx: (add) => { add(startOf(d3, 1), 'no'); add(startOf(d3, 3), 'yes'); add(startOf(d3, 3) + 0.05, 'kick'); } },
];

const intro: Segment = { dur: 2.4, draw: (ctx, t) => {
  text(ctx, 'L’avvento del mister', 60, 760, "800 120px 'Barlow Condensed'", C.amber, 960, 1, fadeIn(t, 0));
  text(ctx, '24 caselle di calcio vero, una al giorno fino a Natale. Si parte dalle prime tre.', 60, 900, "680 64px Archivo", C.text, 960, 1.1, fadeIn(t, 0.15));
  ['01', '02', '03'].forEach((s, i) => {
    const a = fadeIn(t, 0.7 + i * 0.25, 0.25); ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = C.bar; ctx.fillRect(60 + i * 200, 1180, 170, 170);
    ctx.font = "800 90px 'Barlow Condensed'"; ctx.fillStyle = C.amber; ctx.fillText(s, 60 + i * 200 + 38, 1300); ctx.restore();
  });
  mark(ctx, 60, 1450, 36, fadeIn(t, 0.2));
} };
const end: Segment = { dur: 2.6, draw: (ctx, t) => {
  text(ctx, 'Domani la casella 04', 60, 760, "800 120px 'Barlow Condensed'", C.amber, 960, 1, fadeIn(t, 0));
  text(ctx, 'Una casella al giorno fino a Natale. Salva questo reel: ti serve in settimana.', 60, 900, "680 64px Archivo", C.text, 960, 1.1, fadeIn(t, 0.1));
  text(ctx, '@tramafootball.app', 60, 1240, "600 44px Inter", C.soft, 960, 1.3, fadeIn(t, 0.3));
  mark(ctx, 60, 1300, 36, fadeIn(t, 0.2));
} };

const segs: Segment[] = [intro]; const ev: Ev[] = [];
let off = intro.dur;
ev.push({ t: 0.05, s: 'tile' }); ev.push({ t: [0.7, 0.95, 1.2][0]!, s: 'tick' }, { t: 0.95, s: 'tick' }, { t: 1.2, s: 'tick' });
ev.push({ t: off - 0.3, s: 'whoosh' });
for (const sp of specs) {
  segs.push(main(sp));
  ev.push({ t: off + VO_AT, s: `vo:${sp.vo}` });
  sp.sfx((t, s) => ev.push({ t: off + t, s }));
  off += sp.L;
  ev.push({ t: off - 0.3, s: 'whoosh' });
}
segs.push(end); ev.push({ t: off + 0.1, s: 'tile' });

fs.mkdirSync('out', { recursive: true });
const { total, stills } = await render(segs, 'out/recupero-video.mp4', [1.5, 2.4 + 6, 2.4 + L1 + 6, 2.4 + L1 + L2 + 6, 2.4 + L1 + L2 + 12.5]);
fs.writeFileSync('out/events-recupero.json', JSON.stringify({ total, ev }, null, 1));
Object.entries(stills).forEach(([k, b]) => fs.writeFileSync(`out/peek-${parseFloat(k).toFixed(1)}.png`, b));

// copertina: casella 02 al momento delle scelte, con il titolo del recupero
const c = createCanvas(W, H); const ctx: any = c.getContext('2d'); ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, H);
text(ctx, 'L’avvento del mister', 60, 210, "800 64px 'Barlow Condensed'", C.amber); mark(ctx, 880, 160, 28);
text(ctx, 'Le prime 3 caselle: terzo uomo, pressing a due, il 6 tra i centrali.', 60, 380, "700 80px Archivo", C.text, 960, 1.06);
drawBoard(ctx, d2, docLen(d2) - 0.3, { x: 0, y: 820, w: W, h: 860 });
fs.writeFileSync('out/copertina-recupero.png', c.toBuffer('image/png'));
console.log('total', total.toFixed(2), 'L', L1.toFixed(2), L2.toFixed(2), L3.toFixed(2));
