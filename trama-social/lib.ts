// Reel toolkit: Trama Board engine (board-core + board-export) drawn with @napi-rs/canvas, piped to ffmpeg.
import { createCanvas, GlobalFonts } from '@napi-rs/canvas';
import { spawn } from 'node:child_process';
import { createBoard, sceneAt, totalDuration, phaseStart } from '../packages/board-core/src/index.ts';
import { drawFrame } from '../packages/board-export/src/index.ts';

const P = new URL('../node_modules/.pnpm', import.meta.url).pathname;
GlobalFonts.registerFromPath(`${P}/@fontsource-variable+archivo@5.3.0/node_modules/@fontsource-variable/archivo/files/archivo-latin-wdth-normal.woff2`, 'Archivo');
GlobalFonts.registerFromPath(`${P}/@fontsource-variable+inter@5.3.0/node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2`, 'Inter');
for (const w of ['700', '800']) GlobalFonts.registerFromPath(`${P}/@fontsource+barlow-condensed@5.3.0/node_modules/@fontsource/barlow-condensed/files/barlow-condensed-latin-${w}-normal.woff2`, 'Barlow Condensed');
GlobalFonts.registerFromPath(`${P}/@fontsource+barlow-condensed@5.3.0/node_modules/@fontsource/barlow-condensed/files/barlow-condensed-latin-800-italic.woff2`, 'Barlow Condensed Italic');

export const W = 1080, H = 1920, FPS = 30;
export const C = {
  bg: '#111213', text: '#ECEBE6', muted: '#A9A69E', soft: '#CFCCC4', amber: '#E6AD46', amberInk: '#1D1503',
  rule: '#2E2F31', no: '#F2615C', yes: '#4DB582', chip: '#F2F4F6', bar: '#1B1C1E',
};
export const BOARD = { x: 0, y: 470, w: W, h: 860 };

export type Ctx = any;
export interface Segment { dur: number; draw: (ctx: Ctx, t: number) => void }

export const ease = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : 1 - Math.pow(1 - x, 3));
export const fadeIn = (t: number, at: number, d = 0.35) => ease((t - at) / d);

export function wrap(ctx: Ctx, text: string, maxW: number): string[] {
  const words = text.split(' '); const lines: string[] = []; let cur = '';
  for (const w of words) { const t = cur ? cur + ' ' + w : w; if (ctx.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; } else cur = t; }
  if (cur) lines.push(cur); return lines;
}
export function text(ctx: Ctx, s: string, x: number, y: number, font: string, color: string, maxW = 960, lh = 1.25, alpha = 1): number {
  ctx.save(); ctx.globalAlpha = alpha; ctx.font = font; ctx.fillStyle = color; ctx.textBaseline = 'alphabetic';
  const size = parseFloat(font.match(/(\d+)px/)![1]);
  const lines = wrap(ctx, s, maxW); lines.forEach((l, i) => ctx.fillText(l, x, y + i * size * lh)); ctx.restore();
  return y + lines.length * size * lh;
}
export function mark(ctx: Ctx, x: number, y: number, size = 34, alpha = 1) {
  ctx.save(); ctx.globalAlpha = alpha; ctx.font = `800 ${size}px 'Barlow Condensed Italic'`;
  const w = ctx.measureText('TRAMA').width + size * 1.3, h = size * 1.25, cut = size * 0.4;
  ctx.fillStyle = C.amber; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w - cut, y + h); ctx.lineTo(x, y + h); ctx.fill();
  ctx.fillStyle = C.amberInk; ctx.fillText('TRAMA', x + size * 0.45, y + h * 0.8); ctx.restore();
}
export function tag(ctx: Ctx, s: string, color: string, x: number, y: number, alpha: number) {
  ctx.save(); ctx.globalAlpha = alpha; ctx.font = "800 46px 'Barlow Condensed'"; const w = ctx.measureText(s).width + 44;
  ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w - 16, y + 62); ctx.lineTo(x, y + 62); ctx.fill();
  ctx.fillStyle = '#0F1215'; ctx.fillText(s, x + 18, y + 48); ctx.restore();
}

// ---------- boards ----------
type Pos = { x: number; y: number };
export interface PhaseSpec { dur?: number; hold?: number; pos?: Record<string, Pos>; ball?: any; ann?: any[] }
export function board(entities: { id: string; team?: 'A' | 'B' | 'N'; label?: string; kind?: string }[], phases: PhaseSpec[], camera?: { x: number; y: number; w: number; h: number }) {
  const doc: any = createBoard({ id: 'reel', title: '', now: '2026-12-03T00:00:00Z' });
  doc.entities = entities.map((e) => ({ kind: e.kind ?? (e.id === 'ball' ? 'ball' : 'player'), ...e }));
  let cur: Record<string, Pos> = {};
  doc.phases = phases.map((p, i) => {
    cur = { ...cur, ...(p.pos ?? {}) };
    const ph: any = { id: `f${i + 1}`, duration: i === 0 ? 0 : p.dur ?? 1, hold: p.hold ?? 0.6, positions: { ...cur }, annotations: p.ann ?? [] };
    if (p.ball) ph.ball = p.ball;
    if (camera) ph.camera = { mode: 'frame', ...camera };
    return ph;
  });
  doc.settings.aspect = '9:16';
  return doc;
}
export const docLen = (doc: any) => totalDuration(doc);
export const startOf = (doc: any, i: number) => phaseStart(doc, i);
export function drawBoard(ctx: Ctx, doc: any, t: number, box = BOARD, rotate = true) {
  const layout = { width: W, height: H, board: box, caption: null, title: null, banner: null, unit: W / 100 };
  ctx.save(); ctx.beginPath(); ctx.rect(box.x, box.y, box.w, box.h); ctx.clip();
  drawFrame(ctx, doc, sceneAt(doc, Math.max(0, Math.min(t, totalDuration(doc)))), layout as any, { rotate });
  ctx.restore();
}

// ---------- render ----------
export async function render(segments: Segment[], out: string, stillsAt: number[] = []) {
  const canvas = createCanvas(W, H); const ctx = canvas.getContext('2d') as Ctx;
  const total = segments.reduce((s, x) => s + x.dur, 0); const frames = Math.round(total * FPS);
  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${W}x${H}`, '-r', String(FPS), '-i', '-',
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '19', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] });
  const stills: Record<number, Buffer> = {};
  for (let f = 0; f < frames; f++) {
    const T = f / FPS; let acc = 0; let seg = segments[0]!, local = 0;
    for (const s of segments) { if (T < acc + s.dur) { seg = s; local = T - acc; break; } acc += s.dur; }
    ctx.save(); ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, H); seg.draw(ctx, local); ctx.restore();
    if (local < 0.18) { ctx.fillStyle = `rgba(17,18,19,${1 - local / 0.18})`; ctx.fillRect(0, 0, W, H); }
    const img = ctx.getImageData(0, 0, W, H);
    if (!ff.stdin.write(Buffer.from(img.data.buffer))) await new Promise((r) => ff.stdin.once('drain', r));
    for (const s of stillsAt) if (Math.abs(T - s) < 0.5 / FPS) stills[s] = canvas.toBuffer('image/png');
  }
  ff.stdin.end(); await new Promise((r) => ff.on('close', r));
  return { total, stills };
}
