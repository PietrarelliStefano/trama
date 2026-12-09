// Copertine dei tre post di lancio (griglia di Instagram 3:4, 1080×1440): poche parole enormi + dettaglio della lavagna ingrandito.
import fs from 'node:fs';
import { createCanvas } from '@napi-rs/canvas';
import { W, C, board, drawBoard, text, mark } from './lib.ts';

const H4 = 1440;
const team = (pre: string, t: 'A' | 'B', ids: string[]) => ids.map((n) => ({ id: pre + n, team: t, label: n }));

function cover(file: string, series: string, words: string, accent: string, doc: any, t: number, box: any) {
  const c = createCanvas(W, H4); const x: any = c.getContext('2d');
  x.fillStyle = C.bg; x.fillRect(0, 0, W, H4);
  drawBoard(x, doc, t, box);
  // dark fade from the board into the title area
  const g = x.createLinearGradient(0, box.y, 0, box.y + 260); g.addColorStop(0, C.bg); g.addColorStop(1, 'rgba(17,18,19,0)');
  x.fillStyle = g; x.fillRect(0, box.y, W, 260);
  x.save(); x.font = "800 40px 'Barlow Condensed'"; x.fillStyle = accent; x.fillText(series.toUpperCase(), 64, 120); x.restore();
  text(x, words, 64, 255, "800 150px Archivo", C.text, 960, 0.98);
  mark(x, 64, H4 - 100, 34);
  fs.writeFileSync(`out/${file}`, c.toBuffer('image/png'));
}

// 1 · manifesto: undici in campo, il filo dell'azione in ambra
const m = board([...team('a', 'A', ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11']), ...team('b', 'B', ['9', '10', '8']), { id: 'ball' }], [
  { hold: 1, pos: { a1: { x: 5, y: 34 }, a4: { x: 16, y: 25 }, a5: { x: 16, y: 43 }, a2: { x: 26, y: 8 }, a3: { x: 26, y: 60 }, a6: { x: 28, y: 34 },
    a8: { x: 40, y: 24 }, a10: { x: 42, y: 44 }, a7: { x: 54, y: 10 }, a11: { x: 54, y: 58 }, a9: { x: 60, y: 34 },
    b9: { x: 22, y: 33 }, b10: { x: 35, y: 28 }, b8: { x: 35, y: 41 }, ball: { x: 17, y: 25 } }, ball: { type: 'carry', owner: 'a4' },
    ann: [
      { id: 'p1', type: 'arrow', style: 'pass', from: { entity: 'a4' }, to: { entity: 'a6' } },
      { id: 'p2', type: 'arrow', style: 'pass', from: { entity: 'a6' }, to: { entity: 'a10' } },
      { id: 'p3', type: 'arrow', style: 'long', from: { entity: 'a10' }, to: { x: 66, y: 30 } },
      { id: 'r9', type: 'arrow', style: 'run', from: { entity: 'a9' }, to: { x: 68, y: 28 } },
    ] },
], { x: 10, y: 0, w: 62, h: 68 });
m.settings.playerSize = 'l';
cover('copertina-1-manifesto.png', 'Trama · per chi allena in categoria', 'Allenare con quello che hai.', C.amber, m, 0.9, { x: 0, y: 470, w: W, h: 970 });

// 2 · esercitazione: 6+P contro 4, uscita dalla pressione; zona ambra di uscita
const e = board([{ id: 'p', team: 'A', label: 'P', kind: 'goalkeeper' }, ...team('a', 'A', ['2', '3', '4', '5', '6', '8']), ...team('b', 'B', ['7', '9', '10', '11']), { id: 'ball' }], [
  { hold: 1, pos: { p: { x: 4, y: 34 }, a4: { x: 12, y: 24 }, a5: { x: 12, y: 44 }, a2: { x: 20, y: 12 }, a3: { x: 20, y: 56 }, a6: { x: 22, y: 34 }, a8: { x: 30, y: 26 },
    b9: { x: 15, y: 30 }, b10: { x: 19, y: 38 }, b7: { x: 22, y: 18 }, b11: { x: 22, y: 50 }, ball: { x: 5, y: 34 } }, ball: { type: 'carry', owner: 'p' },
    ann: [
      { id: 'out', type: 'zone', shape: 'rect', points: [{ x: 32, y: 14 }, { x: 40, y: 54 }], fill: C.amber, opacity: 0.25, border: C.amber },
      { id: 'q1', type: 'arrow', style: 'pass', from: { entity: 'p' }, to: { entity: 'a4' } },
      { id: 'q2', type: 'arrow', style: 'pass', from: { entity: 'a4' }, to: { entity: 'a8' } },
      { id: 'r8', type: 'arrow', style: 'dribble', from: { entity: 'a8' }, to: { x: 36, y: 26 } },
    ] },
], { x: 0, y: 6, w: 42, h: 56 });
e.settings.playerSize = 'l';
cover('copertina-2-esercitazione.png', 'Esercitazione pronta', 'Martedì in 11.', C.amber, e, 0.9, { x: 0, y: 470, w: W, h: 970 });

// 3 · il weekend in lavagna: il buco rosso tra le linee (azione vera da scegliere dopo la giornata)
const w = board([...team('a', 'A', ['4', '5', '2', '3', '6', '8']), ...team('b', 'B', ['10', '9', '7']), { id: 'ball' }], [
  { hold: 1, pos: { a4: { x: 72, y: 28 }, a5: { x: 72, y: 40 }, a2: { x: 70, y: 12 }, a3: { x: 70, y: 56 }, a6: { x: 62, y: 30 }, a8: { x: 62, y: 42 },
    b10: { x: 67, y: 35 }, b9: { x: 80, y: 34 }, b7: { x: 56, y: 20 }, ball: { x: 67, y: 35 } }, ball: { type: 'carry', owner: 'b10' },
    ann: [
      { id: 'gap', type: 'zone', shape: 'ellipse', points: [{ x: 60, y: 27 }, { x: 74, y: 43 }], fill: C.no, opacity: 0.32, border: C.no },
      { id: 'k', type: 'arrow', style: 'pass', from: { entity: 'b10' }, to: { x: 84, y: 30 } },
    ] },
], { x: 52, y: 6, w: 40, h: 56 });
w.settings.playerSize = 'l';
cover('copertina-3-weekend.png', 'Il weekend in lavagna', 'Dove nasce il gol.', C.no, w, 0.9, { x: 0, y: 470, w: W, h: 970 });
console.log('ok');
