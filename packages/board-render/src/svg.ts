/** SVG backend: draw list → SVG string. No DOM needed (Node, workers, PDF pipelines). */
import type { Scene } from "@trama/board-core";
import { buildDrawList, type DrawOptions } from "./draw";
import { it } from "./it";
import { cropSquare, type DrawList, type Paint, type PathCmd, type Primitive } from "./primitives";

export interface SvgOptions extends DrawOptions {
  /** Width/height attributes; without them the SVG scales to its container. */
  width?: number;
  height?: number;
  /** Accessible name (aria-label). */
  label?: string;
}

/** Numbers with at most 2 decimals, without trailing zeros. */
export const fmt = (v: number): string => {
  const r = Math.round(v * 100) / 100;
  return Object.is(r, -0) ? "0" : String(r);
};

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export function pathData(d: readonly PathCmd[]): string {
  const parts: string[] = [];
  let cur: { x: number; y: number } | null = null;
  let start: { x: number; y: number } | null = null;
  for (const cmd of d) {
    switch (cmd.c) {
      case "M":
        parts.push(`M${fmt(cmd.x)} ${fmt(cmd.y)}`);
        cur = start = { x: cmd.x, y: cmd.y };
        break;
      case "L":
        parts.push(`L${fmt(cmd.x)} ${fmt(cmd.y)}`);
        cur = { x: cmd.x, y: cmd.y };
        break;
      case "Q":
        parts.push(`Q${fmt(cmd.cx)} ${fmt(cmd.cy)} ${fmt(cmd.x)} ${fmt(cmd.y)}`);
        cur = { x: cmd.x, y: cmd.y };
        break;
      case "A": {
        const sx = cmd.cx + cmd.r * Math.cos(cmd.a0);
        const sy = cmd.cy + cmd.r * Math.sin(cmd.a0);
        const ex = cmd.cx + cmd.r * Math.cos(cmd.a1);
        const ey = cmd.cy + cmd.r * Math.sin(cmd.a1);
        // Like canvas `arc`: a line joins the current point to the start of the arc.
        if (!cur) {
          parts.push(`M${fmt(sx)} ${fmt(sy)}`);
          start = { x: sx, y: sy };
        } else if (Math.hypot(cur.x - sx, cur.y - sy) > 1e-6) parts.push(`L${fmt(sx)} ${fmt(sy)}`);
        // Canvas sweeps from a0 to a1 in the drawing direction, wrapping around the circle: the angle covered is
        // (a1 − a0) mod 2π clockwise, (a0 − a1) mod 2π anticlockwise (not |a1 − a0|, which flips arcs across ±π).
        const TAU = 2 * Math.PI;
        const raw = cmd.ccw ? cmd.a0 - cmd.a1 : cmd.a1 - cmd.a0;
        const sweep = raw >= TAU ? TAU : ((raw % TAU) + TAU) % TAU;
        const large = sweep > Math.PI ? 1 : 0;
        parts.push(`A${fmt(cmd.r)} ${fmt(cmd.r)} 0 ${large} ${cmd.ccw ? 0 : 1} ${fmt(ex)} ${fmt(ey)}`);
        cur = { x: ex, y: ey };
        break;
      }
      case "Z":
        parts.push("Z");
        cur = start;
        break;
    }
  }
  return parts.join("");
}

function paint(p: Paint): string {
  let a = ` fill="${p.fill ?? "none"}"`;
  if (p.stroke) {
    a += ` stroke="${p.stroke}" stroke-width="${fmt(p.lw ?? 1)}"`;
    if (p.dash?.length) a += ` stroke-dasharray="${p.dash.map(fmt).join(" ")}"`;
    if (p.join) a += ` stroke-linejoin="${p.join}"`;
    if (p.cap) a += ` stroke-linecap="${p.cap}"`;
  }
  if (p.fillRule === "evenodd") a += ` fill-rule="evenodd"`;
  if (p.opacity !== undefined && p.opacity < 1) a += ` opacity="${fmt(p.opacity)}"`;
  return a;
}

/** Ids of the photo clips: unique in the page, where many SVGs (thumbnails) live side by side. */
let clipSeq = 0;

function primitive(p: Primitive): string {
  switch (p.t) {
    case "image": {
      if (!p.src.href) return "";
      const { sx, sy, side } = cropSquare(p.src, p.crop);
      const k = (2 * p.r) / side;
      const id = `trama-photo-${++clipSeq}`;
      const opacity = p.opacity !== undefined && p.opacity < 1 ? ` opacity="${fmt(p.opacity)}"` : "";
      return (
        `<clipPath id="${id}"><circle cx="${fmt(p.cx)}" cy="${fmt(p.cy)}" r="${fmt(p.r)}"/></clipPath>` +
        `<image href="${esc(p.src.href)}" x="${fmt(p.cx - p.r - sx * k)}" y="${fmt(p.cy - p.r - sy * k)}" ` +
        `width="${fmt(p.src.width * k)}" height="${fmt(p.src.height * k)}" preserveAspectRatio="none" ` +
        `clip-path="url(#${id})"${opacity}/>`
      );
    }
    case "rect":
      return `<rect x="${fmt(p.x)}" y="${fmt(p.y)}" width="${fmt(p.w)}" height="${fmt(p.h)}"${p.rx ? ` rx="${fmt(p.rx)}"` : ""}${paint(p)}/>`;
    case "circle":
      return `<circle cx="${fmt(p.cx)}" cy="${fmt(p.cy)}" r="${fmt(p.r)}"${paint(p)}/>`;
    case "ellipse":
      return `<ellipse cx="${fmt(p.cx)}" cy="${fmt(p.cy)}" rx="${fmt(p.rx)}" ry="${fmt(p.ry)}"${paint(p)}/>`;
    case "path":
      return `<path d="${pathData(p.d)}"${paint(p)}/>`;
    case "text":
      return (
        `<text x="${fmt(p.x)}" y="${fmt(p.y)}" font-size="${fmt(p.size)}" font-weight="${p.weight}" ` +
        `font-family="${esc(p.family)}" text-anchor="${p.anchor}" dominant-baseline="central"` +
        `${p.stroke ? ' paint-order="stroke"' : ""}${paint(p)}>${esc(p.text)}</text>`
      );
  }
}

export function drawListToSvg(list: DrawList, options: SvgOptions = {}): string {
  const { x, y, w, h } = list.view;
  const size = `${options.width ? ` width="${options.width}"` : ""}${options.height ? ` height="${options.height}"` : ""}`;
  const body = list.primitives.map(primitive).join("");
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${fmt(x)} ${fmt(y)} ${fmt(w)} ${fmt(h)}"${size} role="img" aria-label="${esc(options.label ?? it.boardLabel)}">` +
    `<rect x="${fmt(x)}" y="${fmt(y)}" width="${fmt(w)}" height="${fmt(h)}" fill="${list.background}"/>${body}</svg>`
  );
}

/** The scene as a standalone SVG document. */
export function renderSvg(scene: Scene, options: SvgOptions = {}): string {
  return drawListToSvg(buildDrawList(scene, options), options);
}
