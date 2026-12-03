/**
 * Video cards and banner of the export (STATO block B), drawn as in MatchMind's montage
 * (`app/src/editor/graphics.ts`: `drawTitleCard`, `drawLineupCard`, `drawBanner`) but inside the
 * export frame of any aspect: 16:9 uses MatchMind's 1920×1080 layout, square and tall frames
 * stack the same pieces. Fonts and colours from docs/BRAND.md (`@trama/tokens`).
 *
 * No `ctx.letterSpacing` (missing in Safari/WKWebView): spaced headings are drawn letter by letter.
 */
import {
  DEFAULT_TEAMS,
  FORMATION_KEYS,
  formationPositions,
  type BoardDoc,
  type TeamId,
  type Vec,
} from "@trama/board-core";
import { luminance, type Ctx2D } from "@trama/board-render";
import { card, cut, field, font, ui, wordmarkPaths } from "@trama/tokens";
import { fitText, type Measure } from "./caption";
import { it } from "./it";
import type { Box } from "./layout";
import { mix, type ExportLook } from "./theme";

// ── Fonts ───────────────────────────────────────────────────────────────────

const DISPLAY = (size: number) => `700 ${size}px ${font.display}`;
const HEAVY = (size: number) => `800 ${size}px ${font.display}`;
const TEXT = (size: number) => `400 ${size}px ${font.text}`;
/** Identity 3.0 (BRAND §13, I4): titles, team and player names in Archivo, as typed; Barlow stays for the
 * Regia bars (eyebrow, numbered banner) and the figures. */
const TITLE = (size: number) => `700 ${size}px ${font.title}`;
const TEXT_BOLD = (size: number) => `600 ${size}px ${font.text}`;

/** Fonts used by cards and banner, to load before the first frame. */
export const CARD_FONTS = [DISPLAY(40), HEAVY(40), TEXT(40), TEXT_BOLD(40), TITLE(40)];

const measurer =
  (ctx: Ctx2D, style: (size: number) => string): Measure =>
  (text, size) => {
    ctx.font = style(size);
    return ctx.measureText(text).width;
  };

/**
 * A broadcast bar (BRAND §10 «Regia»): a filled block with the right edge cut diagonally by `c`.
 */
export function cutBar(ctx: Ctx2D, x: number, y: number, w: number, h: number, c: number): void {
  const k = Math.max(0, Math.min(c, w));
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + w, y);
  ctx.lineTo(x + w - k, y + h);
  ctx.lineTo(x, y + h);
  ctx.closePath();
  ctx.fill();
}

/** Letter by letter with a gap (no `ctx.letterSpacing`). Returns where it ends. */
function fillSpaced(ctx: Ctx2D, text: string, x: number, y: number, gap: number): number {
  let at = x;
  for (const ch of text) {
    ctx.fillText(ch, at, y);
    at += ctx.measureText(ch).width + gap;
  }
  return at;
}

/** Cuts a line that does not fit, with «…». */
function fitted(ctx: Ctx2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let end = text.length;
  while (end > 0 && ctx.measureText(`${text.slice(0, end)}…`).width > maxWidth) end -= 1;
  return `${text.slice(0, end).trimEnd()}…`;
}

/** Largest size up to `size` at which every line fits the width. */
function sizeToFit(ctx: Ctx2D, style: (size: number) => string, lines: string[], size: number, maxWidth: number) {
  ctx.font = style(size);
  const widest = Math.max(1, ...lines.map((l) => ctx.measureText(l).width));
  return widest > maxWidth ? (size * maxWidth) / widest : size;
}

