// Reel del lancio (stile v2: campo a strisce, titoli condensati, sottotitoli): «Perché la Lazio non perde mai?» e «Cosa guarda un match analyst?».
// Ogni sezione dura quanto la sua parte di voce; i sottotitoli seguono le frasi del parlato.
import fs from 'node:fs';
import { createCanvas } from '@napi-rs/canvas';
import { W, H, C, Segment, board, docLen, startOf, drawBoard, mark, fadeIn, render } from './lib.ts';
import { frameAll } from './fit.ts';

type Pos = Record<string, { x: number; y: number }>;
type Sub = [number, number, string, string]; // start, end, text, highlighted words
const BOX = { x: 0, y: 440, w: W, h: 1180 };
const ratio = BOX.h / BOX.w; // camera length / width
const cam = (x: number, y: number, h: number) => ({ x, y, w: h * ratio, h });
const keep = (anns: any[]) => anns.map((a) => ({ ...a, reveal: { at: 0, fade: 0, ...(a.reveal?.mode ? { mode: a.reveal.mode } : {}) } }));

function teams(doc: any, a: [string, string], b: [string, string]) {
  doc.teams = [
    { id: 'A', name: 'A', primary: a[0], secondary: a[0], text: a[1] },
    { id: 'B', name: 'B', primary: b[0], secondary: b[0], text: b[1] },
  ];
}
function prep(doc: any, camera: any, colors: { a: [string, string]; b: [string, string] }) {
  doc.pitch.surface = 'stripes'; doc.settings.playerSize = 'l'; doc.settings.showTrails = true;
  if (camera) doc.phases.forEach((p: any) => { p.camera = { mode: 'frame', ...(typeof camera === 'function' ? camera(p) : camera) }; });
  teams(doc, colors.a, colors.b);
  return doc;
}

// ---------- drawing ----------
function chip(ctx: any, s: string, color: string, x: number, y: number, a = 1) {
  ctx.save(); ctx.globalAlpha = a; ctx.font = "800 40px 'Barlow Condensed'"; const w = ctx.measureText(s.toUpperCase()).width + 38;
  ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w - 12, y + 52); ctx.lineTo(x, y + 52); ctx.fill();
  ctx.fillStyle = '#0F1215'; ctx.fillText(s.toUpperCase(), x + 17, y + 41); ctx.restore();
}
function bigTitle(ctx: any, words: string, hi: string, y: number, size: number, a = 1, maxW = 960) {
  ctx.save(); ctx.globalAlpha = a; ctx.font = `800 ${size}px 'Barlow Condensed Italic'`;
  ctx.shadowColor = 'rgba(0,0,0,0.7)'; ctx.shadowOffsetY = 6; ctx.shadowBlur = 16;
  const lines: string[] = []; let cur = '';
  for (const w of words.toUpperCase().split(' ')) { const t = cur ? cur + ' ' + w : w; if (ctx.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; } else cur = t; }
  lines.push(cur);
  const HI = hi.toUpperCase().split(' ').filter(Boolean);
  lines.forEach((ln, i) => { let px = 60; for (const w of ln.split(' ')) { ctx.fillStyle = HI.includes(w.replace(/[?.!,:]/g, '')) ? C.amber : '#FFFFFF'; ctx.fillText(w, px, y + i * size * 0.92); px += ctx.measureText(w + ' ').width; } });
  ctx.restore();
  return y + lines.length * size * 0.92;
}
function subtitle(ctx: any, subs: Sub[], T: number) {
  const s = subs.find(([a, b]) => T >= a - 0.05 && T < b + 0.25); if (!s) return;
  const a = Math.min(1, (T - s[0] + 0.05) / 0.15);
  ctx.save(); ctx.globalAlpha = a; ctx.font = "700 50px Archivo"; ctx.textBaseline = 'alphabetic';
  const HI = s[3].toLowerCase().split(' ').filter(Boolean).map((w) => w.replace(/[?.!,:]/g, ''));
  const words = s[2].split(' '); const lines: string[][] = []; let cur: string[] = [];
  for (const w of words) { const t = [...cur, w].join(' '); if (ctx.measureText(t).width > 940 && cur.length) { lines.push(cur); cur = [w]; } else cur.push(w); }
  lines.push(cur);
  const y0 = 1700 - (lines.length - 1) * 30;
  lines.forEach((ln, i) => {
    const lw = ctx.measureText(ln.join(' ')).width; let px = (W - lw) / 2;
    for (const w of ln) {
      const clean = w.toLowerCase().replace(/[?.!,:]/g, '');
      ctx.fillStyle = HI.includes(clean) ? C.amber : '#FFFFFF';
      ctx.shadowColor = 'rgba(0,0,0,0.85)'; ctx.shadowBlur = 10; ctx.shadowOffsetY = 3;
      ctx.fillText(w, px, y0 + i * 62); px += ctx.measureText(w + ' ').width;
    }
  });
  ctx.restore();
}
function frame(ctx: any) {
  // dark bands top and bottom so titles and subtitles read on the bright pitch
  const g = ctx.createLinearGradient(0, BOX.y - 10, 0, BOX.y + 140); g.addColorStop(0, 'rgba(17,18,19,1)'); g.addColorStop(1, 'rgba(17,18,19,0)');
  ctx.fillStyle = g; ctx.fillRect(0, BOX.y - 10, W, 150);
  const g2 = ctx.createLinearGradient(0, BOX.y + BOX.h - 160, 0, BOX.y + BOX.h + 4); g2.addColorStop(0, 'rgba(17,18,19,0)'); g2.addColorStop(1, 'rgba(17,18,19,1)');
  ctx.fillStyle = g2; ctx.fillRect(0, BOX.y + BOX.h - 160, W, 164);
  mark(ctx, 880, 1830, 30);
}

