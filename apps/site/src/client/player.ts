/**
 * The only script of the site (docs/PIANO_SITO.md S-d): turns each board of the page into `<trama-board-player>`
 * with the document written in the HTML, in place of the SVG of the first frame.
 */
import type { BoardDoc } from "@trama/board-core";
import { defineBoardPlayer, type BoardPlayerElement } from "@trama/board-player";

defineBoardPlayer();

for (const frame of document.querySelectorAll<HTMLElement>("figure.board-frame[data-board]")) {
  const source = document.getElementById(frame.dataset.board!);
  if (!source?.textContent) continue;
  const player = document.createElement("trama-board-player") as BoardPlayerElement;
  player.doc = JSON.parse(source.textContent) as BoardDoc;
  frame.querySelector(".board-preview")?.replaceWith(player);
  frame.dataset.ready = "";
}