/** The crest inside a box, centred, keeping its proportions. */
function drawCrest(ctx: Ctx2D, look: ExportLook, cx: number, cy: number, maxW: number, maxH: number, shadow = 0) {
  if (!look.logo || !look.logoSize) return;
  const fit = Math.min(maxW / look.logoSize.width, maxH / look.logoSize.height);
  const [w, h] = [look.logoSize.width * fit, look.logoSize.height * fit];
  ctx.save();
  if (shadow) {
    // A shadow detaches a crest whose border has the colour of the block behind.
    ctx.shadowColor = card.shadow;
    ctx.shadowBlur = shadow;
    ctx.shadowOffsetY = shadow / 4;
  }
  ctx.drawImage(look.logo, cx - w / 2, cy - h / 2, w, h);
  ctx.restore();
}

/**
 * The TRAMA wordmark block (BRAND e1: small, in a corner): the amber plate cut on the right and the letters, `h` px
 * tall from (`x`, `y`). Returns its width. The letters need `Path2D` (every browser and worker; not Node's tests).
 */
export function drawWordmark(ctx: Ctx2D, x: number, y: number, h: number): number {
  const k = h / wordmarkPaths.height;
  ctx.save();
  ctx.setTransform(k, 0, 0, k, x, y);
  ctx.globalAlpha = 1;
  ctx.fillStyle = ui.dark.accent;
  ctx.beginPath();
  wordmarkPaths.plate.split(" ").forEach((pair, i) => {
    const [px, py] = pair.split(",").map(Number) as [number, number];
    if (i) ctx.lineTo(px, py);
    else ctx.moveTo(px, py);
  });
  ctx.closePath();
  ctx.fill();
  if (typeof Path2D !== "undefined") {
    ctx.translate(wordmarkPaths.at.x, wordmarkPaths.at.y);
    ctx.fillStyle = ui.dark.accentInk;
    ctx.fill(new Path2D(wordmarkPaths.letters));
  }
  ctx.restore();
  return wordmarkPaths.width * k;
}

/** Height of the wordmark on cards, in px at 1080 (short side). */
const MARK_H = 40;

/** The wordmark in the bottom-right corner of a card. */
const cornerMark = (ctx: Ctx2D, w: number, h: number, s: number) => {
  const mh = MARK_H * s;
  drawWordmark(
    ctx,
    w - 0.06 * Math.min(w, h) - (wordmarkPaths.width / wordmarkPaths.height) * mh,
    h - 0.05 * Math.min(w, h) - mh,
    mh,
  );
};

/** Whether a frame is laid out like MatchMind's 16:9 or stacked (square and tall frames). */
const isWide = (w: number, h: number) => w / h >= 1.4;

/** The club colour as text on the dark background: a too dark one is lifted until it reads. */
const accentText = (look: ExportLook) =>
  luminance(look.accent) < 0.2 ? mix(look.accent, card.lift, 0.45) : look.accent;

// ── Title card ──────────────────────────────────────────────────────────────

export interface TitleCardInfo {
  /** Small spaced heading: the club, the team, «Lavagna tattica». */
  eyebrow: string;
  /** The board's title, large. */
  title: string;
  /** In the club colour under the title (e.g. «4-3-3 contro 4-4-2»). */
  subtitle: string;
  /** A sentence or two. */
  text: string;
}

/** The name of a team when it was given one (not «Squadra A»/«Squadra B»), else "". */
export function teamName(doc: Pick<BoardDoc, "teams">, id: Exclude<TeamId, "N">): string {
  const name = doc.teams.find((t) => t.id === id)?.name.trim() ?? "";
  return name === DEFAULT_TEAMS[id].name ? "" : name;
}

/** The title card of a board: its title, the teams when named, the number of phases. */
export function titleCardOf(doc: Pick<BoardDoc, "title" | "teams" | "phases">): TitleCardInfo {
  const [a, b] = [teamName(doc, "A"), teamName(doc, "B")];
  return {
    eyebrow: a || it.cards.eyebrow,
    title: doc.title.trim() || it.cards.untitled,
    subtitle: a && b ? it.cards.versus(a, b) : "",
    text: it.cards.phases(doc.phases.length - 1),
  };
}