interface Section { from: number; to: number; series: string; title: string; hi: string; doc?: any; card?: (ctx: any, t: number) => void; big?: boolean }
function reel(sections: Section[], subs: Sub[]): Segment[] {
  return sections.map((s) => ({ dur: s.to - s.from, draw: (ctx: any, t: number) => {
    const T = s.from + t;
    if (s.doc) {
      drawBoard(ctx, s.doc, t, BOX);
      frame(ctx);
      chip(ctx, s.series, C.amber, 60, 80);
      bigTitle(ctx, s.title, s.hi, s.big ? 250 : 250, s.big ? 120 : 104, fadeIn(t, 0, 0.25));
      subtitle(ctx, subs, T);
    } else s.card?.(ctx, t);
  } }));
}

const LAZIO = { a: ['#8FD3F4', '#0B2239'] as [string, string], b: ['#E04A3F', '#FFFFFF'] as [string, string] };
const BASE = { a: ['#3F7FE0', '#FFFFFF'] as [string, string], b: ['#E04A3F', '#FFFFFF'] as [string, string] };
const A = (ids: string[]) => ids.map((n) => ({ id: 'a' + n, team: 'A' as const, label: n, ...(n === '1' ? { kind: 'goalkeeper' } : {}) }));
const B = (ids: string[]) => ids.map((n) => ({ id: 'b' + n, team: 'B' as const, label: n, ...(n === '1' ? { kind: 'goalkeeper' } : {}) }));

