// Camera that frames every player, the ball and every drawn mark with a margin, for a portrait box (the pitch is drawn rotated:
// the camera length `w` runs along the box height, the width `h` along the box width).
export function fitCamera(doc: any, box: { w: number; h: number }, margin = 6) {
  const xs: number[] = [], ys: number[] = [];
  let where: Record<string, { x: number; y: number }> = {};
  const add = (p: any) => {
    if (p && typeof p.entity === 'string' && where[p.entity]) p = { x: where[p.entity]!.x + (p.dx ?? 0), y: where[p.entity]!.y + (p.dy ?? 0) };
    if (p && typeof p.x === 'number' && typeof p.y === 'number') { xs.push(p.x); ys.push(p.y); }
  };
  for (const ph of doc.phases) {
    where = { ...where, ...(ph.positions ?? {}) };
    Object.values(ph.positions ?? {}).forEach(add);
    for (const a of ph.annotations ?? []) {
      add(a.from); add(a.to); add(a.at); (a.points ?? []).forEach(add);
      if (a.type === 'text' && a.at) { const n = a.text.length * 0.9; add({ ...a.at, dy: (a.at.dy ?? 0) - n }); add({ ...a.at, dy: (a.at.dy ?? 0) + n }); if (typeof a.at.x === 'number') { add({ x: a.at.x, y: a.at.y - n }); add({ x: a.at.x, y: a.at.y + n }); } }
    }
  }
  const x0 = Math.min(...xs) - margin, x1 = Math.max(...xs) + margin, y0 = Math.min(...ys) - margin, y1 = Math.max(...ys) + margin;
  const ratio = box.h / box.w; // camera length per unit of width
  let w = x1 - x0, h = y1 - y0;
  if (w / h < ratio) w = h * ratio; else h = w / ratio;
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  return { x: cx - w / 2, y: cy - h / 2, w, h };
}
export function frameAll(doc: any, box: { w: number; h: number }, margin = 6) {
  const cam = fitCamera(doc, box, margin);
  doc.phases.forEach((p: any) => { p.camera = { mode: 'frame', ...cam }; });
  return cam;
}
