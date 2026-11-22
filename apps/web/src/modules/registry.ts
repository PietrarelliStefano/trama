/**
 * Modules of the one app (docs/ARCHITETTURA.md A3): each lives in src/modules/<module>, is loaded only
 * when opened, and appears in the navigation only when the organisation has a right on it.
 * Squad, calendar and attendance are the core, not a module (they show with any active module).
 */
import type { Module } from "@trama/plans";
import { lazy, type ComponentType, type LazyExoticComponent } from "react";
import { it } from "../it";

export interface ModuleEntry {
  module: Module;
  /** Route without the leading `#/`. */
  route: string;
  label: string;
  page: LazyExoticComponent<ComponentType>;
}

export const MODULES: readonly ModuleEntry[] = [
  {
    module: "board",
    route: "",
    label: it.nav.boards,
    page: lazy(() => import("./board/Home").then((m) => ({ default: m.Home }))),
  },
  { module: "train", route: "settimana", label: it.nav.week, page: lazy(() => import("./train/TrainPage")) },
  { module: "squad", route: "partite", label: it.nav.matchday, page: lazy(() => import("./squad/SquadPage")) },
];

/** The module of a route (`#/settimana` → train), or null. */
export function moduleOfRoute(hash: string): ModuleEntry | null {
  const path = hash.replace(/^#\/?/, "").split(/[/?]/)[0] ?? "";
  return MODULES.find((m) => m.route === path) ?? null;
}
