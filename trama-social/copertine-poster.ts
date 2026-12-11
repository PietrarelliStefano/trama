// Covers in the «Poster» cage (canvas «Trama · template dei post», C, chosen 11/12): the board enlarged edge to edge,
// graphite fading in under the text, kicker in the team colour, sentence-case title in Archivo, thesis and handle on a rule.
import fs from 'node:fs';
import { createCanvas, GlobalFonts } from '@napi-rs/canvas';
import { board, drawBoard, mark } from './lib.ts';

for (const f of ['Archivo680', 'ArchivoReg']) GlobalFonts.registerFromPath(`fonts/${f}.ttf`, f);
const T = { bg: '#111213', text: '#ECEBE6', muted: '#B2B1AB', faint: '#7C7B76', rule: '#333539', amber: '#E6AD46', A: '#7FB2F5', B: '#D9502C', N: '#F5DF6E', ink: '#E8EEE4' };
const A = (id: string) => ({ id: 'a' + id, team: 'A' as const, label: id });
const B = (id: string, kind?: string) => ({ id: 'b' + id, team: 'B' as const, label: id, ...(kind ? { kind } : {}) });
const press = (id: string, f: number[], t: number[]) => ({ id, type: 'arrow', style: 'press', color: T.ink, from: { x: f[0], y: f[1] }, to: { x: t[0], y: t[1] } });

interface Cover { file: string; w: number; h: number; doc: any; cam: { x: number; y: number; w: number }; teamA: string; header: string; kicker: string; title: string[]; thesis: string }
function render(cv: Cover) {
  const c = createCanvas(cv.w, cv.h); const x: any = c.getContext('2d');
  x.fillStyle = T.bg; x.fillRect(0, 0, cv.w, cv.h);
  // a 9:16 reel cover keeps everything inside the 3:4 crop of the grid
  const oy = cv.h > 1500 ? 240 : 0, fh = cv.h > 1500 ? 1440 : cv.h;
  // the pitch stops above the text block and fades out, so no disc ever sits behind the words
  const box = { x: 0, y: oy + 40, w: cv.w, h: fh - 470 };
  const doc = cv.doc;
  doc.pitch.surface = 'trama'; doc.settings.playerSize = 'm'; doc.settings.showLabels = true;
  doc.teams = [{ id: 'A', name: 'A', primary: cv.teamA, secondary: cv.teamA, text: '#0F1215' }, { id: 'B', name: 'B', primary: T.B, secondary: T.B, text: '#0F1215' }];
  doc.phases.forEach((p: any) => (p.camera = { mode: 'frame', x: cv.cam.x, y: cv.cam.y, w: cv.cam.w, h: (cv.cam.w * box.h) / box.w }));
  drawBoard(x, doc, 99, box, false);
  // graphite fading in under the text, and above the header
  const fy = box.y + box.h - 90;
  let g = x.createLinearGradient(0, fy, 0, fy + 120);
  g.addColorStop(0, 'rgba(17,18,19,0)'); g.addColorStop(1, T.bg); x.fillStyle = g; x.fillRect(0, fy, cv.w, 120);
  x.fillStyle = T.bg; x.fillRect(0, fy + 120, cv.w, cv.h - fy - 120);
  g = x.createLinearGradient(0, oy, 0, oy + 170); g.addColorStop(0, T.bg); g.addColorStop(1, 'rgba(17,18,19,0)'); x.fillStyle = g; x.fillRect(0, oy, cv.w, 170);
  if (oy) { x.fillStyle = T.bg; x.fillRect(0, 0, cv.w, oy); }
  // header
  mark(x, 72, oy + 60, 30);
  x.font = "22px Inter"; x.fillStyle = T.text; x.textAlign = 'right'; x.fillText(cv.header, cv.w - 72, oy + 90); x.textAlign = 'left';
  // bottom block, from the bottom up
  const bottom = oy + fh - 64;
  x.font = "22px Inter"; x.fillStyle = T.muted; x.fillText(cv.thesis, 72, bottom);
  x.fillStyle = T.faint; x.textAlign = 'right'; x.fillText('@tramafootball.app', cv.w - 72, bottom); x.textAlign = 'left';
  x.fillStyle = T.rule; x.fillRect(72, bottom - 42, cv.w - 144, 1);
  x.font = "132px 'Archivo680'"; x.fillStyle = T.text;
  const lh = 125; const lastBase = bottom - 42 - 22 - 26;
  cv.title.forEach((l, i) => x.fillText(l, 72, lastBase - (cv.title.length - 1 - i) * lh));
  x.font = "600 24px Inter"; x.fillStyle = cv.teamA; x.fillText(cv.kicker, 72, lastBase - (cv.title.length - 1) * lh - 132 - 4);
  fs.writeFileSync(`out/${cv.file}`, c.toBuffer('image/png'));
}