// ================= LAZIO =================
const LZ = { intro: 4.7, s1: 13.7, s2: 21.8, s3: 27.9, end: 34.69 + 1.8 };
// S0: la Lazio si dispone nel 4-3-3 a centrocampo
const lz0Start: Pos = { a4: { x: 40, y: 26 }, a5: { x: 40, y: 42 }, a2: { x: 44, y: 9 }, a3: { x: 44, y: 59 }, a6: { x: 50, y: 34 }, a8: { x: 57, y: 24 }, a10: { x: 57, y: 44 }, a7: { x: 66, y: 12 }, a9: { x: 69, y: 34 }, a11: { x: 66, y: 56 } };
const lz0 = prep(board(A(['4', '5', '2', '3', '6', '8', '10', '7', '9', '11']), [
  { hold: 0, pos: Object.fromEntries(Object.entries(lz0Start).map(([k, p]) => [k, { x: p.x - 8, y: p.y }])) },
  { dur: 2.2, hold: LZ.intro - 2.2, pos: lz0Start },
]), cam(34, 6, 56), LAZIO);

// S1: non aspetta. Pressing a uomo alto, riaggressione e recupero.
const lz1Pos: Pos = { b1: { x: 101, y: 34 }, b4: { x: 92, y: 25 }, b5: { x: 92, y: 43 }, b2: { x: 88, y: 9 }, b3: { x: 88, y: 59 }, b6: { x: 84, y: 34 }, b8: { x: 80, y: 44 },
  a9: { x: 78, y: 32 }, a7: { x: 76, y: 15 }, a11: { x: 76, y: 53 }, a8: { x: 70, y: 27 }, a10: { x: 70, y: 41 }, a6: { x: 62, y: 34 }, ball: { x: 92.6, y: 25 } };
const tight: any[] = [{ id: 'tt', type: 'text', at: { x: 99, y: 34 }, text: 'MARCATURE STRETTE', size: 'm', reveal: { at: 0.6, fade: 0.3 } }];
const lz1 = prep(board([...B(['1', '4', '5', '2', '3', '6', '8']), ...A(['9', '7', '11', '8', '10', '6']), { id: 'ball' }], [
  { hold: 0.6, pos: lz1Pos, ball: { type: 'carry', owner: 'b4' } },
  { dur: 1.6, hold: 0.4, pos: { a9: { x: 90.5, y: 28 }, a7: { x: 86, y: 11 }, a11: { x: 86, y: 57 }, a8: { x: 82.5, y: 32.5 }, a10: { x: 78.5, y: 43 }, a6: { x: 73, y: 36 } }, ball: { type: 'carry', owner: 'b4' },
    ann: [...tight, { id: 'p9', type: 'arrow', style: 'press', from: { x: 78, y: 32 }, to: { x: 90.5, y: 28 }, reveal: { at: 0, fade: 0.4, mode: 'draw' } }] },
  { dur: 0.9, hold: 0.3, pos: { a8: { x: 84, y: 33.4 } }, ball: { type: 'pass', from: 'b4', to: 'b6' }, ann: keep(tight) },
  { dur: 1.0, hold: LZ.s1 - LZ.intro - 0.6 - 2.0 - 1.2 - 1.0, pos: { a8: { x: 82, y: 36 }, b6: { x: 85.5, y: 32 } }, ball: { type: 'carry', owner: 'a8' },
    ann: [...keep(tight), { id: 'rec', type: 'zone', shape: 'ellipse', points: [{ x: 77, y: 29 }, { x: 89, y: 41 }], fill: C.amber, opacity: 0.28, border: C.amber, reveal: { at: 0.3, fade: 0.3 } },
      { id: 'rt', type: 'text', at: { x: 83, y: 47 }, text: 'RECUPERO ALTO', size: 'm', reveal: { at: 0.5, fade: 0.3 } }] },
]), cam(58, 10, 48), LAZIO);

// S2: nessun posto fisso. Rotazioni dei tre davanti; i difensori non sanno chi prendere.
const lz2Pos: Pos = { b2: { x: 94, y: 13 }, b4: { x: 95, y: 27 }, b5: { x: 95, y: 41 }, b3: { x: 94, y: 55 }, b6: { x: 86, y: 32 }, b8: { x: 86, y: 44 },
  a7: { x: 88, y: 12 }, a9: { x: 91, y: 34 }, a11: { x: 88, y: 56 }, a8: { x: 79, y: 25 }, a10: { x: 79, y: 45 }, a6: { x: 71, y: 34 }, ball: { x: 71.6, y: 34 } };
