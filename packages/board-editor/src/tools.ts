/** Editor tools (§7.1) and their keyboard shortcuts (§7.2: 1–9). */
import type { NewEntity } from "@trama/board-core";
import { it } from "./it";

export type ArrowStyle = "pass" | "run" | "dribble" | "press" | "long";

export type Tool =
  | { kind: "select" }
  | { kind: "entity"; entity: NewEntity }
  | { kind: "arrow"; style: ArrowStyle }
  | { kind: "pass" }
  | { kind: "zone"; shape: "rect" | "ellipse" | "polygon" }
  | { kind: "line" }
  | { kind: "text" }
  | { kind: "spotlight" };

export interface ToolDef {
  id: string;
  label: string;
  group: keyof typeof it.groups;
  tool: Tool;
  /** Digit shortcut, if any. */
  key?: string;
}

export const TOOLS: ToolDef[] = [
  { id: "select", label: it.tools.select, group: "select", tool: { kind: "select" }, key: "1" },
  {
    id: "playerA",
    label: it.tools.playerA,
    group: "players",
    tool: { kind: "entity", entity: { kind: "player", team: "A" } },
    key: "2",
  },
  {
    id: "playerB",
    label: it.tools.playerB,
    group: "players",
    tool: { kind: "entity", entity: { kind: "player", team: "B" } },
    key: "3",
  },
  {
    id: "jolly",
    label: it.tools.jolly,
    group: "players",
    tool: { kind: "entity", entity: { kind: "player", team: "N" } },
    key: "4",
  },
  {
    id: "goalkeeper",
    label: it.tools.goalkeeper,
    group: "players",
    tool: { kind: "entity", entity: { kind: "goalkeeper", team: "A" } },
    key: "5",
  },
  { id: "ball", label: it.tools.ball, group: "players", tool: { kind: "entity", entity: { kind: "ball" } }, key: "6" },
  {
    id: "cone",
    label: it.tools.cone,
    group: "equipment",
    tool: { kind: "entity", entity: { kind: "cone" } },
    key: "7",
  },
  { id: "marker", label: it.tools.marker, group: "equipment", tool: { kind: "entity", entity: { kind: "marker" } } },
  { id: "pole", label: it.tools.pole, group: "equipment", tool: { kind: "entity", entity: { kind: "pole" } } },
  {
    id: "mannequin",
    label: it.tools.mannequin,
    group: "equipment",
    tool: { kind: "entity", entity: { kind: "mannequin" } },
  },
  { id: "ladder", label: it.tools.ladder, group: "equipment", tool: { kind: "entity", entity: { kind: "ladder" } } },
  { id: "hurdle", label: it.tools.hurdle, group: "equipment", tool: { kind: "entity", entity: { kind: "hurdle" } } },
  {
    id: "goal",
    label: it.tools.goal,
    group: "equipment",
    tool: { kind: "entity", entity: { kind: "goal", rotation: 0 } },
  },
  {
    id: "minigoal",
    label: it.tools.minigoal,
    group: "equipment",
    tool: { kind: "entity", entity: { kind: "minigoal", rotation: 0 } },
  },
  { id: "run", label: it.tools.run, group: "arrows", tool: { kind: "arrow", style: "run" }, key: "8" },
  { id: "pass", label: it.tools.pass, group: "arrows", tool: { kind: "pass" }, key: "9" },
  { id: "dribble", label: it.tools.dribble, group: "arrows", tool: { kind: "arrow", style: "dribble" } },
  { id: "arrowPass", label: it.tools.arrowPass, group: "arrows", tool: { kind: "arrow", style: "pass" } },
  { id: "press", label: it.tools.press, group: "arrows", tool: { kind: "arrow", style: "press" } },
  { id: "long", label: it.tools.long, group: "arrows", tool: { kind: "arrow", style: "long" } },
  { id: "zoneRect", label: it.tools.zoneRect, group: "shapes", tool: { kind: "zone", shape: "rect" } },
  { id: "zoneEllipse", label: it.tools.zoneEllipse, group: "shapes", tool: { kind: "zone", shape: "ellipse" } },
  { id: "zonePolygon", label: it.tools.zonePolygon, group: "shapes", tool: { kind: "zone", shape: "polygon" } },
  { id: "line", label: it.tools.line, group: "shapes", tool: { kind: "line" } },
  { id: "text", label: it.tools.text, group: "shapes", tool: { kind: "text" } },
  { id: "spotlight", label: it.tools.spotlight, group: "shapes", tool: { kind: "spotlight" } },
];

export const toolById = (id: string): ToolDef | undefined => TOOLS.find((t) => t.id === id);
export const toolByKey = (key: string): ToolDef | undefined => TOOLS.find((t) => t.key === key);
