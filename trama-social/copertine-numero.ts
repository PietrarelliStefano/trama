// Copertine «numero + domanda + tre icone» per i tre post del lancio, nei colori della squadra (o prato se non c'è squadra).
// Reel 9:16 con tutto dentro il ritaglio 3:4 della griglia (y 240–1680); carosello 4:5.
import fs from 'node:fs';
import { createCanvas, Path2D } from '@napi-rs/canvas';
import { W, H, C, mark } from './lib.ts';

const LUCIDE = '/home/claude/tw/node_modules/.pnpm/lucide-react@1.66.0_@types+react@18.3.31_react@18.3.1/node_modules/lucide-react/dist/esm/icons';
async function icon(name: string) { return (await import(`${LUCIDE}/${name}.mjs`)).__iconData.node as [string, any][]; }
function drawIcon(ctx: any, nodes: [string, any][], x: number, y: number, size: number, color: string) {
  ctx.save(); ctx.translate(x, y); ctx.scale(size / 24, size / 24);
  ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const [tag, a] of nodes) {
    ctx.beginPath();
    if (tag === 'path') { ctx.stroke(new Path2D(a.d)); continue; }
    if (tag === 'circle') ctx.arc(+a.cx, +a.cy, +a.r, 0, Math.PI * 2);
    if (tag === 'line') { ctx.moveTo(+a.x1, +a.y1); ctx.lineTo(+a.x2, +a.y2); }
    if (tag === 'rect') ctx.rect(+a.x, +a.y, +a.width, +a.height);
    if (tag === 'polyline' || tag === 'polygon') { const p = a.points.trim().split(/[\s,]+/).map(Number); ctx.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]); if (tag === 'polygon') ctx.closePath(); }
    ctx.stroke();
  }
  ctx.restore();
}

interface Palette { chipBg?: string; chipText?: string; bg: string; stripes?: boolean; num: string; word: string; sub: string; title: string; hi: string; hiBand?: string; ring: string; icon: string; label: string }
interface Cover { file: string; w: number; h: number; top: number; compact?: boolean; series: string; num: string; word: string; sub: string; title: [string, string][]; icons: [string, string[]][]; p: Palette; scroll?: boolean }