const rot = [
  { id: 'r9', type: 'arrow', style: 'run', from: { x: 91, y: 34 }, to: { x: 84, y: 31 }, reveal: { at: 0, fade: 0.5, mode: 'draw' } },
  { id: 'r11', type: 'arrow', style: 'run', from: { x: 88, y: 56 }, to: { x: 89, y: 40 }, reveal: { at: 0.1, fade: 0.5, mode: 'draw' } },
  { id: 'r10', type: 'arrow', style: 'run', from: { x: 79, y: 45 }, to: { x: 92, y: 58 }, reveal: { at: 0.2, fade: 0.5, mode: 'draw' } },
  { id: 'r8', type: 'arrow', style: 'run', from: { x: 79, y: 25 }, to: { x: 99, y: 29 }, reveal: { at: 0.3, fade: 0.5, mode: 'draw' } },
];
const lz2 = prep(board([...B(['2', '4', '5', '3', '6', '8']), ...A(['7', '9', '11', '8', '10', '6']), { id: 'ball' }], [
  { hold: 0.5, pos: lz2Pos, ball: { type: 'carry', owner: 'a6' } },
  { dur: 2.2, hold: 0.6, pos: { a9: { x: 84, y: 31 }, a11: { x: 89, y: 40 }, a10: { x: 92, y: 58 }, a8: { x: 96, y: 28.5 }, b4: { x: 89, y: 30 }, b5: { x: 93, y: 39 }, b3: { x: 93, y: 54 } }, ball: { type: 'carry', owner: 'a6' },
    ann: [...rot, { id: 'q', type: 'text', at: { x: 99, y: 36 }, text: 'CHI PRENDO?', size: 'm', reveal: { at: 0.7, fade: 0.3 } }] },
  { dur: 0.9, hold: 0.1, pos: {}, ball: { type: 'pass', from: 'a6', to: 'a9' }, ann: keep([...rot, { id: 'q', type: 'text', at: { x: 99, y: 36 }, text: 'CHI PRENDO?', size: 'm' }]) },
  { dur: 1.0, hold: LZ.s2 - LZ.s1 - 0.5 - 2.8 - 1.0 - 1.0, pos: { a8: { x: 99, y: 29 } }, ball: { type: 'pass', from: 'a9', to: 'a8' },
    ann: [{ id: 'gap', type: 'zone', shape: 'ellipse', points: [{ x: 94, y: 23 }, { x: 103, y: 34 }], fill: C.amber, opacity: 0.25, border: C.amber, reveal: { at: 0.2, fade: 0.3 } }] },
]), cam(58, 10, 48), LAZIO);

// S3: segnano in tanti. Isaksen e Zaccagni, poi tutti gli altri.
const lz3Pos: Pos = { a7: { x: 86, y: 12 }, a9: { x: 92, y: 34 }, a11: { x: 86, y: 56 }, a8: { x: 82, y: 25 }, a10: { x: 82, y: 43 }, a6: { x: 72, y: 34 }, a4: { x: 64, y: 27 }, a5: { x: 64, y: 41 } };
const names = [
  { id: 'n7', type: 'text', at: { entity: 'a7', dx: 0, dy: 5 }, text: 'ZACCAGNI', size: 'm', reveal: { at: 0, fade: 0.3 } },
  { id: 'n11', type: 'text', at: { entity: 'a11', dx: 0, dy: -5 }, text: 'ISAKSEN', size: 'm', reveal: { at: 0, fade: 0.3 } },
  { id: 's7', type: 'spotlight', target: 'a7', style: 'focus' }, { id: 's11', type: 'spotlight', target: 'a11', style: 'focus' },
];
const lz3 = prep(board(A(['7', '9', '11', '8', '10', '6', '4', '5']), [
  { hold: 0, pos: lz3Pos },
  { dur: 0.01, hold: 3.1, ann: names },
  { dur: 0.01, hold: LZ.s3 - LZ.s2 - 3.12, ann: [...keep(names.slice(0, 2)), ...['a9', 'a8', 'a10', 'a6', 'a4'].map((t, i) => ({ id: 'f' + t, type: 'spotlight', target: t, style: 'focus', reveal: { at: 0, fade: 0.25 + i * 0.12 } }))] },
]), cam(58, 10, 48), LAZIO);

