/** Starting points for a new board (§7.3, criterion 1). */
import {
  boardWithFormations,
  createBoard,
  parseBoard,
  setPitch,
  type BoardDoc,
  type FormationKey,
} from "@trama/board-core";

export type Template =
  | { kind: "full" }
  | { kind: "formations"; a: FormationKey; b: FormationKey }
  | { kind: "half" }
  | { kind: "rect"; w: number; h: number }
  | { kind: "import"; json: string };

/** A new, valid board from a template (throws on an invalid imported file). */
export function fromTemplate(t: Template, title: string): BoardDoc {
  switch (t.kind) {
    case "full":
      return createBoard({ title });
    case "formations":
      return boardWithFormations(t.a, t.b, { title });
    case "half":
      return setPitch(createBoard({ title }), { kind: "half", w: 52.5, h: 68 });
    case "rect": {
      // §2: delimited spaces from 5×4 to 110×75 m; the long side runs along x.
      const w = Math.min(110, Math.max(5, Math.max(t.w, t.h)));
      const h = Math.min(75, Math.max(4, Math.min(t.w, t.h)));
      return setPitch(createBoard({ title }), { kind: "rect", w, h, marks: "none", surface: "stripes" });
    }
    case "import": {
      const doc = parseBoard(t.json);
      return title.trim() ? { ...doc, title } : doc;
    }
  }
}
