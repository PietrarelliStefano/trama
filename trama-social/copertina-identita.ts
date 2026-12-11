// Cover on the app's identity 3.0 (BRAND §13): graphite, Archivo in sentence case, the Trama pitch, amber only on the key spot.
import fs from 'node:fs';
import { createCanvas, GlobalFonts } from '@napi-rs/canvas';
import { W, H, board, drawBoard, mark } from './lib.ts';

for (const f of ['ArchivoCond', 'Archivo680', 'ArchivoReg', 'ArchivoCondMed']) GlobalFonts.registerFromPath(`fonts/${f}.ttf`, f);
const T = { bg: '#111213', text: '#ECEBE6', muted: '#B2B1AB', faint: '#7C7B76', rule: '#333539', amber: '#E6AD46', A: '#7FB2F5', B: '#D9502C', ink: '#E8EEE4' };

const c = createCanvas(W, H); const x: any = c.getContext('2d');
x.fillStyle = T.bg; x.fillRect(0, 0, W, H);
const L = 64, R = W - 64;
const txt = (s: string, px: number, py: number, font: string, col: string, align: 'left' | 'right' = 'left') => { x.font = font; x.fillStyle = col; x.textAlign = align; x.fillText(s, px, py); x.textAlign = 'left'; return x.measureText(s).width; };

// header: mark, series number, the thread
mark(x, L, 282, 30);
txt('Analisi 01', R, 314, "34px 'ArchivoCondMed'", T.muted, 'right');
x.fillStyle = T.rule; x.fillRect(L, 362, R - L, 2);

// title and thesis
x.font = "92px 'Archivo680'"; let px = L;
for (const [w, col] of [['Perché la ', T.text], ['Lazio', T.A]] as const) { x.fillStyle = col; x.fillText(w, px, 476); px += x.measureText(w).width; }
txt('non perde mai', L, 576, "92px 'Archivo680'", T.text);
txt('Pressa con gli attaccanti e difende in avanti:', L, 648, "36px 'ArchivoReg'", T.muted);
txt('la linea resta oltre la metà campo.', L, 694, "36px 'ArchivoReg'", T.muted);

// board
const box = { x: 0, y: 740, w: W, h: 760 };
const A = (id: string, label: string) => ({ id, team: 'A' as const, label });
const B = (id: string, label: string, kind?: string) => ({ id, team: 'B' as const, label, ...(kind ? { kind } : {}) });
const doc: any = board(
  [B('b1', '1', 'goalkeeper'), B('b4', '4'), B('b5', '5'), B('b6', '6'), A('a9', '9'), A('a11', '11'), A('a8', '8'), A('a10', '10'), A('a6', '6'), A('a4', '4'), A('a5', '5'), A('a2', '2'), A('a3', '3'), { id: 'ball' }],
  [{ hold: 1, pos: {
      b1: { x: 101, y: 34 }, b4: { x: 95, y: 24 }, b5: { x: 95, y: 44 }, b6: { x: 87, y: 34 },
      a9: { x: 90, y: 27 }, a11: { x: 90, y: 41 }, a8: { x: 82, y: 29 }, a10: { x: 82, y: 39 }, a6: { x: 75, y: 34 },
      a4: { x: 64, y: 28 }, a5: { x: 64, y: 40 }, a2: { x: 66, y: 18 }, a3: { x: 66, y: 50 }, ball: { x: 95.6, y: 24 } },
    ball: { type: 'carry', owner: 'b4' },
    ann: [
      { id: 'z', type: 'zone', shape: 'ellipse', points: [{ x: 89, y: 18.5 }, { x: 101, y: 29.5 }], fill: T.amber, opacity: 0.18, border: T.amber },
      { id: 'p9', type: 'arrow', style: 'press', color: T.ink, from: { x: 91.2, y: 26.2 }, to: { x: 93.6, y: 24.8 } },
      { id: 'p11', type: 'arrow', style: 'press', color: T.ink, from: { x: 91.2, y: 41.8 }, to: { x: 93.6, y: 43.2 } },
      { id: 'p8', type: 'arrow', style: 'press', color: T.ink, from: { x: 83.2, y: 29.8 }, to: { x: 85.6, y: 32.6 } },
      { id: 'line', type: 'line', points: [{ x: 64, y: 13.5 }, { x: 64, y: 54.5 }], style: 'dashed', color: T.ink, width: 0.25 },
    ] }]);
doc.pitch.surface = 'trama'; doc.settings.playerSize = 'm'; doc.settings.showLabels = true;
doc.teams = [{ id: 'A', name: 'A', primary: T.A, secondary: T.A, text: '#0F1215' }, { id: 'B', name: 'B', primary: T.B, secondary: T.B, text: '#0F1215' }];
doc.phases[0].camera = { mode: 'frame', x: 46, y: 12.5, w: 60, h: 42.2 };
drawBoard(x, doc, 99, box, false);
const M = (mx: number, my: number) => [(mx - 46) * (W / 60), box.y + (my - 12.5) * (box.h / 42.2)];
// analyst notes on the pitch
const note = (s: string, mx: number, my: number, col: string) => { const [a, b] = M(mx, my); txt(s, a, b, "30px 'ArchivoCondMed'", col); };
// placed by eye on the drawn board (the frame camera adds its own offset)
txt('linea alta', 380, box.y + 50, "30px 'ArchivoCondMed'", T.ink);
txt('trappola sul centrale', 960, box.y + 42, "30px 'ArchivoCondMed'", T.amber, 'right');

// the season as one strip: 11 won, 3 drawn, none lost (composition, not order)
let sx = L;
const stat = (n: string, label: string, col: string) => { sx += txt(n, sx, 1590, "64px 'ArchivoCond'", col) + 12; sx += txt(label, sx, 1590, "30px 'ArchivoReg'", T.muted) + 40; };
stat('11', 'vinte', T.text); stat('3', 'pari', T.text); stat('0', 'perse', T.A);
txt('32 fatti · 12 subiti', R, 1590, "30px 'ArchivoReg'", T.muted, 'right');
const cell = (R - L - 13 * 6) / 14;
for (let i = 0; i < 14; i++) { const cx = L + i * (cell + 6); x.fillStyle = i < 11 ? T.text : T.faint; x.fillRect(cx, 1618, cell, 10); }
txt('Serie A · dopo 14 giornate', L, 1668, "26px 'ArchivoReg'", T.faint);
txt('@tramafootball.app', R, 1668, "26px 'ArchivoReg'", T.faint, 'right');

fs.writeFileSync('out/identita-lazio.png', c.toBuffer('image/png'));