const lazioEnd = (ctx: any, t: number) => {
  bigTitle(ctx, 'E la tua squadra?', 'tua squadra', 640, 150, fadeIn(t, 0));
  ctx.save(); ctx.globalAlpha = fadeIn(t, 0.4); ctx.font = "600 52px Inter"; ctx.fillStyle = C.soft;
  ctx.fillText('Quando perde palla: va a', 60, 1000); ctx.fillText('riprenderla o si abbassa?', 60, 1068); ctx.restore();
  chip(ctx, 'Scrivilo nei commenti', C.amber, 60, 1180, fadeIn(t, 1.4));
  ctx.save(); ctx.globalAlpha = fadeIn(t, 1.0); ctx.font = "500 36px Inter"; ctx.fillStyle = C.muted; ctx.fillText('Lavagne fatte con Trama Board', 60, 1720); ctx.restore();
  mark(ctx, 60, 1760, 42, fadeIn(t, 0.8));
};
const lazioSubs: Sub[] = [
  [0, 2.52, 'La Lazio è prima e non ha ancora perso.', 'prima perso.'],
  [2.82, 4.19, 'E domenica c’è il derby.', 'derby.'],
  [4.74, 5.98, 'Primo: non aspetta.', 'non aspetta.'],
  [6.34, 10.56, 'Gattuso ha lasciato la difesa a zona. Marcature strette, squadra alta,', 'marcature strette, squadra alta,'],
  [10.8, 13.02, 'e appena perde palla, la va a riprendere.', 'riprendere.'],
  [13.7, 17.3, 'Secondo: davanti nessuno ha un posto fisso.', 'posto fisso.'],
  [17.3, 21.22, 'Gli attaccanti si scambiano gli spazi, e chi difende non sa più chi prendere.', 'scambiano spazi,'],
  [21.8, 25.2, 'Terzo: metà dei gol passa da Isaksen e Zaccagni.', 'Isaksen Zaccagni.'],
  [25.2, 27.43, 'Ma a segnare sono in tanti.', 'tanti.'],
];
const lazio = reel([
  { from: 0, to: LZ.intro, series: 'Come gioca · verso il derby', title: 'Perché la Lazio non perde mai?', hi: 'Lazio', doc: lz0, big: true },
  { from: LZ.intro, to: LZ.s1, series: 'Lazio di Gattuso', title: '1 · Non aspetta', hi: '1', doc: lz1 },
  { from: LZ.s1, to: LZ.s2, series: 'Lazio di Gattuso', title: '2 · Nessun posto fisso', hi: '2', doc: lz2 },
  { from: LZ.s2, to: LZ.s3, series: 'Lazio di Gattuso', title: '3 · Segnano in tanti', hi: '3', doc: lz3 },
  { from: LZ.s3, to: LZ.end, series: '', title: '', hi: '', card: lazioEnd },
], lazioSubs);

