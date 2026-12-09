// Carosello «4 gol all'Inter: il segreto del Frosinone» (8 slide 1080×1350, stile v2).
import fs from 'node:fs';
import { createCanvas } from '@napi-rs/canvas';
import { W, C, board, drawBoard, text, mark } from './lib.ts';

const HS = 1350;
const FRO = { a: ['#F2D23C', '#0B2239'] as [string, string], b: ['#3F7FE0', '#FFFFFF'] as [string, string] }; // Frosinone giallo, avversario azzurro
const A = (ids: string[]) => ids.map((n) => ({ id: 'a' + n, team: 'A' as const, label: n, ...(n === '1' ? { kind: 'goalkeeper' } : {}) }));
const B = (ids: string[]) => ids.map((n) => ({ id: 'b' + n, team: 'B' as const, label: n, ...(n === '1' ? { kind: 'goalkeeper' } : {}) }));
function prep(doc: any, camera: any) {
  doc.pitch.surface = 'stripes'; doc.settings.playerSize = 'l';
  doc.phases.forEach((p: any) => { p.camera = { mode: 'frame', ...camera }; });
  doc.teams = [{ id: 'A', name: 'A', primary: FRO.a[0], secondary: FRO.a[0], text: FRO.a[1] }, { id: 'B', name: 'B', primary: FRO.b[0], secondary: FRO.b[0], text: FRO.b[1] }];
  return doc;
}
function chip(ctx: any, s: string, color: string, x: number, y: number) {
  ctx.save(); ctx.font = "800 36px 'Barlow Condensed'"; const w = ctx.measureText(s.toUpperCase()).width + 34;
  ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w - 11, y + 48); ctx.lineTo(x, y + 48); ctx.fill();
  ctx.fillStyle = '#0F1215'; ctx.fillText(s.toUpperCase(), x + 15, y + 37); ctx.restore();
}
function title(ctx: any, words: string, hi: string, y: number, size: number) {
  ctx.save(); ctx.font = `800 ${size}px 'Barlow Condensed Italic'`; ctx.shadowColor = 'rgba(0,0,0,0.7)'; ctx.shadowOffsetY = 6; ctx.shadowBlur = 16;
  const lines: string[] = []; let cur = '';
  for (const w of words.toUpperCase().split(' ')) { const t = cur ? cur + ' ' + w : w; if (ctx.measureText(t).width > 960 && cur) { lines.push(cur); cur = w; } else cur = t; }
  lines.push(cur);
  const HI = hi.toUpperCase().split(' ').filter(Boolean);
  lines.forEach((ln, i) => { let px = 60; for (const w of ln.split(' ')) { ctx.fillStyle = HI.includes(w.replace(/[?.!,:'’]/g, '')) ? C.amber : '#FFFFFF'; ctx.fillText(w, px, y + i * size * 0.92); px += ctx.measureText(w + ' ').width; } });
  ctx.restore(); return y + (lines.length - 1) * size * 0.92;
}
// slide with board at the bottom and text on a dark top band
function slide(n: number, words: string, hi: string, body: string, doc?: any, boardY = 640, extra?: (ctx: any) => void) {
  const c = createCanvas(W, HS); const x: any = c.getContext('2d'); x.fillStyle = C.bg; x.fillRect(0, 0, W, HS);
  if (doc) {
    drawBoard(x, doc, 99, { x: 0, y: boardY, w: W, h: HS - boardY });
    const g = x.createLinearGradient(0, boardY - 2, 0, boardY + 120); g.addColorStop(0, 'rgba(17,18,19,1)'); g.addColorStop(1, 'rgba(17,18,19,0)');
    x.fillStyle = g; x.fillRect(0, boardY - 2, W, 122);
  }
  chip(x, 'Il segreto del Frosinone', C.amber, 60, 64);
  x.save(); x.font = "800 36px 'Barlow Condensed'"; x.fillStyle = C.muted; x.fillText(`${n}/8`, W - 120, 102); x.restore();
  const yEnd = title(x, words, hi, 230, 104);
  if (body) text(x, body, 60, yEnd + 90, "500 40px Inter", C.soft, 960, 1.35);
  extra?.(x);
  mark(x, W - 200, HS - 84, 30);
  fs.writeFileSync(`out/frosinone-${n}.png`, c.toBuffer('image/png'));
}

const camHigh = { x: 56, y: 6, w: 50, h: 56 };
// riaggressione: palla persa, in quattro sul portatore
const re = prep(board([...A(['6', '8', '9', '10', '7', '11']), ...B(['6', '8', '2', '3']), { id: 'ball' }], [
  { hold: 1, pos: { b6: { x: 82, y: 34 }, a8: { x: 86.5, y: 29 }, a10: { x: 86, y: 40 }, a6: { x: 77, y: 31 }, a9: { x: 79, y: 39.5 }, a7: { x: 92, y: 14 }, a11: { x: 92, y: 54 },
    b8: { x: 74, y: 48 }, b2: { x: 76, y: 16 }, b3: { x: 72, y: 56 }, ball: { x: 82.6, y: 34 } }, ball: { type: 'carry', owner: 'b6' },
    ann: [
      { id: 'z', type: 'zone', shape: 'ellipse', points: [{ x: 75, y: 27 }, { x: 89, y: 42 }], fill: C.amber, opacity: 0.25, border: C.amber },
      { id: 'q1', type: 'arrow', style: 'press', from: { x: 86.5, y: 29 }, to: { x: 83.6, y: 32.4 } },
      { id: 'q2', type: 'arrow', style: 'press', from: { x: 86, y: 40 }, to: { x: 83.5, y: 36 } },
      { id: 'q3', type: 'arrow', style: 'press', from: { x: 77, y: 31 }, to: { x: 80.6, y: 33 } },
      { id: 'q4', type: 'arrow', style: 'press', from: { x: 79, y: 39.5 }, to: { x: 81, y: 36.2 } },
      { id: 'c1', type: 'line', points: [{ x: 92, y: 14 }, { x: 78, y: 18 }], style: 'dashed', color: '#FFFFFF', width: 0.3 },
      { id: 'c2', type: 'line', points: [{ x: 92, y: 54 }, { x: 76, y: 50 }], style: 'dashed', color: '#FFFFFF', width: 0.3 },
    ] },
]), camHigh);

// 1 · copertina (stessa grafica delle copertine della griglia, in 4:5)
{
  const c = createCanvas(W, HS); const x: any = c.getContext('2d'); x.fillStyle = C.bg; x.fillRect(0, 0, W, HS);
  // same scene moved 18 m back, so the action sits below the title
  const shift = (o: any): any => Array.isArray(o) ? o.map(shift) : o && typeof o === 'object'
    ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, k === 'x' && typeof v === 'number' ? v - 18 : shift(v)])) : o;
  const rc = JSON.parse(JSON.stringify(re)); rc.phases = rc.phases.map((p: any) => ({ ...shift(p), camera: { mode: 'frame', x: 38, y: 10, w: 58, h: 48 } }));
  drawBoard(x, rc, 99, { x: 0, y: 0, w: W, h: HS });
  const g = x.createLinearGradient(0, 0, 0, 760); g.addColorStop(0, 'rgba(10,12,13,0.92)'); g.addColorStop(0.6, 'rgba(10,12,13,0.55)'); g.addColorStop(1, 'rgba(10,12,13,0)');
  x.fillStyle = g; x.fillRect(0, 0, W, 760);
  chip(x, 'Il segreto', C.amber, 56, 70);
  title(x, "4 gol all'Inter: il segreto del Frosinone", 'Frosinone', 280, 140);
  x.save(); x.font = "800 34px 'Barlow Condensed'"; x.fillStyle = '#FFFFFF'; x.fillText('SCORRI', W - 160, HS - 70); x.restore();
  mark(x, 56, HS - 96, 38);
  fs.writeFileSync('out/frosinone-1.png', c.toBuffer('image/png'));
}

// 2 · da candidata alla retrocessione al sesto posto
slide(2, 'Ad agosto lo davano tra le retrocesse.', 'retrocesse', '', undefined, 0, (x) => {
  x.save(); x.font = "800 420px 'Barlow Condensed Italic'"; x.fillStyle = C.amber; x.fillText('6°', 52, 1010); x.restore();
  text(x, 'Oggi è sesto in Serie A: 24 punti in 14 giornate, appena salito dalla B.', 60, 1130, "500 42px Inter", C.soft, 960, 1.35);
});

// 3 · il sistema
const sys = prep(board(A(['1', '2', '4', '5', '3', '6', '8', '7', '10', '11', '9']), [
  { hold: 1, pos: { a1: { x: 4, y: 34 }, a2: { x: 18, y: 10 }, a4: { x: 15, y: 27 }, a5: { x: 15, y: 41 }, a3: { x: 18, y: 58 }, a6: { x: 28, y: 28 }, a8: { x: 28, y: 40 },
    a7: { x: 40, y: 12 }, a10: { x: 40, y: 34 }, a11: { x: 40, y: 56 }, a9: { x: 50, y: 34 } } },
]), { x: -1, y: 0, w: 58, h: 68 });
slide(3, 'Sulla carta un 4-2-3-1.', '4-2-3-1', 'Ma Alvini avverte: «Si costruisce a 3, a 4, a 2». Conta l’idea, non il modulo.', sys, 600);

// 4 · PPDA: pressing sulla costruzione avversaria
const ppda = prep(board([...A(['9', '10', '7', '11', '6', '8']), ...B(['1', '4', '5', '2', '3', '6']), { id: 'ball' }], [
  { hold: 1, pos: { b1: { x: 101, y: 34 }, b4: { x: 94, y: 25 }, b5: { x: 94, y: 43 }, b2: { x: 89, y: 9 }, b3: { x: 89, y: 59 }, b6: { x: 85, y: 34 },
    a9: { x: 96.5, y: 29 }, a10: { x: 87.5, y: 34.5 }, a7: { x: 91, y: 12 }, a11: { x: 91, y: 56 }, a6: { x: 80, y: 28 }, a8: { x: 80, y: 41 }, ball: { x: 94.6, y: 25 } }, ball: { type: 'carry', owner: 'b4' },
    ann: [
      { id: 'p1', type: 'arrow', style: 'press', from: { x: 99, y: 31 }, to: { x: 95.6, y: 26.4 } },
      { id: 'x1', type: 'line', points: [{ x: 94, y: 25 }, { x: 89, y: 9 }], style: 'dashed', color: '#F2615C', width: 0.3 },
      { id: 'x2', type: 'line', points: [{ x: 94, y: 25 }, { x: 85, y: 34 }], style: 'dashed', color: '#F2615C', width: 0.3 },
    ] },
]), camHigh);
slide(4, 'Primo in Serie A per PPDA.', 'PPDA', 'Il PPDA conta quanti passaggi lasci fare all’avversario prima di intervenire. Più è basso, più pressi. A novembre nessuno in Serie A ne concedeva meno.', ppda, 700);

// 5 · riaggressione
slide(5, 'Palla persa? In quattro sul portatore.', 'quattro', 'Chi è vicino alla palla la attacca subito; gli esterni chiudono le linee di passaggio verso fuori.', re, 640);

// 6 · squadra corta e alta
const high = prep(board([...A(['4', '5', '2', '3', '6', '8', '10', '9']), { id: 'ball' }], [
  { hold: 1, pos: { a4: { x: 52, y: 27 }, a5: { x: 52, y: 41 }, a2: { x: 56, y: 12 }, a3: { x: 56, y: 56 }, a6: { x: 62, y: 29 }, a8: { x: 62, y: 39 }, a10: { x: 72, y: 34 }, a9: { x: 80, y: 34 } },
    ann: [
      { id: 'zl', type: 'zone', shape: 'rect', points: [{ x: 50, y: 4 }, { x: 82, y: 64 }], fill: C.amber, opacity: 0.14, border: C.amber },
      { id: 'tl', type: 'text', at: { x: 66, y: 66 }, text: '30 METRI', size: 'm' },
    ] },
]), { x: 34, y: 0, w: 60, h: 68 });
slide(6, 'Gioca più alto di tutti.', 'più alto', 'Pressing e linea alti: la squadra resta corta e chi ha palla ha poco tempo per pensare.', high, 640);

// 7 · il prezzo
const risk = prep(board([...A(['4', '5', '2', '3']), ...B(['9', '6']), { id: 'ball' }], [
  { hold: 1, pos: { a4: { x: 52, y: 27 }, a5: { x: 52, y: 41 }, a2: { x: 56, y: 12 }, a3: { x: 56, y: 56 }, b6: { x: 64, y: 33 }, b9: { x: 54, y: 36 }, ball: { x: 63.4, y: 33 } }, ball: { type: 'carry', owner: 'b6' },
    ann: [
      { id: 'space', type: 'zone', shape: 'rect', points: [{ x: 18, y: 14 }, { x: 50, y: 54 }], fill: C.no, opacity: 0.22, border: C.no },
      { id: 'lb', type: 'arrow', style: 'long', from: { x: 63, y: 33 }, to: { x: 34, y: 38 } },
      { id: 'run', type: 'arrow', style: 'run', from: { x: 54, y: 36 }, to: { x: 36, y: 40 } },
    ] },
]), { x: 14, y: 0, w: 60, h: 68 });
slide(7, 'Il prezzo: da 4-1 a 4-4.', 'prezzo', 'Contro l’Inter era avanti di tre gol. È il rischio di questo calcio: se salta la prima pressione, alle spalle della linea c’è campo.', risk, 700);

// 8 · chiusura
slide(8, 'E tu? Pressing alto o blocco medio?', 'tu?', 'Scrivilo nei commenti e salva il carosello: ti serve quando prepari la settimana.', undefined, 0, (x) => {
  chip(x, 'Salvalo', C.amber, 60, 1000);
  text(x, 'Lavagne fatte con Trama Board', 60, 1220, "500 34px Inter", C.muted);
  mark(x, 60, 1240, 40);
});
console.log('ok');
