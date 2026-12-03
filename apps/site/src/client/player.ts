/**
 * The board script of the site (docs/PIANO_SITO.md S-d): turns each board of the page into `<trama-board-player>`
 * with the document written in the HTML, in place of the SVG of the first frame. The home's action loops without
 * controls, and only while it is on screen; with «reduce motion» it stays on its first frame.
 */
import "./zodConfig";
import type { BoardDoc } from "@trama/board-core";
import { defineBoardPlayer, type BoardPlayerElement } from "@trama/board-player";

defineBoardPlayer();

const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
const players: BoardPlayerElement[] = [];
/** The player's own controls follow the site's theme (public/theme.js sets `data-theme`). */
const syncTheme = () => {
  const light = document.documentElement.dataset.theme === "light";
  for (const p of players) {
    if (light) p.setAttribute("theme", "light");
    else p.removeAttribute("theme");
  }
};
new MutationObserver(syncTheme).observe(document.documentElement, { attributeFilter: ["data-theme"] });

for (const frame of document.querySelectorAll<HTMLElement>("figure.board-frame[data-board]")) {
  const source = document.getElementById(frame.dataset.board!);
  if (!source?.textContent) continue;
  const loop = frame.dataset.loop !== undefined;
  if (loop && still) continue;
  const player = document.createElement("trama-board-player") as BoardPlayerElement;
  if (loop) {
    player.setAttribute("controls", "none");
    player.setAttribute("loop", "");
  }
  players.push(player);
  player.doc = JSON.parse(source.textContent) as BoardDoc;
  frame.querySelector(".board-preview")?.replaceWith(player);
  frame.dataset.ready = "";
  if (loop)
    new IntersectionObserver(([entry]) => (entry?.isIntersecting ? player.play() : player.pause())).observe(frame);
}
syncTheme();