/** The opening card, opaque, filling the whole frame. */
export function drawTitleCard(ctx: Ctx2D, info: TitleCardInfo, w: number, h: number, look: ExportLook): void {
  const wide = isWide(w, h);
  const s = Math.min(w, h) / 1080;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.fillStyle = look.background;
  ctx.fillRect(0, 0, w, h);
  cornerMark(ctx, w, h, s);

  // Wide: texts in the left column, crest on the right (MatchMind). Stacked: crest on top, texts below.
  // Either way the block of texts (and crest) is centred vertically.
  const left = (wide ? 120 / 1920 : 0.09) * w;
  const column = wide ? (860 / 1920) * w : w - 2 * left;
  const title = fitText(info.title, column, (wide ? 170 : 136) * s, measurer(ctx, TITLE), 2, 0.4);
  const sub = info.subtitle.trim() ? fitText(info.subtitle, column, 72 * s, measurer(ctx, TITLE), 2, 0.5) : null;
  const body = info.text.trim() ? fitText(info.text, column, 30 * s, measurer(ctx, TEXT), 2, 0.7) : null;
  const titleLine = title.fontSize * 0.95;
  // Vertical steps from one baseline to the next.
  const toTitle = 50 * s + title.fontSize * 0.8;
  const titleRows = (title.lines.length - 1) * titleLine;
  const toSub = sub ? 30 * s + sub.fontSize * 0.85 : 0;
  const subRows = sub ? (sub.lines.length - 1) * sub.fontSize * 0.95 : 0;
  const toBody = body ? 56 * s + body.fontSize * 0.6 : 0;
  const bodyRows = body ? (body.lines.length - 1) * body.fontSize * 1.4 : 0;
  // From the top of the eyebrow (about 24 px above its baseline) to the last baseline.
  const textH = 24 * s + toTitle + titleRows + toSub + subRows + toBody + bodyRows;

  let y: number;
  if (wide) {
    if (look.logo) drawCrest(ctx, look, (1428.5 / 1920) * w, h * 0.47, (823 / 1920) * w, h * 0.5);
    y = Math.max(h * 0.08, (h - textH) / 2) + 24 * s;
  } else {
    const crestH = look.logo ? Math.min(h * 0.24, w * 0.42) : 0;
    const gap = look.logo ? 80 * s : 0;
    const top = Math.max(h * 0.06, (h - crestH - gap - textH) / 2);
    if (look.logo) drawCrest(ctx, look, w / 2, top + crestH / 2, w * 0.6, crestH);
    y = top + crestH + gap + 24 * s;
  }

  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  // Eyebrow: a short bar in the club colour and the spaced heading.
  ctx.fillStyle = look.accent;
  cutBar(ctx, left, y - 16 * s, 56 * s, 10 * s, cut.sm * s);
  ctx.fillStyle = card.eyebrow;
  ctx.font = DISPLAY(30 * s);
  fillSpaced(ctx, fitted(ctx, info.eyebrow.toUpperCase(), column - 76 * s), left + 76 * s, y, 5.2 * s);

  // Title: large, two lines at most, then smaller.
  y += toTitle;
  ctx.fillStyle = card.title;
  ctx.font = TITLE(title.fontSize);
  title.lines.forEach((line, k) => ctx.fillText(line, left, y + k * titleLine));
  y += titleRows;

  if (sub) {
    y += toSub;
    ctx.fillStyle = accentText(look);
    ctx.font = TITLE(sub.fontSize);
    sub.lines.forEach((line, k) => ctx.fillText(line, left, y + k * sub.fontSize * 0.95));
    y += subRows;
  }

  if (body) {
    y += 56 * s;
    ctx.fillStyle = card.rule;
    ctx.fillRect(left, y - 30 * s, Math.min(column, 800 * s), Math.max(1, s));
    y += body.fontSize * 0.6;
    ctx.fillStyle = card.body;
    ctx.font = TEXT(body.fontSize);
    body.lines.forEach((line, k) => ctx.fillText(line, left, y + k * body.fontSize * 1.4));
  }
  ctx.restore();
}

// ── Line-up card ────────────────────────────────────────────────────────────

