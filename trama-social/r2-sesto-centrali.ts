// R2 «Così no / così sì»: il 6 che si abbassa tra i centrali contro una punta sola. 9:16, senza voce.
// Parte già in movimento; camera che si avvicina alla zona che conta; rosso per il problema, ambra per la soluzione.
import fs from 'node:fs';
import { createCanvas } from '@napi-rs/canvas';
import { W, H, C, Segment, board, docLen, startOf, drawBoard, text, mark, tag, fadeIn, render } from './lib.ts';

const WIDE = { x: 0, y: 0, w: 54, h: 68 };
const TIGHT = { x: 3, y: 10, w: 38, h: 48 };
const RED = C.no, AMBER = C.amber;

const ents = [
  { id: 'a1', team: 'A' as const, label: '1', kind: 'goalkeeper' }, { id: 'a4', team: 'A' as const, label: '4' }, { id: 'a5', team: 'A' as const, label: '5' },
  { id: 'a6', team: 'A' as const, label: '6' }, { id: 'a2', team: 'A' as const, label: '2' }, { id: 'a3', team: 'A' as const, label: '3' },
  { id: 'a8', team: 'A' as const, label: '8' }, { id: 'a10', team: 'A' as const, label: '10' },
  { id: 'b9', team: 'B' as const, label: '9' }, { id: 'b10', team: 'B' as const, label: '10' }, { id: 'b8', team: 'B' as const, label: '8' },
  { id: 'b7', team: 'B' as const, label: '7' }, { id: 'ball' },
];
const base = {
  a1: { x: 4, y: 34 }, a4: { x: 13, y: 26 }, a5: { x: 13, y: 42 }, a6: { x: 26, y: 31 }, a2: { x: 21, y: 8 }, a3: { x: 21, y: 60 },
  a8: { x: 36, y: 24 }, a10: { x: 37, y: 45 }, b9: { x: 18, y: 37 }, b10: { x: 33, y: 29 }, b8: { x: 33, y: 40 }, b7: { x: 34, y: 12 },
  ball: { x: 14, y: 26 },
};

// COSÌ NO: in movimento dal fotogramma 0; il 6 scende, i centrali si aprono, in mezzo si apre il buco.
const no = board(ents, [
  { hold: 0, pos: base, ball: { type: 'carry', owner: 'a4' } },
  { dur: 1.3, hold: 0.5, pos: { a6: { x: 10, y: 34 }, a4: { x: 12, y: 16 }, a5: { x: 12, y: 52 }, b10: { x: 28, y: 30 }, b8: { x: 28, y: 39 } }, ball: { type: 'carry', owner: 'a4' },
    ann: [{ id: 'hole', type: 'zone', shape: 'ellipse', points: [{ x: 18, y: 26 }, { x: 34, y: 42 }], fill: RED, opacity: 0.22, border: RED, reveal: { at: 0.6, fade: 0.4 } }] },
  { dur: 1.1, hold: 0.3, pos: { a2: { x: 20, y: 6 }, b7: { x: 24, y: 9 } }, ball: { type: 'pass', from: 'a4', to: 'a2' },
    ann: [{ id: 'hole', type: 'zone', shape: 'ellipse', points: [{ x: 18, y: 26 }, { x: 34, y: 42 }], fill: RED, opacity: 0.22, border: RED, reveal: { at: 0, fade: 0 } },
      { id: 'pr', type: 'arrow', style: 'press', from: { x: 34, y: 12 }, to: { x: 24, y: 9 }, reveal: { at: 0.2, fade: 0.4, mode: 'draw' } }] },
  { dur: 0.6, hold: 1.4, pos: { b7: { x: 21.5, y: 7.5 } }, ball: { type: 'carry', owner: 'a2' },
    ann: [{ id: 'hole', type: 'zone', shape: 'ellipse', points: [{ x: 18, y: 26 }, { x: 34, y: 42 }], fill: RED, opacity: 0.22, border: RED, reveal: { at: 0, fade: 0 } },
      { id: 'pr', type: 'arrow', style: 'press', from: { x: 34, y: 12 }, to: { x: 24, y: 9 }, reveal: { at: 0, fade: 0, mode: 'draw' } }] },
]);
no.settings.playerSize = 'l'; no.settings.showTrails = true;
no.phases.forEach((p: any, i: number) => { p.camera = { mode: 'frame', ...(i < 2 ? TIGHT : WIDE) }; });

