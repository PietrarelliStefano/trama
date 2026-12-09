// Copertine dei tre post di lancio (griglia di Instagram 3:4, 1080×1440): poche parole enormi + dettaglio della lavagna ingrandito.
import fs from 'node:fs';
import { createCanvas } from '@napi-rs/canvas';
import { W, C, board, drawBoard, text, mark } from './lib.ts';

const H4 = 1440;
const team = (pre: string, t: 'A' | 'B', ids: string[]) => ids.map((n) => ({ id: pre + n, team: t, label: n }));

function cover(file: string, series: string, words: string, accent: string, doc: any, t: number, _box: any, hi = '') {
  doc.pitch.surface = 'stripes';
  const c = createCanvas(W, H4); const x: any = c.getContext('2d');
  x.fillStyle = C.bg; x.fillRect(0, 0, W, H4);
  drawBoard(x, doc, t, { x: 0, y: 0, w: W, h: H4 });
  const g = x.createLinearGradient(0, 0, 0, 720); g.addColorStop(0, 'rgba(10,12,13,0.92)'); g.addColorStop(0.6, 'rgba(10,12,13,0.55)'); g.addColorStop(1, 'rgba(10,12,13,0)');
  x.fillStyle = g; x.fillRect(0, 0, W, 720);
  // series chip
  x.save(); x.font = "800 38px 'Barlow Condensed'"; const sw = x.measureText(series.toUpperCase()).width + 36;
  x.fillStyle = accent; x.beginPath(); x.moveTo(56, 70); x.lineTo(56 + sw, 70); x.lineTo(56 + sw - 12, 118); x.lineTo(56, 118); x.fill();
  x.fillStyle = '#0F1215'; x.fillText(series.toUpperCase(), 72, 108); x.restore();
  // title: words, highlighted word(s) in amber
  x.save(); x.font = "800 150px 'Barlow Condensed Italic'"; x.textBaseline = 'alphabetic';
  x.shadowColor = 'rgba(0,0,0,0.75)'; x.shadowOffsetX = 0; x.shadowOffsetY = 8; x.shadowBlur = 18;
  const lines: string[] = []; let cur = '';
  for (const wd of words.toUpperCase().split(' ')) { const tt = cur ? cur + ' ' + wd : wd; if (x.measureText(tt).width > 960 && cur) { lines.push(cur); cur = wd; } else cur = tt; }
  lines.push(cur);
  const HI = hi.toUpperCase().split(' ').filter(Boolean);
  lines.forEach((ln, i) => { let px = 56; for (const wd of ln.split(' ')) { x.fillStyle = HI.includes(wd.replace(/[?.!]/g, '')) ? C.amber : '#FFFFFF'; x.fillText(wd, px, 280 + i * 138); px += x.measureText(wd + ' ').width; } });
  x.restore();
  mark(x, 56, H4 - 96, 38);
  fs.writeFileSync(`out/v2-${file}`, c.toBuffer('image/png'));
}

const CAM = { x: -1, y: 13, w: 56, h: 42 }; // same framing on every cover

// 3 · cosa guarda un match analyst: undici in campo, il filo dell'azione
const m = board([...team('a', 'A', ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11']), ...team('b', 'B', ['9', '10', '8']), { id: 'ball' }], [
  { hold: 1, pos: { a1: { x: 3, y: 34 }, a4: { x: 10, y: 25 }, a5: { x: 10, y: 43 }, a2: { x: 17, y: 9 }, a3: { x: 17, y: 59 }, a6: { x: 17, y: 34 },
    a8: { x: 25, y: 24 }, a10: { x: 26, y: 44 }, a7: { x: 33, y: 11 }, a11: { x: 33, y: 57 }, a9: { x: 37, y: 34 },
    b9: { x: 14, y: 32 }, b10: { x: 22, y: 29 }, b8: { x: 22, y: 40 }, ball: { x: 11, y: 25 } }, ball: { type: 'carry', owner: 'a4' },
    ann: [
      { id: 'p1', type: 'arrow', style: 'pass', from: { entity: 'a4' }, to: { entity: 'a6' } },
      { id: 'p2', type: 'arrow', style: 'pass', from: { entity: 'a6' }, to: { entity: 'a10' } },
      { id: 'p3', type: 'arrow', style: 'long', from: { entity: 'a10' }, to: { x: 42, y: 30 } },
    ] },
], CAM);
m.settings.playerSize = 'l';

// 2 · il Frosinone: palla persa, in quattro sul portatore entro cinque secondi
const e = board([...team('a', 'A', ['6', '8', '9', '10', '4', '5']), ...team('b', 'B', ['6', '8', '2']), { id: 'ball' }], [
  { hold: 1, pos: { b6: { x: 18, y: 34 }, a8: { x: 23, y: 28 }, a10: { x: 22, y: 41 }, a6: { x: 12, y: 31 }, a9: { x: 14, y: 40 },
    a4: { x: 6, y: 26 }, a5: { x: 6, y: 44 }, b8: { x: 24, y: 47 }, b2: { x: 26, y: 18 }, ball: { x: 18.6, y: 34 } }, ball: { type: 'carry', owner: 'b6' },
    ann: [
      { id: 'z', type: 'zone', shape: 'ellipse', points: [{ x: 11, y: 26 }, { x: 25, y: 42 }], fill: C.amber, opacity: 0.22, border: C.amber },
      { id: 'q1', type: 'arrow', style: 'press', from: { x: 23, y: 28 }, to: { x: 19.5, y: 32 } },
      { id: 'q2', type: 'arrow', style: 'press', from: { x: 22, y: 41 }, to: { x: 19.5, y: 36.5 } },
      { id: 'q3', type: 'arrow', style: 'press', from: { x: 12, y: 31 }, to: { x: 16.5, y: 33 } },
      { id: 'q4', type: 'arrow', style: 'press', from: { x: 14, y: 40 }, to: { x: 16.8, y: 36 } },
    ] },
], CAM);
e.settings.playerSize = 'l';

// 1 · la Lazio: il buco tra le linee che gli altri lasciano e loro no
const w = board([...team('a', 'A', ['4', '5', '2', '3', '6', '8']), ...team('b', 'B', ['10', '9', '7']), { id: 'ball' }], [
  { hold: 1, pos: { a4: { x: 9, y: 27 }, a5: { x: 9, y: 41 }, a2: { x: 11, y: 10 }, a3: { x: 11, y: 58 }, a6: { x: 21, y: 29 }, a8: { x: 21, y: 39 },
    b10: { x: 15, y: 34 }, b9: { x: 5, y: 35 }, b7: { x: 27, y: 19 }, ball: { x: 15.6, y: 34 } }, ball: { type: 'carry', owner: 'b10' },
    ann: [
      { id: 'gap', type: 'zone', shape: 'ellipse', points: [{ x: 10, y: 27 }, { x: 20, y: 41 }], fill: C.no, opacity: 0.32, border: C.no },
      { id: 'k', type: 'arrow', style: 'pass', from: { entity: 'b10' }, to: { x: 4, y: 31 } },
    ] },
], CAM);
w.settings.playerSize = 'l';

cover('copertina-1-lazio.png', 'Come gioca', 'Perché la Lazio non perde mai?', C.amber, w, 0.9, null, 'Lazio');
cover('copertina-2-frosinone.png', 'Il segreto', 'Il Frosinone ha meno palla. E vince.', C.amber, e, 0.9, null, 'Frosinone');
cover('copertina-3-analyst.png', 'Match analyst FIGC', 'Cosa guarda un match analyst?', C.amber, m, 0.9, null, 'match analyst');
console.log('ok');
