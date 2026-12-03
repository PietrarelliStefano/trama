/**
 * A board for a page of the site: the document migrated to the current format, the first frame as SVG (seen by
 * search engines and without JavaScript) and the numbers shown beside it. Pure: no DOM (board-core + board-render).
 */
import { migrate, phaseStart, sceneAt, totalDuration, type BoardDoc } from "@trama/board-core";
import { renderSvg } from "@trama/board-render";

export interface BoardView {
  doc: BoardDoc;
  svg: string;
  phases: number;
  seconds: number;
}

/** `null` when the stored document cannot be read (broken or from a newer version): the page answers 404. */
export function boardView(raw: unknown, label: string): BoardView | null {
  let doc: BoardDoc;
  try {
    doc = migrate(raw);
  } catch {
    return null;
  }
  return {
    doc,
    svg: renderSvg(sceneAt(doc, phaseStart(doc, 0)), { label }),
    phases: doc.phases.length,
    seconds: totalDuration(doc),
  };
}