export interface LineupStarter {
  /** Shirt number as written on the disc (may be empty). */
  number: string;
  /** Name under the disc (may be empty). */
  name: string;
  /** Share of the pitch from the own goal line (0) to the other (1). */
  x: number;
  /** Share of the pitch from the team's left touchline (0) to its right (1). */
  y: number;
}

export interface LineupInfo {
  team: string;
  /** Small heading: «Formazione». */
  label: string;
  /** «4-3-3», or empty when it cannot be read from the positions. */
  formation: string;
  starters: LineupStarter[];
}

/** Where the keeper and the most advanced player stand on the card (as in MatchMind). */
const BACK_X = 0.07;
const FRONT_X = 0.87;
/** Players closer than this along the pitch (metres) are one line of the formation. */
const SAME_LINE_M = 4;

/** Average distance (m) under which the players stand in one of BoardMind's formations. */
const FORMATION_MATCH_M = 3;

/** Mean distance from each point of `a` to the nearest of `b`. */
const nearest = (a: Vec[], b: Vec[]) =>
  a.reduce((sum, p) => sum + Math.min(...b.map((q) => Math.hypot(p.x - q.x, p.y - q.y))), 0) / a.length;

/**
 * The formation of eleven players seen as team A (x from its own goal, y from its left), e.g.
 * «4-3-3»: one of BoardMind's formations when they stand in it (moved a little is fine),
 * otherwise the lines of the outfield players from the back; empty unless there are eleven.
 */
export function formationOf(players: Vec[], pitch: { w: number; h: number }): string {
  if (players.length !== 11) return "";
  let best = { key: "", cost: Infinity };
  for (const key of FORMATION_KEYS) {
    const spots = formationPositions(key, "A", pitch);
    const cost = Math.max(nearest(players, spots), nearest(spots, players));
    if (cost < best.cost) best = { key, cost };
  }
  if (best.cost < FORMATION_MATCH_M) return best.key;
  const outfield = players
    .map((p) => p.x)
    .sort((a, b) => a - b)
    .slice(1);
  const lines: number[] = [1];
  for (let i = 1; i < outfield.length; i++) {
    if (outfield[i]! - outfield[i - 1]! > SAME_LINE_M) lines.push(1);
    else lines[lines.length - 1]! += 1;
  }
  return lines.length >= 2 && lines.length <= 5 ? lines.join("-") : "";
}

/**
 * The line-up of a team from the positions of a phase (the first by default), as the team sees
 * it: attacking towards the other goal, left touchline on its left. The places are stretched
 * over the card's whole pitch, like MatchMind does.
 */
export function lineupOf(doc: BoardDoc, team: Exclude<TeamId, "N">, phaseIndex = 0): LineupInfo {
  const { w: length, h: width } = doc.pitch;
  const positions = doc.phases[phaseIndex]?.positions ?? {};
  // Team B attacks towards x = 0: turned round so that it too goes from its goal to the other.
  const people = doc.entities
    .filter((e) => (e.kind === "player" || e.kind === "goalkeeper") && e.team === team && positions[e.id])
    .map((e) => {
      const p = positions[e.id]!;
      const along = team === "A" ? p.x : length - p.x;
      const across = team === "A" ? p.y : width - p.y;
      return { e, along, across };
    })
    .sort((a, b) => a.along - b.along || a.across - b.across);
  const alongs = people.map((p) => p.along);
  const [min, max] = [Math.min(...alongs), Math.max(...alongs)];
  return {
    team: doc.teams.find((x) => x.id === team)?.name.trim() || DEFAULT_TEAMS[team].name,
    label: it.cards.lineup,
    formation: formationOf(
      people.map((p) => ({ x: p.along, y: p.across })),
      doc.pitch,
    ),
    starters: people.map(({ e, along, across }) => ({
      number: e.label?.trim() ?? "",
      name: e.labelBottom?.trim() ?? "",
      x: max > min ? BACK_X + ((along - min) / (max - min)) * (FRONT_X - BACK_X) : 0.5,
      // A little closer together: the names hang under the discs and must stay off the touchline.
      y: 0.48 + (across / width - 0.5) * 0.9,
    })),
  };
}