// ================= MANIFESTO =================
const MF = { intro: 4.6, s1: 8.8, s2: 12.85, s3: 18.2, end: 25.55 + 1.8 };
const mfDef: Pos = { b2: { x: 88, y: 12 }, b4: { x: 89, y: 27 }, b5: { x: 89, y: 41 }, b3: { x: 88, y: 56 }, b7: { x: 82, y: 14 }, b6: { x: 82, y: 28 }, b8: { x: 82, y: 40 }, b11: { x: 82, y: 54 } };
const mfAtt: Pos = { a10: { x: 78, y: 33 }, a9: { x: 92, y: 36 }, a7: { x: 84, y: 7 }, a11: { x: 84, y: 61 }, a6: { x: 68, y: 34 }, ball: { x: 68.6, y: 34 } };
const mfEnts = [...B(['2', '4', '5', '3', '7', '6', '8', '11']), ...A(['10', '9', '7', '11', '6']), { id: 'ball' }];
// S0: il campo, la camera che entra
const mf0 = prep(board(mfEnts, [
  { hold: 0, pos: { ...mfDef, ...mfAtt }, ball: { type: 'carry', owner: 'a6' } },
  { dur: MF.intro - 0.2, hold: 0.2 },
]), (p: any) => (p.id === 'f1' ? cam(40, 0, 68) : cam(58, 10, 48)), BASE);
// S1: le distanze tra i reparti
const lines = (fade: number) => [
  { id: 'ld', type: 'connect', members: ['b2', 'b4', 'b5', 'b3'], mode: 'open', color: '#FFFFFF', width: 0.35, reveal: { at: 0, fade } },
  { id: 'lm', type: 'connect', members: ['b7', 'b6', 'b8', 'b11'], mode: 'open', color: '#FFFFFF', width: 0.35, reveal: { at: 0, fade } },
];
const mf1 = prep(board(mfEnts, [
  { hold: 0.5, pos: { ...mfDef, ...mfAtt }, ball: { type: 'carry', owner: 'a6' }, ann: lines(0.4) },
  { dur: 1.4, hold: 0.3, pos: { b7: { x: 74, y: 14 }, b6: { x: 74, y: 28 }, b8: { x: 74, y: 40 }, b11: { x: 74, y: 54 }, a10: { x: 81, y: 34 } }, ball: { type: 'carry', owner: 'a6' },
    ann: [...keep(lines(0)), { id: 'gap', type: 'zone', shape: 'rect', points: [{ x: 76, y: 10 }, { x: 87, y: 58 }], fill: C.no, opacity: 0.25, border: C.no, reveal: { at: 0.5, fade: 0.4 } }] },
  { dur: 0.9, hold: MF.s1 - MF.intro - 0.5 - 1.7 - 0.9, ball: { type: 'pass', from: 'a6', to: 'a10' },
    ann: [...keep(lines(0)), { id: 'gap', type: 'zone', shape: 'rect', points: [{ x: 76, y: 10 }, { x: 87, y: 58 }], fill: C.no, opacity: 0.25, border: C.no, reveal: { at: 0, fade: 0 } }] },
]), cam(58, 10, 48), BASE);
// S2: chi riceve tra le linee, e girato
const mfAfter: Pos = { ...mfDef, b7: { x: 74, y: 14 }, b6: { x: 74, y: 28 }, b8: { x: 74, y: 40 }, b11: { x: 74, y: 54 }, ...mfAtt, a10: { x: 81, y: 34 }, ball: { x: 81.6, y: 34 } };
const mf2 = prep(board(mfEnts, [
  { hold: 0.4, pos: mfAfter, ball: { type: 'carry', owner: 'a10' }, ann: [...keep(lines(0)), { id: 's10', type: 'spotlight', target: 'a10', style: 'focus', reveal: { at: 0, fade: 0.3 } }] },
  { dur: 1.3, hold: MF.s2 - MF.s1 - 0.4 - 1.3, pos: { a10: { x: 86, y: 36 } }, ball: { type: 'carry', owner: 'a10' },
    ann: [...keep(lines(0)), { id: 's10', type: 'spotlight', target: 'a10', style: 'focus', reveal: { at: 0, fade: 0 } },
      { id: 'g', type: 'text', at: { x: 80, y: 44 }, text: 'GIRATO VERSO LA PORTA', size: 'm', reveal: { at: 0.4, fade: 0.3 } },
      { id: 'pt', type: 'arrow', style: 'dribble', from: { x: 81, y: 34 }, to: { x: 88, y: 36 }, reveal: { at: 0, fade: 0.5, mode: 'draw' } }] },
]), cam(58, 10, 48), BASE);
// S3: dove recupera palla: le palle recuperate compaiono una alla volta, quasi tutte in alto
const recs = [[86, 20], [80, 40], [90, 47], [83, 30], [77, 16], [88, 34], [52, 40]];
const mf3 = prep(board([], [
  { hold: 0.3, pos: {}, ann: [
    { id: 'hz', type: 'zone', shape: 'rect', points: [{ x: 70, y: 1 }, { x: 104, y: 67 }], fill: C.amber, opacity: 0.16, border: C.amber, reveal: { at: 0, fade: 0.4 } },
    { id: 'ht', type: 'text', at: { x: 99, y: 6 }, text: 'ALTA', size: 'l', reveal: { at: 0, fade: 0.4 } },
    { id: 'lt', type: 'text', at: { x: 40, y: 6 }, text: 'BASSA', size: 'l', reveal: { at: 0, fade: 0.4 } }] },
  { dur: 3.0, hold: MF.s3 - MF.s2 - 3.3, ann: [
    ...keep([{ id: 'hz', type: 'zone', shape: 'rect', points: [{ x: 70, y: 1 }, { x: 104, y: 67 }], fill: C.amber, opacity: 0.16, border: C.amber },
      { id: 'ht', type: 'text', at: { x: 99, y: 6 }, text: 'ALTA', size: 'l' }, { id: 'lt', type: 'text', at: { x: 40, y: 6 }, text: 'BASSA', size: 'l' }]),
    ...recs.map(([x, y], i) => ({ id: 'r' + i, type: 'text', at: { x, y }, text: '×', size: 'l', reveal: { at: i / recs.length, fade: 0.2 } }))] },
]), cam(32, 0, 68), BASE);

