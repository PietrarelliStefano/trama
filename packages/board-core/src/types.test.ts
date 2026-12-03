/**
 * Compile-time check (run by `pnpm typecheck`) that the types inferred from the schema are
 * exactly those of docs/BOARDMIND_PROGETTAZIONE.md §4. The interfaces below are copied from §4;
 * the only deliberate difference is `camera`, announced for v0.2 but not specified yet.
 */
import { describe, expectTypeOf, it } from "vitest";
import type * as T from "./types";

interface BoardDoc {
  schema: "board/4";
  id: string;
  title: string;
  pitch: Pitch;
  teams: Team[];
  entities: Entity[];
  phases: Phase[];
  settings: BoardSettings;
  meta: { createdAt: string; updatedAt: string; tags: string[]; locale: "it" };
}

interface Pitch {
  kind: "full" | "half" | "box" | "rect";
  w: number;
  h: number;
  surface: "grass" | "stripes" | "checker" | "plain" | "print" | "trama";
  marks: "standard" | "none";
  view: "top" | "tilted";
}

interface Team {
  id: "A" | "B" | "N";
  name: string;
  primary: string;
  secondary: string;
  text: string;
}

type EntityKind =
  | "player"
  | "goalkeeper"
  | "ball"
  | "cone"
  | "marker"
  | "pole"
  | "mannequin"
  | "ladder"
  | "hurdle"
  | "goal"
  | "minigoal";

interface Entity {
  id: string;
  kind: EntityKind;
  team?: "A" | "B" | "N";
  label?: string;
  labelTop?: string;
  labelBottom?: string;
  photo?: { asset: string; crop: { x: number; y: number; scale: number } };
  size?: number;
  color?: string;
  rosterRef?: string;
  rotation?: number;
}

interface Phase {
  id: string;
  duration: number;
  hold: number;
  positions: Record<string, Pos>;
  enter?: string[];
  exit?: string[];
  motion?: Record<string, Motion>;
  ball?: BallMotion;
  annotations: Annotation[];
  caption?: string;
  camera?:
    { mode: "fit" } | { mode: "ball"; zoom: number } | { mode: "frame"; x: number; y: number; w: number; h: number };
}

interface Pos {
  x: number;
  y: number;
  r?: number;
}

interface Motion {
  start?: number;
  end?: number;
  via?: { x: number; y: number };
  easing?: "linear" | "inOut" | "out";
}

type BallMotion =
  | { type: "carry"; owner: string }
  | { type: "pass"; from: string; to: string; lofted?: boolean; start?: number; end?: number }
  | { type: "free" };

type Annotation =
  | {
      id: string;
      type: "arrow";
      style: "pass" | "run" | "dribble" | "press" | "long";
      from: Anchor;
      to: Anchor;
      via?: { x: number; y: number };
      color?: string;
      width?: number;
      shadow?: boolean;
      reveal?: Reveal;
    }
  | {
      id: string;
      type: "zone";
      shape: "rect" | "ellipse" | "polygon";
      points: Anchor[];
      fill: string;
      opacity: number;
      pattern?: "solid" | "stripes";
      stripeGap?: number;
      border?: string;
      reveal?: Reveal;
    }
  | {
      id: string;
      type: "line";
      points: Anchor[];
      style: "solid" | "dashed";
      dashGap?: number;
      color?: string;
      width?: number;
      reveal?: Reveal;
    }
  | {
      id: string;
      type: "connect";
      members: string[];
      mode: "open" | "closed";
      color: string;
      width: number;
      fill?: string;
      reveal?: Reveal;
    }
  | { id: string; type: "text"; at: Anchor; text: string; size: "s" | "m" | "l"; reveal?: Reveal }
  | { id: string; type: "spotlight"; target: string; style?: "focus" | "lightShaft"; reveal?: Reveal };

type Anchor = { x: number; y: number } | { entity: string; dx?: number; dy?: number };

interface Reveal {
  at: number;
  fade: number;
  mode?: "fade" | "draw";
}

interface BoardSettings {
  playerSize: "s" | "m" | "l";
  showLabels: boolean;
  showTrails: boolean;
  brand?: { logo?: string; color?: string; watermark: boolean };
  aspect: "16:9" | "9:16" | "1:1" | "4:5";
}

/** Strict identity check (stricter than `expectTypeOf` on readonly/any/intersections). */
type Equal<X, Y> = (<V>() => V extends X ? 1 : 2) extends <V>() => V extends Y ? 1 : 2 ? true : false;
const exact = <X, Y>(ok: Equal<X, Y>): Equal<X, Y> => ok;

describe("types inferred from the schema match §4", () => {
  it("matches every type", () => {
    expectTypeOf<T.BoardDoc>().toEqualTypeOf<BoardDoc>();
    expectTypeOf<T.Pitch>().toEqualTypeOf<Pitch>();
    expectTypeOf<T.Team>().toEqualTypeOf<Team>();
    expectTypeOf<T.EntityKind>().toEqualTypeOf<EntityKind>();
    expectTypeOf<T.Entity>().toEqualTypeOf<Entity>();
    expectTypeOf<T.Phase>().toEqualTypeOf<Phase>();
    expectTypeOf<T.Pos>().toEqualTypeOf<Pos>();
    expectTypeOf<T.Motion>().toEqualTypeOf<Motion>();
    expectTypeOf<T.BallMotion>().toEqualTypeOf<BallMotion>();
    expectTypeOf<T.Annotation>().toEqualTypeOf<Annotation>();
    expectTypeOf<T.Anchor>().toEqualTypeOf<Anchor>();
    expectTypeOf<T.Reveal>().toEqualTypeOf<Reveal>();
    expectTypeOf<T.BoardSettings>().toEqualTypeOf<BoardSettings>();
  });

  it("matches exactly, optional fields included", () => {
    exact<T.BoardDoc, BoardDoc>(true);
    exact<T.Pitch, Pitch>(true);
    exact<T.Team, Team>(true);
    exact<T.EntityKind, EntityKind>(true);
    exact<T.Entity, Entity>(true);
    exact<T.Phase, Phase>(true);
    exact<T.Pos, Pos>(true);
    exact<T.Motion, Motion>(true);
    exact<T.BallMotion, BallMotion>(true);
    exact<T.Annotation, Annotation>(true);
    exact<T.Anchor, Anchor>(true);
    exact<T.Reveal, Reveal>(true);
    exact<T.BoardSettings, BoardSettings>(true);
  });

  it("keeps optional fields exact: absent is allowed, an explicit undefined is not", () => {
    // Neither check above can see `key?: T` vs `key?: T | undefined`: these lines can.
    // @ts-expect-error rotation must be a number when present
    const entity: T.Entity = { id: "c", kind: "cone", rotation: undefined };
    // @ts-expect-error ball must be a rule when present
    const phase: T.Phase = { id: "f", duration: 0, hold: 0, positions: {}, annotations: [], ball: undefined };
    // @ts-expect-error end must be a number when present
    const motion: T.Motion = { end: undefined };
    // @ts-expect-error brand must be an object when present
    const settings: T.BoardSettings = {
      playerSize: "m",
      showLabels: true,
      showTrails: false,
      aspect: "1:1",
      brand: undefined,
    };
    expectTypeOf([entity, phase, motion, settings]).not.toBeNever();
  });
});
