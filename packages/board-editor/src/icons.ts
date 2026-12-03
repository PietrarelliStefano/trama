import { field, font, pitchObjects } from "@trama/tokens";

/** Tool icons: tiny inline SVGs (24×24), drawn with currentColor where it makes sense. */

const svg = (body: string) =>
  `<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false">${body}</svg>`;

const disc = (fill: string, stroke: string = pitchObjects.white, text = "") =>
  svg(
    `<circle cx="12" cy="12" r="8" fill="${fill}" stroke="${stroke}" stroke-width="2"/>` +
      (text
        ? `<text x="12" y="16" font-size="10" font-weight="700" text-anchor="middle" fill="${pitchObjects.white}" font-family="${font.display}">${text}</text>`
        : ""),
  );

const arrow = (extra: string, color = "currentColor") =>
  svg(
    `<path d="M4 18 L18 6" stroke="${color}" stroke-width="2.2" fill="none" ${extra}/><path d="M19.5 4.5 L12.5 6.5 L17.5 11.5 Z" fill="${color}"/>`,
  );

export const ICONS: Record<string, string> = {
  formations: svg(
    '<rect x="3" y="4" width="18" height="16" rx="2" fill="none" stroke="currentColor" stroke-width="1.5" opacity=".6"/>' +
      [6, 10, 14, 18].map((x) => `<circle cx="${x}" cy="15" r="1.4" fill="currentColor"/>`).join("") +
      [8, 12, 16].map((x) => `<circle cx="${x}" cy="11" r="1.4" fill="currentColor"/>`).join("") +
      '<circle cx="12" cy="7" r="1.4" fill="currentColor"/>',
  ),
  panel: svg(
    '<rect x="3" y="4" width="18" height="16" rx="2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M9 4v16" stroke="currentColor" stroke-width="1.8"/>',
  ),
  edit: svg(
    '<path d="M4 20h4L19 9l-4-4L4 16v4z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>',
  ),
  select: svg('<path d="M6 3 L6 19 L10 15 L13 21 L15.5 20 L12.5 14 L18 14 Z" fill="currentColor"/>'),
  // The discs of the Trama pitch (BRAND §13), the default of new boards.
  playerA: disc(field.trama.teamA, field.trama.ring),
  playerB: disc(field.trama.teamB, field.trama.ring),
  jolly: disc(field.trama.teamN, field.trama.ring),
  goalkeeper: disc(pitchObjects.goalkeeper, pitchObjects.white, "P"),
  ball: svg(
    `<circle cx="12" cy="12" r="6" fill="${pitchObjects.white}" stroke="${pitchObjects.ballBorder}" stroke-width="1.6"/>`,
  ),
  cone: svg(
    `<path d="M12 4 L5 19 L19 19 Z" fill="${pitchObjects.cone}" stroke="${pitchObjects.coneBorder}" stroke-width="1.4"/>`,
  ),
  marker: svg(
    `<ellipse cx="12" cy="13" rx="8" ry="5" fill="${pitchObjects.marker}" stroke="${pitchObjects.coneBorder}" stroke-width="1.4"/>`,
  ),
  pole: svg(
    `<rect x="10.5" y="3" width="3" height="18" rx="1.5" fill="${pitchObjects.pole}" stroke="${pitchObjects.white}" stroke-width="1"/>`,
  ),
  mannequin: svg(
    '<circle cx="12" cy="6" r="3" fill="currentColor"/><rect x="7" y="10" width="10" height="11" rx="3" fill="currentColor"/>',
  ),
  ladder: svg(
    '<path d="M3 8 H21 M3 16 H21 M6 8 V16 M10 8 V16 M14 8 V16 M18 8 V16" stroke="currentColor" stroke-width="1.8"/>',
  ),
  hurdle: svg(
    '<path d="M5 9 H19 M7 9 V19 M17 9 V19" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>',
  ),
  goal: svg(
    '<path d="M3 18 V7 H21 V18" stroke="currentColor" stroke-width="2.2" fill="none"/><path d="M6 7 V18 M10 7 V18 M14 7 V18 M18 7 V18" stroke="currentColor" stroke-width="0.8" opacity="0.6"/>',
  ),
  minigoal: svg('<path d="M6 17 V10 H18 V17" stroke="currentColor" stroke-width="2.2" fill="none"/>'),
  run: arrow('stroke-dasharray="3 2.2"'),
  dribble: svg(
    '<path d="M4 18 L6 14 L9 15 L10 11 L13 12 L14 8 L17 9" stroke="currentColor" stroke-width="2" fill="none" stroke-linejoin="round"/><path d="M20 5 L13.5 7 L18 11.5 Z" fill="currentColor"/>',
  ),
  arrowPass: arrow(""),
  press: arrow("", pitchObjects.press),
  long: arrow('stroke-dasharray="6 2.5"'),
  pass: svg(
    `<circle cx="5" cy="18" r="3.2" fill="${field.trama.teamA}"/><circle cx="19" cy="6" r="3.2" fill="${field.trama.teamA}"/><path d="M7.5 16 L15.5 8.5" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="2.2" fill="${pitchObjects.white}" stroke="${pitchObjects.ballBorder}" stroke-width="1"/>`,
  ),
  zoneRect: svg(
    `<rect x="4" y="6" width="16" height="12" fill="${pitchObjects.zone}" fill-opacity="0.35" stroke="currentColor" stroke-width="1.8"/>`,
  ),
  zoneEllipse: svg(
    `<ellipse cx="12" cy="12" rx="9" ry="6" fill="${pitchObjects.zone}" fill-opacity="0.35" stroke="currentColor" stroke-width="1.8"/>`,
  ),
  zonePolygon: svg(
    `<path d="M4 16 L9 5 L19 8 L17 19 Z" fill="${pitchObjects.zone}" fill-opacity="0.35" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>`,
  ),
  line: svg(
    '<path d="M4 18 L20 6" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><circle cx="4" cy="18" r="2" fill="currentColor"/><circle cx="20" cy="6" r="2" fill="currentColor"/>',
  ),
  text: svg('<path d="M5 6 H19 M12 6 V19" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>'),
  spotlight: svg(
    `<circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="1.8" stroke-dasharray="3 2"/><circle cx="12" cy="12" r="3.5" fill="${field.trama.teamA}"/>`,
  ),
  undo: svg(
    '<path d="M9 7 L4 11 L9 15" stroke="currentColor" stroke-width="2" fill="none"/><path d="M4 11 H14 A5 5 0 0 1 14 21 H10" stroke="currentColor" stroke-width="2" fill="none"/>',
  ),
  redo: svg(
    '<path d="M15 7 L20 11 L15 15" stroke="currentColor" stroke-width="2" fill="none"/><path d="M20 11 H10 A5 5 0 0 0 10 21 H14" stroke="currentColor" stroke-width="2" fill="none"/>',
  ),
  play: svg('<path d="M7 4 L20 12 L7 20 Z" fill="currentColor"/>'),
  pause: svg('<path d="M7 4 H10.5 V20 H7 Z M13.5 4 H17 V20 H13.5 Z" fill="currentColor"/>'),
  plus: svg('<path d="M12 5 V19 M5 12 H19" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>'),
  minus: svg('<path d="M5 12 H19" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>'),
  fit: svg(
    '<path d="M4 9 V4 H9 M15 4 H20 V9 M20 15 V20 H15 M9 20 H4 V15" stroke="currentColor" stroke-width="2" fill="none"/>',
  ),
  copy: svg(
    '<rect x="8" y="8" width="11" height="11" rx="2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M5 15 V5 H15" stroke="currentColor" stroke-width="1.8" fill="none"/>',
  ),
  trash: svg(
    '<path d="M5 7 H19 M9 7 V4 H15 V7 M7 7 L8 20 H16 L17 7" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linejoin="round"/>',
  ),
  left: svg('<path d="M14 6 L8 12 L14 18" stroke="currentColor" stroke-width="2.2" fill="none"/>'),
  right: svg('<path d="M10 6 L16 12 L10 18" stroke="currentColor" stroke-width="2.2" fill="none"/>'),
  grid: svg('<path d="M4 9 H20 M4 15 H20 M9 4 V20 M15 4 V20" stroke="currentColor" stroke-width="1.4"/>'),
};