/** Pitch box of the card and its direction: tall frames (4:5, 9:16) attack upwards, the others right. */
export function lineupPitch(w: number, h: number): Box & { upright: boolean } {
  const s = Math.min(w, h) / 1080;
  // 16:9: MatchMind's own box in the 1920 × 1080 frame.
  if (isWide(w, h))
    return { x: (120 / 1920) * w, y: (236 / 1080) * h, w: (1680 / 1920) * w, h: (764 / 1080) * h, upright: false };
  const upright = h / w >= 1.2;
  const top = 250 * s;
  const bottom = 70 * s;
  const side = 0.06 * w;
  const availW = w - 2 * side;
  const availH = h - top - bottom;
  // About the real proportions (68 × 105), within the room left under the header.
  const ratio = upright ? 0.7 : 1 / 0.7;
  const pw = Math.min(availW, availH * ratio);
  const ph = Math.min(availH, pw / ratio);
  return { x: (w - pw) / 2, y: top + (availH - ph) / 2, w: pw, h: ph, upright };
}

/** A point of the card from shares of the pitch (along, across). */
function onPitch(p: ReturnType<typeof lineupPitch>, along: number, across: number): [number, number] {
  return p.upright ? [p.x + across * p.w, p.y + (1 - along) * p.h] : [p.x + along * p.w, p.y + across * p.h];
}

/** The card's pitch: the Trama pitch (BRAND §13), dark grass without stripes and thin chalk lines. */
function drawLineupPitch(ctx: Ctx2D, p: ReturnType<typeof lineupPitch>, s: number) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(p.x, p.y, p.w, p.h);
  ctx.clip();
  ctx.fillStyle = field.trama.grass;
  ctx.fillRect(p.x, p.y, p.w, p.h);
  ctx.strokeStyle = field.trama.line;
  ctx.fillStyle = field.trama.line;
  ctx.lineWidth = Math.max(1, 2 * s);
  // Inside a margin; lengths follow the drawn length, widths the drawn width (not to scale).
  const m = 22 * s;
  const [len, wid] = p.upright ? [p.h - 2 * m, p.w - 2 * m] : [p.w - 2 * m, p.h - 2 * m];
  const [ma, mc] = [len / 105, wid / 68];
  // Local frame: `a` along (px from the own goal line), `c` across (px from the left touchline).
  const at = (a: number, c: number): [number, number] =>
    p.upright ? [p.x + m + c, p.y + m + len - a] : [p.x + m + a, p.y + m + c];
  const poly = (pts: Array<[number, number]>, close = false) => {
    ctx.beginPath();
    pts.forEach(([a, c], i) => (i ? ctx.lineTo(...at(a, c)) : ctx.moveTo(...at(a, c))));
    if (close) ctx.closePath();
    ctx.stroke();
  };
  const rect = (a0: number, c0: number, a1: number, c1: number) =>
    poly(
      [
        [a0, c0],
        [a1, c0],
        [a1, c1],
        [a0, c1],
      ],
      true,
    );
  const arc = (a: number, c: number, r: number, from = 0, to = Math.PI * 2, keep?: (a: number) => boolean) => {
    const pts: Array<[number, number]> = [];
    for (let k = 0; k <= 48; k++) {
      const t = from + ((to - from) * k) / 48;
      const pa = a + r * Math.cos(t);
      if (!keep || keep(pa)) pts.push([pa, c + r * Math.sin(t)]);
    }
    if (pts.length > 1) poly(pts);
  };
  const dot = (a: number, c: number, r: number) => {
    ctx.beginPath();
    ctx.arc(...at(a, c), r, 0, Math.PI * 2);
    ctx.fill();
  };
  const cc = wid / 2;
  rect(0, 0, len, wid);
  poly([
    [len / 2, 0],
    [len / 2, wid],
  ]);
  arc(len / 2, cc, 9.15 * mc);
  dot(len / 2, cc, 4 * s);
  for (const end of [0, len]) {
    const dir = end === 0 ? 1 : -1;
    rect(end, cc - 20.16 * mc, end + dir * 16.5 * ma, cc + 20.16 * mc);
    rect(end, cc - 9.16 * mc, end + dir * 5.5 * ma, cc + 9.16 * mc);
    const spot = end + dir * 11 * ma;
    dot(spot, cc, 3.5 * s);
    // The arc outside the box only.
    const edge = end + dir * 16.5 * ma;
    arc(spot, cc, 9.15 * mc, 0, Math.PI * 2, (a) => (dir === 1 ? a >= edge : a <= edge));
  }
  ctx.restore();
}