// Lazio: high press on the opponents' build-up, back line past halfway
const lazio = board(
  [B('1', 'goalkeeper'), B('4'), B('5'), B('6'), A('9'), A('11'), A('8'), A('10'), A('6'), A('4'), A('5'), A('2'), A('3'), { id: 'ball' }],
  [{ hold: 1, pos: {
      b1: { x: 101, y: 34 }, b4: { x: 95, y: 24 }, b5: { x: 95, y: 44 }, b6: { x: 87, y: 34 },
      a9: { x: 90, y: 27 }, a11: { x: 90, y: 41 }, a8: { x: 82, y: 29 }, a10: { x: 82, y: 39 }, a6: { x: 75, y: 34 },
      a4: { x: 64, y: 28 }, a5: { x: 64, y: 40 }, a2: { x: 66, y: 18 }, a3: { x: 66, y: 50 }, ball: { x: 95.6, y: 24 } },
    ball: { type: 'carry', owner: 'b4' },
    ann: [
      { id: 'z', type: 'zone', shape: 'ellipse', points: [{ x: 89, y: 18.5 }, { x: 101, y: 29.5 }], fill: T.amber, opacity: 0.18, border: T.amber },
      press('p9', [91.2, 26.2], [93.6, 24.8]), press('p11', [91.2, 41.8], [93.6, 43.2]), press('p8', [83.2, 29.8], [85.6, 32.6]),
      { id: 'line', type: 'line', points: [{ x: 64, y: 13.5 }, { x: 64, y: 54.5 }], style: 'dashed', color: T.ink, width: 0.25 },
    ] }]);

// Frosinone: ball lost, four on the carrier, wingers close the outlets
const frosinone = board([A('6'), A('8'), A('9'), A('10'), A('7'), A('11'), B('6'), B('8'), B('2'), { id: 'ball' }], [
  { hold: 1, pos: { b6: { x: 82, y: 34 }, a8: { x: 88, y: 28 }, a10: { x: 87.5, y: 41 }, a6: { x: 75.5, y: 30 }, a9: { x: 77.5, y: 41 }, a7: { x: 92, y: 14 }, a11: { x: 92, y: 54 },
    b8: { x: 74, y: 48 }, b2: { x: 76, y: 16 }, ball: { x: 80.6, y: 34 } }, ball: { type: 'carry', owner: 'b6' },
    ann: [
      { id: 'z', type: 'zone', shape: 'ellipse', points: [{ x: 73, y: 25 }, { x: 91, y: 44 }], fill: T.amber, opacity: 0.18, border: T.amber },
      press('q1', [86.6, 29.6], [85.4, 31.2]), press('q2', [86.2, 39.6], [85.2, 37.4]), press('q3', [77.2, 31], [79.4, 32.4]), press('q4', [78.6, 39.4], [80.2, 36.6]),
      { id: 'c1', type: 'line', points: [{ x: 92, y: 14 }, { x: 78, y: 18 }], style: 'dashed', color: T.ink, width: 0.25 },
      { id: 'c2', type: 'line', points: [{ x: 92, y: 54 }, { x: 76, y: 50 }], style: 'dashed', color: T.ink, width: 0.25 },
    ] }]);

// Manifesto: the gap between the lines, where the analyst looks first
const manifesto = board([B('2'), B('4'), B('5'), B('3'), B('7'), B('6'), B('8'), B('11'), A('10'), A('9'), A('6'), { id: 'ball' }], [
  { hold: 1, pos: { b2: { x: 88, y: 12 }, b4: { x: 89, y: 27 }, b5: { x: 89, y: 41 }, b3: { x: 88, y: 56 }, b7: { x: 74, y: 14 }, b6: { x: 74, y: 28 }, b8: { x: 74, y: 40 }, b11: { x: 74, y: 54 },
    a10: { x: 81, y: 34 }, a9: { x: 92, y: 36 }, a6: { x: 66, y: 34 }, ball: { x: 81.6, y: 34 } }, ball: { type: 'carry', owner: 'a10' },
    ann: [
      { id: 'gap', type: 'zone', shape: 'rect', points: [{ x: 76.5, y: 10 }, { x: 86.5, y: 58 }], fill: T.amber, opacity: 0.14, border: T.amber },
      { id: 'ld', type: 'connect', members: ['b2', 'b4', 'b5', 'b3'], mode: 'open', color: T.ink, width: 0.3 },
      { id: 'lm', type: 'connect', members: ['b7', 'b6', 'b8', 'b11'], mode: 'open', color: T.ink, width: 0.3 },
    ] }]);

const covers: Cover[] = [
  { file: 'poster-frosinone.png', w: 1080, h: 1350, doc: frosinone, cam: { x: 43, y: 9, w: 62 }, teamA: T.N, header: 'Analisi 01',
    kicker: "Frosinone · 6° posto, 4 gol all'Inter", title: ['In quattro', 'sul pallone.'], thesis: 'Palla persa: quattro uomini sul portatore, le ali chiudono le uscite.' },
  { file: 'poster-lazio.png', w: 1080, h: 1920, doc: lazio, cam: { x: 52, y: 12, w: 52 }, teamA: T.A, header: 'Analisi 02',
    kicker: 'Lazio · 14 giornate, nessuna sconfitta', title: ['Difende', 'in avanti.'], thesis: 'Il pressing parte dagli attaccanti, il recupero arriva sul centrale.' },
  { file: 'poster-manifesto.png', w: 1080, h: 1920, doc: manifesto, cam: { x: 33, y: 4, w: 72 }, teamA: T.A, header: 'Il metodo',
    kicker: 'Match analyst certificato FIGC', title: ['Cosa guarda', 'un analyst.'], thesis: 'Le distanze tra i reparti, chi riceve tra le linee, dove si recupera.' },
];
covers.forEach(render);