// COSÌ SÌ: il 6 resta davanti, riceve tra le linee e gira; i centrali bastano contro la punta.
const si = board(ents, [
  { hold: 0.5, pos: { ...base, b10: { x: 31, y: 25 }, b8: { x: 31, y: 44 } }, ball: { type: 'carry', owner: 'a4' },
    ann: [{ id: 'twoone', type: 'zone', shape: 'ellipse', points: [{ x: 9, y: 22 }, { x: 24, y: 46 }], fill: AMBER, opacity: 0.12, border: AMBER, reveal: { at: 0, fade: 0.4 } }] },
  { dur: 0.9, hold: 0.25, pos: { a6: { x: 24, y: 33 } }, ball: { type: 'pass', from: 'a4', to: 'a6' },
    ann: [{ id: 's6', type: 'spotlight', target: 'a6', style: 'focus', reveal: { at: 0.4, fade: 0.3 } }] },
  { dur: 1.0, hold: 0.2, pos: { a6: { x: 28, y: 35 }, b9: { x: 22, y: 33 } }, ball: { type: 'carry', owner: 'a6' },
    ann: [{ id: 's6', type: 'spotlight', target: 'a6', style: 'focus', reveal: { at: 0, fade: 0 } }] },
  { dur: 1.0, hold: 1.8, pos: { a10: { x: 41, y: 46 } }, ball: { type: 'pass', from: 'a6', to: 'a10' },
    ann: [{ id: 'p10', type: 'arrow', style: 'pass', from: { x: 28, y: 35 }, to: { x: 41, y: 46 }, reveal: { at: 0, fade: 0.5, mode: 'draw' } }] },
]);
si.settings.playerSize = 'l'; si.settings.showTrails = true;
si.phases.forEach((p: any, i: number) => { p.camera = { mode: 'frame', ...(i === 0 ? TIGHT : WIDE) }; });

const BOX = { x: 0, y: 470, w: W, h: 1080 };
const HOOK = 'Il tuo 6 si abbassa tra i centrali? Stai regalando il centrocampo.';
const Ln = docLen(no) + 0.2, Ls = docLen(si) + 0.3;

const top = (ctx: any) => {
  ctx.save(); ctx.font = "600 30px Inter"; ctx.fillStyle = C.muted; ctx.fillText('Così no / così sì', 60, 150); ctx.restore();
};
const segNo: Segment = { dur: Ln, draw: (ctx, t) => {
  top(ctx);
  text(ctx, HOOK, 60, 250, "700 74px Archivo", C.text, 960, 1.06, Math.min(1, 0.55 + t * 4));
  drawBoard(ctx, no, t, BOX);
  tag(ctx, 'COSÌ NO', RED, 60, BOX.y + 28, fadeIn(t, 0.5, 0.25));
  text(ctx, 'In mezzo non c’è più nessuno: l’uscita va per forza fuori, e lì ti pressano.', 60, BOX.y + BOX.h + 90, "600 44px Inter", C.soft, 960, 1.3, fadeIn(t, startOf(no, 2)));
} };
const segSi: Segment = { dur: Ls, draw: (ctx, t) => {
  top(ctx);
  text(ctx, 'Contro una punta sola i centrali sono già 2 contro 1.', 60, 250, "700 74px Archivo", C.text, 960, 1.06, fadeIn(t, 0, 0.3));
  drawBoard(ctx, si, t, BOX);
  tag(ctx, 'COSÌ SÌ', C.yes, 60, BOX.y + 28, fadeIn(t, 0.1, 0.25));
  text(ctx, 'Il 6 resta davanti, riceve tra le linee e gira.', 60, BOX.y + BOX.h + 90, "600 44px Inter", C.soft, 960, 1.3, fadeIn(t, startOf(si, 1) + 0.3));
} };
const end: Segment = { dur: 2.6, draw: (ctx, t) => {
  text(ctx, 'Salvala per martedì.', 60, 820, "700 96px Archivo", C.text, 960, 1.05, fadeIn(t, 0));
  text(ctx, 'Questa lavagna l’ho fatta in Trama Board in due minuti.', 60, 960, "600 46px Inter", C.soft, 900, 1.3, fadeIn(t, 0.2));
  text(ctx, '@tramafootball.app', 60, 1180, "600 40px Inter", C.muted, 960, 1.3, fadeIn(t, 0.35));
  mark(ctx, 60, 1240, 40, fadeIn(t, 0.25));
} };

const ev: { t: number; s: string }[] = [
  { t: startOf(no, 2), s: 'kick' },
  { t: Ln - 0.3, s: 'whoosh' },
  { t: Ln + startOf(si, 1), s: 'kick' }, { t: Ln + startOf(si, 3), s: 'kick' },
  { t: Ln + Ls - 0.3, s: 'whoosh' },
];
fs.mkdirSync('out', { recursive: true });
const { total, stills } = await render([segNo, segSi, end], 'out/r2-video.mp4', [0.4, 1.8, Ln - 0.5, Ln + 2.5, Ln + Ls - 0.4, Ln + Ls + 1.5]);
fs.writeFileSync('out/events-r2.json', JSON.stringify({ total, ev }));
Object.entries(stills).forEach(([k, b]) => fs.writeFileSync(`out/r2-peek-${parseFloat(k).toFixed(1)}.png`, b));

// copertina 9:16 (la griglia la ritaglia a 4:5 al centro): titolo + lavagna sul buco
const c = createCanvas(W, H); const x: any = c.getContext('2d'); x.fillStyle = C.bg; x.fillRect(0, 0, W, H);
text(x, HOOK, 60, 420, "700 88px Archivo", C.text, 960, 1.04);
drawBoard(x, no, startOf(no, 2), { x: 0, y: 760, w: W, h: 900 }); tag(x, 'COSÌ NO', RED, 60, 788, 1);
mark(x, 880, 160, 28);
fs.writeFileSync('out/r2-copertina.png', c.toBuffer('image/png'));
console.log('total', total.toFixed(2));