/** Disc radius and name size on the card, in px at 1080 (short side). */
const LINEUP_DISC = 37;
const LINEUP_NAME = 31;

/** The line-up card, opaque, filling the whole frame. */
export function drawLineupCard(ctx: Ctx2D, c: LineupInfo, w: number, h: number, look: ExportLook): void {
  const s = Math.min(w, h) / 1080;
  const wide = isWide(w, h);
  const p = lineupPitch(w, h);
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.fillStyle = look.background;
  ctx.fillRect(0, 0, w, h);
  cornerMark(ctx, w, h, s);

  // Header: crest, heading and team on the left; the formation on the right, over the pitch's end.
  ctx.textBaseline = "alphabetic";
  const crestSize = (wide ? 124 : 110) * s;
  const headerMid = wide ? 130 * s : 125 * s;
  if (look.logo) drawCrest(ctx, look, p.x + crestSize / 2, headerMid, crestSize, crestSize);
  const textX = look.logo ? p.x + crestSize + 32 * s : p.x;
  const accent = look.club ? accentText(look) : card.title;
  const right = p.x + p.w;
  ctx.fillStyle = look.accent;
  cutBar(ctx, textX, headerMid - 46 * s, 56 * s, 10 * s, cut.sm * s);
  ctx.textAlign = "left";
  ctx.fillStyle = card.eyebrow;
  ctx.font = DISPLAY(30 * s);
  fillSpaced(ctx, c.label.toUpperCase(), textX + 76 * s, headerMid - 30 * s, 5.2 * s);

  const formationSize = (wide ? 104 : 88) * s;
  ctx.font = HEAVY(formationSize);
  const formationWidth = c.formation ? ctx.measureText(c.formation).width : 0;
  ctx.textAlign = "right";
  ctx.fillStyle = accent;
  if (c.formation) ctx.fillText(c.formation, right, headerMid + 66 * s);

  const team = c.team;
  ctx.textAlign = "left";
  ctx.fillStyle = card.title;
  const room = right - formationWidth - textX - (c.formation ? 40 * s : 0);
  ctx.font = TITLE(sizeToFit(ctx, TITLE, [team], (wide ? 80 : 68) * s, Math.max(1, room)));
  ctx.fillText(team, textX, headerMid + 66 * s);

  drawLineupPitch(ctx, p, s);

  // The eleven: in the club colour, or as team A of the Trama pitch without one (amber is for the brand and the match).
  const r = LINEUP_DISC * s;
  const disc = look.club ? look.accent : field.trama.teamA;
  const ink = look.club ? (luminance(look.accent) > 0.3 ? look.background : card.lift) : field.trama.teamAText;
  // A disc of a very light club colour gets a dark rim, the others the chalk ring: it stands out from the grass.
  const rim = !look.club ? field.trama.ring : luminance(look.accent) > 0.7 ? card.rimDark : card.rimLight;
  const at = c.starters.map((pl) => {
    const [cx, cy] = onPitch(p, pl.x, pl.y);
    return { pl, cx, cy };
  });
  const nameWidth = measurer(ctx, TITLE);
  for (const { pl, cx, cy } of at) {
    ctx.save();
    ctx.shadowColor = card.shadow;
    ctx.shadowBlur = 10 * s;
    ctx.shadowOffsetY = 3 * s;
    ctx.fillStyle = disc;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = rim;
    ctx.lineWidth = 3 * s;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
    if (pl.number) {
      const digits = pl.number.slice(0, 3);
      ctx.textAlign = "center";
      ctx.fillStyle = ink;
      ctx.font = HEAVY((digits.length > 2 ? 34 : 44) * s);
      ctx.fillText(digits, cx, cy + (digits.length > 2 ? 12 : 15.5) * s);
    }
    if (!pl.name) continue;
    // As wide as the gap to whoever stands beside at the same height, never over the pitch's edge.
    let room = Math.min(260 * s, 2 * Math.min(cx - p.x, p.x + p.w - cx) - 12 * s);
    for (const o of at)
      if (o.pl !== pl && Math.abs(o.cy - cy) < r + LINEUP_NAME * s) room = Math.min(room, Math.abs(o.cx - cx) - 14 * s);
    const fit = fitText(pl.name, Math.max(60 * s, room), LINEUP_NAME * s * 0.9, nameWidth, 2, 0.66);
    const lineH = fit.fontSize * 1.02;
    // Under the disc (also past the pitch's edge, inside the frame); above it when there is no room.
    const below = cy + r + 12 * s + lineH * fit.lines.length <= Math.min(h - 24 * s, p.y + p.h + 40 * s);
    const first = below ? cy + r + 8 * s + fit.fontSize * 0.86 : cy - r - 12 * s - lineH * (fit.lines.length - 1);
    ctx.save();
    ctx.textAlign = "center";
    ctx.font = TITLE(fit.fontSize);
    ctx.shadowColor = card.shadow;
    ctx.shadowBlur = 6 * s;
    ctx.shadowOffsetY = 1 * s;
    ctx.fillStyle = card.title;
    fit.lines.forEach((line, k) => ctx.fillText(line, cx, first + k * lineH));
    ctx.restore();
  }
  ctx.restore();
}

