// Copertine semplici: titolo sulla sua fascia, sotto pochi elementi grandi in una zona di campo senza linee.
// Stessa inquadratura per tutte (fascia tra la metà campo e l'area, solo strisce del prato).
import fs from 'node:fs';
import { createCanvas } from '@napi-rs/canvas';
import { W, H, C, board, drawBoard, mark } from './lib.ts';

function chip(ctx: any, s: string, color: string, x: number, y: number) {
  ctx.save(); ctx.font = "800 40px 'Barlow Condensed'"; const w = ctx.measureText(s.toUpperCase()).width + 38;
  ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w - 12, y + 52); ctx.lineTo(x, y + 52); ctx.fill();
  ctx.fillStyle = '#0F1215'; ctx.fillText(s.toUpperCase(), x + 17, y + 41); ctx.restore();
}
function title(ctx: any, words: string, hi: string, y: number, size: number) {
  ctx.save(); ctx.font = `800 ${size}px 'Barlow Condensed Italic'`;
  const lines: string[] = []; let cur = '';
  for (const w of words.toUpperCase().split(' ')) { const t = cur ? cur + ' ' + w : w; if (ctx.measureText(t).width > 960 && cur) { lines.push(cur); cur = w; } else cur = t; }
  lines.push(cur);
  const HI = hi.toUpperCase().split(' ').filter(Boolean);
  lines.forEach((ln, i) => { let px = 60; for (const w of ln.split(' ')) { ctx.fillStyle = HI.includes(w.replace(/[?.!,:'’]/g, '')) ? C.amber : '#FFFFFF'; ctx.fillText(w, px, y + i * size * 0.92); px += ctx.measureText(w + ' ').width; } });
  ctx.restore();
}
function scene(ents: any[], pos: any, ann: any[], colors: [string, string, string, string], box: { w: number; h: number }, owner?: string) {
  const doc: any = board(ents, [{ hold: 1, pos, ann, ...(owner ? { ball: { type: 'carry', owner } } : {}) }]);
  doc.pitch.surface = 'stripes'; doc.pitch.marks = 'none'; doc.settings.playerSize = 'l'; doc.settings.showLabels = true;
  doc.teams = [{ id: 'A', name: 'A', primary: colors[0], secondary: colors[0], text: colors[1] }, { id: 'B', name: 'B', primary: colors[2], secondary: colors[2], text: colors[3] }];
  const h = 30, w = h * (box.h / box.w); // only stripes in view: between the centre circle and the D of the box
  doc.phases[0].camera = { mode: 'frame', x: 72.5 - w / 2, y: 34 - h / 2, w, h };
  return doc;
}
const LAZIO: [string, string, string, string] = ['#8FD3F4', '#0B2239', '#E04A3F', '#FFFFFF'];
const BASE: [string, string, string, string] = ['#3F7FE0', '#FFFFFF', '#E04A3F', '#FFFFFF'];
const FRO: [string, string, string, string] = ['#F2D23C', '#0B2239', '#3F7FE0', '#FFFFFF'];
const press = (id: string, from: any, to: any) => ({ id, type: 'arrow', style: 'press', from, to });
const ring = (fill: string) => ({ id: 'ring', type: 'zone', shape: 'ellipse', points: [{ x: 68, y: 30 }, { x: 76, y: 38 }], fill, opacity: 0.25, border: fill });

// 1) Lazio: in due sul portatore, subito
const lazio = (box: any) => scene(
  [{ id: 'b6', team: 'B', label: '6' }, { id: 'a8', team: 'A', label: '8' }, { id: 'a9', team: 'A', label: '9' }],
  { b6: { x: 72, y: 34 }, a8: { x: 79, y: 26.5 }, a9: { x: 79, y: 41.5 } },
  [ring(C.amber), press('p1', { x: 78, y: 28 }, { x: 75.6, y: 30.8 }), press('p2', { x: 78, y: 40 }, { x: 75.6, y: 37.2 })],
  LAZIO, box);
// 2) Manifesto: due linee, lo spazio in mezzo, chi lo occupa
const lineAnn = [
  { id: 'gap', type: 'zone', shape: 'rect', points: [{ x: 67.8, y: 23 }, { x: 77.2, y: 45 }], fill: C.no, opacity: 0.22, border: C.no },
];
const manifesto = (box: any) => scene(
  [...['4', '5', '3'].map((n) => ({ id: 'b' + n, team: 'B', label: n })), ...['7', '6', '8'].map((n) => ({ id: 'b' + n, team: 'B', label: n })), { id: 'a10', team: 'A', label: '10' }],
  { b4: { x: 80, y: 25 }, b5: { x: 80, y: 34 }, b3: { x: 80, y: 43 }, b7: { x: 65, y: 25 }, b6: { x: 65, y: 34 }, b8: { x: 65, y: 43 }, a10: { x: 72.5, y: 34 } },
  lineAnn, BASE, box);
// 3) Frosinone: in tre sul portatore
const frosinone = (box: any) => scene(
  [{ id: 'b6', team: 'B', label: '6' }, { id: 'a8', team: 'A', label: '8' }, { id: 'a10', team: 'A', label: '10' }, { id: 'a6', team: 'A', label: '6' }],
  { b6: { x: 72, y: 34 }, a8: { x: 79, y: 26.5 }, a10: { x: 79, y: 41.5 }, a6: { x: 63.5, y: 34 } },
  [ring(C.amber), press('p1', { x: 78, y: 28 }, { x: 75.6, y: 30.8 }), press('p2', { x: 78, y: 40 }, { x: 75.6, y: 37.2 }), press('p3', { x: 65.3, y: 34 }, { x: 67.8, y: 34 })],
  FRO, box);

// reel covers 9:16 (all content inside the 3:4 grid crop, y 240–1680)
function reelCover(file: string, series: string, words: string, hi: string, make: (b: any) => any) {
  const box = { x: 0, y: 820, w: W, h: 820 };
  const c = createCanvas(W, H); const x: any = c.getContext('2d'); x.fillStyle = C.bg; x.fillRect(0, 0, W, H);
  drawBoard(x, make(box), 99, box);
  chip(x, series, C.amber, 60, 300);
  mark(x, W - 230, 302, 36);
  title(x, words, hi, 500, 140);
  fs.writeFileSync(`out/${file}`, c.toBuffer('image/png'));
}
reelCover('copertina-reel-lazio.png', 'Come gioca', 'Perché la Lazio non perde mai?', 'Lazio', lazio);
reelCover('copertina-reel-manifesto.png', 'Match analyst FIGC', 'Cosa guarda un match analyst?', 'match analyst', manifesto);

// carousel cover 4:5
{
  const HS = 1350, box = { x: 0, y: 560, w: W, h: 680 };
  const c = createCanvas(W, HS); const x: any = c.getContext('2d'); x.fillStyle = C.bg; x.fillRect(0, 0, W, HS);
  drawBoard(x, frosinone(box), 99, box);
  chip(x, 'Il segreto', C.amber, 60, 60);
  mark(x, W - 230, 62, 36);
  title(x, "4 gol all'Inter: il segreto del Frosinone", 'Frosinone', 230, 120);
  x.save(); x.font = "800 34px 'Barlow Condensed'"; x.fillStyle = '#FFFFFF'; x.fillText('SCORRI', W - 160, HS - 46); x.restore();
  fs.writeFileSync('out/frosinone-1.png', c.toBuffer('image/png'));
}
console.log('ok');
