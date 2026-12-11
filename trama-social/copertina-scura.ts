// Copertina sul tema scuro dell'app: domanda, lavagna «notte» con l'idea tattica, fascia dati in basso.
import fs from 'node:fs';
import { createCanvas } from '@napi-rs/canvas';
import { W, H, C, board, drawBoard, mark } from './lib.ts';

const CELESTE = '#8FD3F4';
const c = createCanvas(W, H); const x: any = c.getContext('2d');
x.fillStyle = C.bg; x.fillRect(0, 0, W, H);

// chip + marchio
x.save(); x.font = "800 40px 'Barlow Condensed'"; const s = 'COME GIOCA'; const cw = x.measureText(s).width + 38;
x.fillStyle = C.amber; x.beginPath(); x.moveTo(60, 290); x.lineTo(60 + cw, 290); x.lineTo(48 + cw, 342); x.lineTo(60, 342); x.fill();
x.fillStyle = '#0F1215'; x.fillText(s, 77, 331); x.restore();
mark(x, W - 230, 292, 36);

// domanda
x.save(); x.font = "800 128px 'Barlow Condensed Italic'";
let px = 60; for (const w of ['PERCHÉ', 'LA', 'LAZIO']) { x.fillStyle = w === 'LAZIO' ? CELESTE : '#FFFFFF'; x.fillText(w, px, 500); px += x.measureText(w + ' ').width; }
x.fillStyle = '#FFFFFF'; x.fillText('NON PERDE MAI?', 60, 620); x.restore();

// lavagna: pressing alto della Lazio sulla costruzione avversaria, linea difensiva oltre la metà campo
const box = { x: 0, y: 690, w: W, h: 760 };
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
      { id: 'z', type: 'zone', shape: 'ellipse', points: [{ x: 89, y: 18 }, { x: 101, y: 30 }], fill: C.amber, opacity: 0.22, border: C.amber },
      { id: 'p9', type: 'arrow', style: 'press', from: { x: 91.2, y: 26.2 }, to: { x: 93.6, y: 24.8 } },
      { id: 'p11', type: 'arrow', style: 'press', from: { x: 91.2, y: 41.8 }, to: { x: 93.6, y: 43.2 } },
      { id: 'p8', type: 'arrow', style: 'press', from: { x: 83.2, y: 29.8 }, to: { x: 85.6, y: 32.6 } },
      { id: 'line', type: 'line', points: [{ x: 64, y: 14 }, { x: 64, y: 54 }], style: 'dashed', color: CELESTE, width: 0.35 },
    ] }]);
doc.pitch.surface = 'trama'; doc.settings.playerSize = 'm'; doc.settings.showLabels = true;
doc.teams = [{ id: 'A', name: 'A', primary: CELESTE, secondary: CELESTE, text: '#0B2239' }, { id: 'B', name: 'B', primary: '#E04A3F', secondary: '#E04A3F', text: '#FFFFFF' }];
doc.phases[0].camera = { mode: 'frame', x: 46, y: 12.5, w: 60, h: 42.2 };
drawBoard(x, doc, 99, box, false);
// etichetta della linea, fuori dal campo disegnato sopra la fascia
x.save(); x.font = "800 34px 'Barlow Condensed'"; x.fillStyle = CELESTE; x.fillText('LINEA ALTA', 0.0 + ((64 - 46) / 60) * W - 60, box.y + box.h + 44); x.restore();

// fascia dati
const stats: [string, string, string][] = [['11', 'VITTORIE', '#FFFFFF'], ['3', 'PAREGGI', '#FFFFFF'], ['0', 'SCONFITTE', CELESTE]];
stats.forEach(([n, l, col], i) => {
  const cx = 60 + i * 340;
  x.save(); x.font = "800 150px 'Barlow Condensed Italic'"; x.fillStyle = col; x.fillText(n, cx, 1640); const nw = x.measureText(n).width;
  x.font = "800 40px 'Barlow Condensed'"; x.fillStyle = C.muted; x.fillText(l, cx + nw + 14, 1640); x.restore();
});
fs.writeFileSync('out/scura-lazio.png', c.toBuffer('image/png'));
console.log('ok');