const mfEnd = (ctx: any, t: number) => {
  chip(ctx, 'Match analyst certificato FIGC', C.amber, 60, 560, fadeIn(t, 0));
  bigTitle(ctx, 'Ogni settimana una partita letta così.', 'partita', 760, 128, fadeIn(t, 0.2));
  bigTitle(ctx, 'Segui la pagina', 'Segui', 1300, 96, fadeIn(t, 3.6));
  ctx.save(); ctx.globalAlpha = fadeIn(t, 1.0); ctx.font = "500 36px Inter"; ctx.fillStyle = C.muted; ctx.fillText('Lavagne fatte con Trama Board', 60, 1720); ctx.restore();
  mark(ctx, 60, 1760, 42, fadeIn(t, 0.8));
  subtitle(ctx, mfSubs, MF.s3 + t);
};
const mfSubs: Sub[] = [
  [0, 1.82, 'Domenica guardi la partita.', 'partita.'],
  [2.21, 4.12, 'Un match analyst guarda altro.', 'guarda altro.'],
  [4.63, 8.34, 'Le distanze tra i reparti: se si allungano, lì si passa.', 'distanze reparti:'],
  [8.78, 12.47, 'Chi riceve tra le linee: girato verso la porta, o di spalle.', 'tra linee:'],
  [12.85, 17.84, 'Dove la squadra recupera palla: alta o bassa, ti dice tutto del suo allenatore.', 'recupera palla:'],
];
const manifesto = reel([
  { from: 0, to: MF.intro, series: 'Match analyst FIGC', title: 'Cosa guarda un match analyst?', hi: 'match analyst', doc: mf0, big: true },
  { from: MF.intro, to: MF.s1, series: 'Cosa guarda', title: '1 · Le distanze tra i reparti', hi: '1', doc: mf1 },
  { from: MF.s1, to: MF.s2, series: 'Cosa guarda', title: '2 · Chi riceve tra le linee', hi: '2', doc: mf2 },
  { from: MF.s2, to: MF.s3, series: 'Cosa guarda', title: '3 · Dove recupera palla', hi: '3', doc: mf3 },
  { from: MF.s3, to: MF.end, series: '', title: '', hi: '', card: mfEnd },
], mfSubs);

