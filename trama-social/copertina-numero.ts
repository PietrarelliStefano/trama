// Copertina «numero + colori della squadra»: il dato enorme come gancio, i colori del club al posto dello stemma.
import fs from 'node:fs';
import { createCanvas } from '@napi-rs/canvas';
import { W, H, C, mark } from './lib.ts';
import { Path2D } from '@napi-rs/canvas';
const LUCIDE = '/home/claude/tw/node_modules/.pnpm/lucide-react@1.66.0_@types+react@18.3.31_react@18.3.1/node_modules/lucide-react/dist/esm/icons';
async function icon(name: string) { return (await import(`${LUCIDE}/${name}.mjs`)).__iconData.node as [string, any][]; }
// draws a lucide icon (24×24 stroke icon) at x,y with the given size and colour
function drawIcon(ctx: any, nodes: [string, any][], x: number, y: number, size: number, color: string) {
  ctx.save(); ctx.translate(x, y); ctx.scale(size / 24, size / 24);
  ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.fillStyle = 'transparent';
  for (const [tag, a] of nodes) {
    ctx.beginPath();
    if (tag === 'path') { ctx.stroke(new Path2D(a.d)); continue; }
    if (tag === 'circle') ctx.arc(+a.cx, +a.cy, +a.r, 0, Math.PI * 2);
    if (tag === 'line') { ctx.moveTo(+a.x1, +a.y1); ctx.lineTo(+a.x2, +a.y2); }
    if (tag === 'rect') ctx.rect(+a.x, +a.y, +a.width, +a.height);
    if (tag === 'polyline' || tag === 'polygon') { const pts = a.points.trim().split(/[\s,]+/).map(Number); ctx.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]); if (tag === 'polygon') ctx.closePath(); }
    ctx.stroke();
  }
  ctx.restore();
}

const CELESTE = '#8FD3F4', NAVY = '#0B2239';
const variant = process.argv[2] ?? 'celeste';
const P = variant === 'celeste'
  ? { bg: CELESTE, num: NAVY, word: NAVY, sub: '#1E4E7A', title: NAVY, hi: '#FFFFFF', ring: NAVY, icon: NAVY, label: NAVY, chipText: '#0F1215' }
  : { bg: '#2E7D3E', num: CELESTE, word: '#FFFFFF', sub: CELESTE, title: '#FFFFFF', hi: CELESTE, ring: CELESTE, icon: '#FFFFFF', label: '#FFFFFF', chipText: '#0F1215' };
const c = createCanvas(W, H); const x: any = c.getContext('2d');
x.fillStyle = P.bg; x.fillRect(0, 0, W, H);
if (variant === 'prato') { for (let i = 0; i < 12; i++) { x.fillStyle = i % 2 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.06)'; x.fillRect(0, i * 160, W, 160); } }

// chip + marchio (dentro il ritaglio 3:4 della griglia, y 240–1680)
x.save(); x.font = "800 40px 'Barlow Condensed'"; const s = 'COME GIOCA'; const cw = x.measureText(s).width + 38;
x.fillStyle = C.amber; x.beginPath(); x.moveTo(60, 290); x.lineTo(60 + cw, 290); x.lineTo(48 + cw, 342); x.lineTo(60, 342); x.fill();
x.fillStyle = '#0F1215'; x.fillText(s, 77, 331); x.restore();
mark(x, W - 230, 292, 36);

// il numero
x.save(); x.font = "800 620px 'Barlow Condensed Italic'"; x.fillStyle = P.num; x.fillText('0', 40, 930); x.restore();
x.save(); x.font = "800 150px 'Barlow Condensed Italic'"; x.fillStyle = P.word; x.fillText('SCONFITTE', 360, 700); x.restore();
x.save(); x.font = "700 56px Inter"; x.fillStyle = P.sub; x.fillText('in 14 giornate', 366, 790); x.restore();

// titolo
x.save(); x.font = "800 118px 'Barlow Condensed Italic'";
let px = 60; for (const w of ['PERCHÉ', 'LA', 'LAZIO']) {
  const ww = x.measureText(w).width;
  if (w === 'LAZIO' && variant === 'celeste') { // white word on a navy band, so it reads on the light background
    x.fillStyle = NAVY; x.beginPath(); x.moveTo(px - 14, 990); x.lineTo(px + ww + 34, 990); x.lineTo(px + ww + 14, 1114); x.lineTo(px - 34, 1114); x.fill();
  }
  x.fillStyle = w === 'LAZIO' ? P.hi : P.title; x.fillText(w, px, 1090); px += x.measureText(w + ' ').width;
}
x.fillStyle = P.title; x.fillText('NON PERDE MAI?', 60, 1200);
x.restore();

// i tre motivi del reel, come icone
const items: [string, string[]][] = [['zap', ['NON', 'ASPETTA']], ['shuffle', ['NESSUN', 'POSTO FISSO']], ['users', ['SEGNANO', 'IN TANTI']]];
for (let i = 0; i < 3; i++) {
  const cx = 60 + i * 340, top = 1310;
  x.save(); x.strokeStyle = P.ring; x.lineWidth = 5; x.beginPath(); x.arc(cx + 80, top + 80, 74, 0, Math.PI * 2); x.stroke(); x.restore();
  drawIcon(x, await icon(items[i]![0]), cx + 80 - 44, top + 80 - 44, 88, P.icon);
  x.save(); x.font = "800 50px 'Barlow Condensed'"; x.fillStyle = P.label;
  x.textAlign = 'center'; items[i]![1].forEach((l, k) => x.fillText(l, cx + 80, top + 222 + k * 50)); x.restore();
}

fs.writeFileSync(`out/copertina-reel-lazio-${variant}.png`, c.toBuffer('image/png'));
console.log('ok');