// ── Banner ──────────────────────────────────────────────────────────────────

export interface BannerInfo {
  /** Number of the phase, as in the editor («Fase 0» is the starting position). */
  number: number;
  /** The heading of the band (the board's title). */
  title: string;
  /** The phase caption, under the heading. */
  text: string;
  /** Written in the left block when there is no crest. */
  team: string;
  /** Length of the phase in seconds (movement and pause), shown under the number. */
  seconds?: number;
}

/** «4,5 s», Italian decimals. */
const secondsText = (v: number) => `${(Math.round(v * 10) / 10).toString().replace(".", ",")} s`;

/**
 * The band along the bottom (MatchMind's 120 px at 1080p) in the «Regia» language (BRAND §10): crest on a
 * club-colour bar cut on the right, title and caption on the dark bar, and on the right the phase box,
 * the number on the light block with the phase length on an amber bar under it. Sizes follow the height.
 */
export function drawBanner(ctx: Ctx2D, info: BannerInfo, box: Box, look: ExportLook): void {
  const { x, y, w, h } = box;
  const u = h / 120;
  const block = Math.min(162 * u, w * 0.2);
  const c = cut.lg * u;
  const box2 = Math.min(150 * u, w * 0.16);
  const timeH = info.seconds !== undefined ? 30 * u : 0;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.fillStyle = look.background;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = look.accent;
  cutBar(ctx, x, y, block + c, h, c);
  // Phase box: light block with the number, amber bar with the length.
  ctx.fillStyle = card.phaseBlock;
  cutBar(ctx, x + w - box2, y, box2, h - timeH, timeH ? 0 : c);
  if (timeH) {
    ctx.fillStyle = look.accent;
    cutBar(ctx, x + w - box2, y + h - timeH, box2, timeH, c * 0.6);
  }

  ctx.textBaseline = "alphabetic";
  if (look.logo) drawCrest(ctx, look, x + block / 2, y + h / 2, block * 0.78, 96 * u, 8 * u);
  else if (info.team.trim()) {
    // No crest: the name, shrunk to fit and never cut.
    const team = info.team.trim().toUpperCase();
    ctx.textAlign = "center";
    ctx.fillStyle = look.onAccent;
    ctx.font = DISPLAY(sizeToFit(ctx, DISPLAY, [team], 34 * u, block * 0.86));
    ctx.fillText(team, x + block / 2, y + h - 48 * u);
  }

  const textX = x + block + c + 40 * u;
  const textW = Math.max(1, w - block - c - box2 - 80 * u);
  ctx.textAlign = "left";
  ctx.fillStyle = card.title;
  // Smaller (down to 70 %) before cutting; with no caption the title sits in the middle of the band.
  const heading = info.title.toUpperCase();
  ctx.font = HEAVY(Math.max(52 * u * 0.7, sizeToFit(ctx, HEAVY, [heading], 52 * u, textW)));
  ctx.fillText(fitted(ctx, heading, textW), textX, y + h - (info.text ? 56 : 42) * u);
  if (info.text) {
    ctx.fillStyle = card.body;
    ctx.font = TEXT(22 * u);
    ctx.fillText(fitted(ctx, info.text, textW), textX, y + h - 24 * u);
  }

  ctx.textAlign = "center";
  ctx.fillStyle = card.phaseInk;
  const digits = String(info.number).padStart(2, "0");
  const numberH = h - timeH;
  ctx.font = HEAVY(sizeToFit(ctx, HEAVY, [digits], (timeH ? 70 : 88) * u, box2 * 0.8));
  ctx.fillText(digits, x + w - box2 / 2, y + numberH / 2 + (timeH ? 24 : 30) * u);
  if (timeH) {
    ctx.fillStyle = look.onAccent;
    ctx.font = DISPLAY(20 * u);
    ctx.fillText(secondsText(info.seconds!), x + w - box2 / 2 - c * 0.3, y + h - 8 * u);
  }
  ctx.restore();
}