// ---------- render ----------
fs.mkdirSync('out', { recursive: true });
const which = process.argv[2] ?? 'all';
async function go(name: string, segs: Segment[], peeks: number[], voice: string) {
  const { total, stills } = await render(segs, `out/${name}-video.mp4`, peeks);
  fs.writeFileSync(`out/events-${name}.json`, JSON.stringify({ total, ev: [{ t: 0, s: `vo:${voice}` }] }));
  Object.entries(stills).forEach(([k, b]) => fs.writeFileSync(`out/${name}-peek-${parseFloat(k).toFixed(1)}.png`, b));
  console.log(name, total.toFixed(2));
}
if (which === 'all' || which === 'lazio') await go('lazio', lazio, [1.5, 4.4, 8.5, 12.5, 16, 20.5, 23, 26.5, 31], 'voci/lazio.mp3');
if (which === 'all' || which === 'manifesto') await go('manifesto', manifesto, [1.0, 4.3, 7.5, 11.5, 16.5, 21, 26], 'voci/manifesto.mp3');

// covers 9:16 for the reels: title on its own band, the board below framed so nothing is cut;
// everything that matters sits inside the 3:4 crop of the grid (y 240–1680)
function reelCover(file: string, series: string, words: string, hi: string, src: any, drop: string[] = []) {
  const doc = JSON.parse(JSON.stringify(src));
  // cover: only the core of the action, no written labels on the pitch
  doc.entities = doc.entities.filter((e: any) => !drop.includes(e.id));
  doc.phases.forEach((p: any) => { drop.forEach((d) => delete p.positions[d]); p.annotations = (p.annotations ?? []).filter((a: any) => a.type !== 'text'); });
  const box = { x: 0, y: 820, w: W, h: 820 };
  frameAll(doc, box, 8);
  const c = createCanvas(W, H); const x: any = c.getContext('2d'); x.fillStyle = C.bg; x.fillRect(0, 0, W, H);
  drawBoard(x, doc, docLen(doc), box);
  chip(x, series, C.amber, 60, 290);
  mark(x, W - 230, 292, 36);
  bigTitle(x, words, hi, 480, 140);
  fs.writeFileSync(`out/${file}`, c.toBuffer('image/png'));
}
// Lazio: dedicated scene with clear spacing (tight marking, but no discs touching)
const lzCover = prep(board([...B(['4', '5', '6', '8']), ...A(['9', '8', '10', '6']), { id: 'ball' }], [
  { hold: 1, pos: { b4: { x: 93, y: 23 }, b5: { x: 93, y: 45 }, b6: { x: 87, y: 29 }, b8: { x: 85, y: 47 }, a9: { x: 90, y: 17 }, a8: { x: 82, y: 33.5 }, a10: { x: 80, y: 44 }, a6: { x: 73, y: 35 }, ball: { x: 82.7, y: 33.5 } },
    ball: { type: 'carry', owner: 'a8' },
    ann: [
      { id: 'rec', type: 'zone', shape: 'ellipse', points: [{ x: 77, y: 28 }, { x: 87, y: 39 }], fill: C.amber, opacity: 0.28, border: C.amber },
      { id: 'go', type: 'arrow', style: 'dribble', from: { x: 83.5, y: 33.5 }, to: { x: 96, y: 35 } },
    ] },
]), null, LAZIO);
reelCover('copertina-reel-lazio.png', 'Come gioca', 'Perché la Lazio non perde mai?', 'Lazio', lzCover);
reelCover('copertina-reel-manifesto.png', 'Match analyst FIGC', 'Cosa guarda un match analyst?', 'match analyst', mf1, ['a7', 'a11']);