async function cover(cv: Cover) {
  const c = createCanvas(cv.w, cv.h); const x: any = c.getContext('2d'); const p = cv.p; const T = cv.top;
  x.fillStyle = p.bg; x.fillRect(0, 0, cv.w, cv.h);
  if (p.stripes) for (let i = 0; i * 160 < cv.h; i++) { x.fillStyle = i % 2 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.06)'; x.fillRect(0, i * 160, cv.w, 160); }
  // chip + mark
  x.save(); x.font = "800 40px 'Barlow Condensed'"; const s = cv.series.toUpperCase(); const cw = x.measureText(s).width + 38;
  x.fillStyle = p.chipBg ?? C.amber; x.beginPath(); x.moveTo(60, T); x.lineTo(60 + cw, T); x.lineTo(48 + cw, T + 52); x.lineTo(60, T + 52); x.fill();
  x.fillStyle = p.chipText ?? '#0F1215'; x.fillText(s, 77, T + 41); x.restore();
  mark(x, cv.w - 230, T + 2, 36);
  const L = cv.compact ? { nf: 520, nb: 540, wb: 350, sb: 430, t1: 700, tl: 124, ic: 880 } : { nf: 620, nb: 640, wb: 410, sb: 500, t1: 800, tl: 132, ic: 1020 };
  // number + word
  x.save(); x.font = `800 ${L.nf}px 'Barlow Condensed Italic'`; x.fillStyle = p.num; x.fillText(cv.num, 40, T + L.nb); const nw = x.measureText(cv.num).width; x.restore();
  const wx = Math.max(360, 40 + nw + 30);
  x.save(); x.font = "800 150px 'Barlow Condensed Italic'"; x.fillStyle = p.word; x.fillText(cv.word, wx, T + L.wb); x.restore();
  x.save(); x.font = "700 56px Inter"; x.fillStyle = p.sub; x.fillText(cv.sub, wx + 6, T + L.sb); x.restore();
  // title: two lines, a word can be highlighted (on a band when the background is light)
  x.save(); x.font = "800 118px 'Barlow Condensed Italic'";
  cv.title.forEach(([line, hi], li) => {
    const y = T + L.t1 + li * L.tl; let px = 60;
    for (const w of line.split(' ')) {
      const ww = x.measureText(w).width, isHi = !!hi && hi.split(' ').includes(w.replace(/[?.!,:'’]/g, ''));
      if (isHi && p.hiBand) { x.fillStyle = p.hiBand; x.beginPath(); x.moveTo(px - 14, y - 106); x.lineTo(px + ww + 30, y - 106); x.lineTo(px + ww + 12, y + 12); x.lineTo(px - 32, y + 12); x.fill(); }
      x.fillStyle = isHi ? p.hi : p.title; x.fillText(w, px, y); px += x.measureText(w + ' ').width;
    }
  });
  x.restore();
  // three icons
  const top = T + L.ic;
  for (let i = 0; i < 3; i++) {
    const cx = 60 + i * 340;
    x.save(); x.strokeStyle = p.ring; x.lineWidth = 5; x.beginPath(); x.arc(cx + 80, top + 80, 74, 0, Math.PI * 2); x.stroke(); x.restore();
    drawIcon(x, await icon(cv.icons[i]![0]), cx + 36, top + 36, 88, p.icon);
    x.save(); x.font = "800 50px 'Barlow Condensed'"; x.fillStyle = p.label; x.textAlign = 'center';
    cv.icons[i]![1].forEach((l, k) => x.fillText(l, cx + 80, top + 222 + k * 50)); x.restore();
  }
  if (cv.scroll) { x.save(); x.font = "800 34px 'Barlow Condensed'"; x.fillStyle = p.label; x.fillText('SCORRI', cv.w - 160, cv.h - 46); x.restore(); }
  fs.writeFileSync(`out/${cv.file}`, c.toBuffer('image/png'));
}

const NAVY = '#0B2239', CELESTE = '#8FD3F4';
const lazio: Palette = { bg: CELESTE, num: NAVY, word: NAVY, sub: '#1E4E7A', title: NAVY, hi: '#FFFFFF', hiBand: NAVY, ring: NAVY, icon: NAVY, label: NAVY };
const frosinone: Palette = { chipBg: NAVY, chipText: '#FFFFFF', bg: '#F2D23C', num: '#1F4FA8', word: NAVY, sub: '#1F4FA8', title: NAVY, hi: '#FFFFFF', hiBand: '#1F4FA8', ring: NAVY, icon: NAVY, label: NAVY };
const prato: Palette = { bg: '#2E7D3E', stripes: true, num: C.amber, word: '#FFFFFF', sub: C.amber, title: '#FFFFFF', hi: C.amber, ring: '#FFFFFF', icon: '#FFFFFF', label: '#FFFFFF' };

await cover({ file: 'cover-lazio.png', w: W, h: H, top: 290, series: 'Come gioca', num: '0', word: 'SCONFITTE', sub: 'in 14 giornate',
  title: [['PERCHÉ LA LAZIO', 'LAZIO'], ['NON PERDE MAI?', '']], icons: [['zap', ['NON', 'ASPETTA']], ['shuffle', ['NESSUN', 'POSTO FISSO']], ['users', ['SEGNANO', 'IN TANTI']]], p: lazio });
await cover({ file: 'cover-manifesto.png', w: W, h: H, top: 290, series: 'Match analyst FIGC', num: '3', word: 'COSE', sub: 'che in partita non vedi',
  title: [['COSA GUARDA UN', ''], ['MATCH ANALYST?', 'MATCH ANALYST']], icons: [['ruler', ['DISTANZE TRA', 'I REPARTI']], ['eye', ['CHI RICEVE', 'TRA LE LINEE']], ['target', ['DOVE', 'RECUPERA']]], p: prato });
await cover({ file: 'cover-frosinone.png', w: W, h: 1350, top: 70, compact: true, series: 'Il segreto', num: '4', word: 'GOL', sub: "all'Inter (finita 4-4)",
  title: [['IL SEGRETO DEL', ''], ['FROSINONE', 'FROSINONE']], icons: [['crosshair', ['PRESSING', 'ALTO']], ['refresh-cw', ['RIAGGRESSIONE', 'IMMEDIATA']], ['arrow-up-to-line', ['SQUADRA', 'CORTA']]], p: frosinone, scroll: true });
if (process.argv[2] === 'brand') {
  const accent = (num: string, hi: string): Palette => ({ bg: '#2E7D3E', stripes: true, num, word: '#FFFFFF', sub: num, title: '#FFFFFF', hi, ring: '#FFFFFF', icon: '#FFFFFF', label: '#FFFFFF' });
  await cover({ file: 'b-cover-lazio.png', w: W, h: H, top: 290, series: 'Come gioca', num: '0', word: 'SCONFITTE', sub: 'in 14 giornate',
    title: [['PERCHÉ LA LAZIO', 'LAZIO'], ['NON PERDE MAI?', '']], icons: [['zap', ['NON', 'ASPETTA']], ['shuffle', ['NESSUN', 'POSTO FISSO']], ['users', ['SEGNANO', 'IN TANTI']]], p: accent(CELESTE, CELESTE) });
  await cover({ file: 'b-cover-frosinone.png', w: W, h: 1350, top: 70, compact: true, series: 'Il segreto', num: '4', word: 'GOL', sub: "all'Inter (finita 4-4)",
    title: [['IL SEGRETO DEL', ''], ['FROSINONE', 'FROSINONE']], icons: [['crosshair', ['PRESSING', 'ALTO']], ['refresh-cw', ['RIAGGRESSIONE', 'IMMEDIATA']], ['arrow-up-to-line', ['SQUADRA', 'CORTA']]], p: accent('#F2D23C', '#F2D23C'), scroll: true });
}
if (process.argv[2] === 'chiaro') {
  // variant C: light editorial background, dark text, team colour on the number and the name, brand amber on the chip
  const INK = '#15171A';
  const light = (num: string): Palette => ({ bg: '#F3F1EA', num, word: INK, sub: '#5B5F66', title: INK, hi: num, ring: INK, icon: INK, label: INK });
  await cover({ file: 'c-cover-lazio.png', w: W, h: H, top: 290, series: 'Come gioca', num: '0', word: 'SCONFITTE', sub: 'in 14 giornate',
    title: [['PERCHÉ LA LAZIO', 'LAZIO'], ['NON PERDE MAI?', '']], icons: [['zap', ['NON', 'ASPETTA']], ['shuffle', ['NESSUN', 'POSTO FISSO']], ['users', ['SEGNANO', 'IN TANTI']]], p: light('#3BA7DC') });
  await cover({ file: 'c-cover-frosinone.png', w: W, h: 1350, top: 70, compact: true, series: 'Il segreto', num: '4', word: 'GOL', sub: "all'Inter (finita 4-4)",
    title: [['IL SEGRETO DEL', ''], ['FROSINONE', 'FROSINONE']], icons: [['crosshair', ['PRESSING', 'ALTO']], ['refresh-cw', ['RIAGGRESSIONE', 'IMMEDIATA']], ['arrow-up-to-line', ['SQUADRA', 'CORTA']]], p: light('#E0B400'), scroll: true });
  await cover({ file: 'c-cover-manifesto.png', w: W, h: H, top: 290, series: 'Match analyst FIGC', num: '3', word: 'COSE', sub: 'che in partita non vedi',
    title: [['COSA GUARDA UN', ''], ['MATCH ANALYST?', 'MATCH ANALYST']], icons: [['ruler', ['DISTANZE TRA', 'I REPARTI']], ['eye', ['CHI RICEVE', 'TRA LE LINEE']], ['target', ['DOVE', 'RECUPERA']]], p: light('#2E8B57') });
}
console.log('ok');
