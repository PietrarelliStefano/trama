// Copertina «numero + colori della squadra»: il dato enorme come gancio, i colori del club al posto dello stemma.
import fs from 'node:fs';
import { createCanvas } from '@napi-rs/canvas';
import { W, H, C, board, drawBoard, mark } from './lib.ts';

const CELESTE = '#8FD3F4', NAVY = '#0B2239';
const c = createCanvas(W, H); const x: any = c.getContext('2d');
x.fillStyle = C.bg; x.fillRect(0, 0, W, H);

// chip + marchio (dentro il ritaglio 3:4 della griglia, y 240–1680)
x.save(); x.font = "800 40px 'Barlow Condensed'"; const s = 'COME GIOCA'; const cw = x.measureText(s).width + 38;
x.fillStyle = C.amber; x.beginPath(); x.moveTo(60, 290); x.lineTo(60 + cw, 290); x.lineTo(48 + cw, 342); x.lineTo(60, 342); x.fill();
x.fillStyle = '#0F1215'; x.fillText(s, 77, 331); x.restore();
mark(x, W - 230, 292, 36);

// il numero
x.save(); x.font = "800 620px 'Barlow Condensed Italic'"; x.fillStyle = CELESTE; x.fillText('0', 40, 930); x.restore();
x.save(); x.font = "800 150px 'Barlow Condensed Italic'"; x.fillStyle = '#FFFFFF'; x.fillText('SCONFITTE', 360, 700); x.restore();
x.save(); x.font = "700 56px Inter"; x.fillStyle = CELESTE; x.fillText('in 14 giornate', 366, 790); x.restore();

// titolo
x.save(); x.font = "800 118px 'Barlow Condensed Italic'";
let px = 60; for (const w of ['PERCHÉ', 'LA', 'LAZIO']) { x.fillStyle = w === 'LAZIO' ? CELESTE : '#FFFFFF'; x.fillText(w, px, 1090); px += x.measureText(w + ' ').width; }
x.fillStyle = '#FFFFFF'; x.fillText('NON PERDE MAI?', 60, 1200);
x.restore();

// striscia di campo: in due sul portatore, nei colori biancocelesti
const box = { x: 0, y: 1290, w: W, h: 380 };
const doc: any = board([{ id: 'b6', team: 'B', label: '6' }, { id: 'a8', team: 'A', label: '8' }, { id: 'a9', team: 'A', label: '9' }], [{ hold: 1, pos: { b6: { x: 72, y: 34 }, a8: { x: 72, y: 22 }, a9: { x: 72, y: 46 } },
  ann: [
    { id: 'r', type: 'zone', shape: 'ellipse', points: [{ x: 68.6, y: 30.6 }, { x: 75.4, y: 37.4 }], fill: C.amber, opacity: 0.28, border: C.amber },
    { id: 'p1', type: 'arrow', style: 'press', from: { x: 72, y: 24.2 }, to: { x: 72, y: 29.6 } },
    { id: 'p2', type: 'arrow', style: 'press', from: { x: 72, y: 43.8 }, to: { x: 72, y: 38.4 } },
  ] }]);
doc.pitch.surface = 'stripes'; doc.pitch.marks = 'none'; doc.settings.playerSize = 'l';
doc.teams = [{ id: 'A', name: 'A', primary: CELESTE, secondary: CELESTE, text: NAVY }, { id: 'B', name: 'B', primary: '#E04A3F', secondary: '#E04A3F', text: '#FFFFFF' }];
const hh = 40, ww = hh * (box.h / box.w);
doc.phases[0].camera = { mode: 'frame', x: 72 - ww / 2, y: 34 - hh / 2, w: ww, h: hh };
drawBoard(x, doc, 99, box);

fs.writeFileSync('out/copertina-reel-lazio-numero.png', c.toBuffer('image/png'));
console.log('ok');