// ── Phase strip (BRAND e1) ──────────────────────────────────────────────────

export interface PhaseStripInfo {
  /** Number of the phase, as in the editor. */
  number: number;
  /** What the phase is about, as typed (Archivo, not uppercase); empty for the number alone. */
  text: string;
}

/**
 * The phase strip of the e1 frame (BRAND e1, identity 3.0): the number on a light block, then a dark bar cut on the
 * right, as long as its text, with what the phase is about in Archivo as typed. Sizes follow the height.
 */
export function drawPhaseStrip(ctx: Ctx2D, info: PhaseStripInfo, box: Box): void {
  const { x, y, w, h } = box;
  const blockW = Math.round(h * 1.3);
  const c = h * 0.38;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.fillStyle = card.phaseBlock;
  ctx.fillRect(x, y, blockW, h);
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "center";
  ctx.fillStyle = card.phaseInk;
  const digits = String(info.number).padStart(2, "0");
  ctx.font = HEAVY(sizeToFit(ctx, HEAVY, [digits], h * 0.66, blockW * 0.8));
  ctx.fillText(digits, x + blockW / 2, y + h * 0.75);
  const text = info.text.trim();
  if (text) {
    const pad = h * 0.36;
    const room = Math.max(1, w - blockW - 2 * pad - c);
    ctx.font = TITLE(Math.max(h * 0.42 * 0.75, sizeToFit(ctx, TITLE, [text], h * 0.42, room)));
    const line = fitted(ctx, text, room);
    const barW = Math.min(w - blockW, ctx.measureText(line).width + 2 * pad + c);
    ctx.fillStyle = card.bar;
    cutBar(ctx, x + blockW, y, barW, h, c);
    ctx.textAlign = "left";
    ctx.fillStyle = card.title;
    ctx.fillText(line, x + blockW + pad, y + h * 0.66);
  }
  ctx.restore();
}
