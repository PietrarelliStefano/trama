/** Small pieces shared by the session's parts (plan 2.0, T6: SessionPanel split, same behaviour). */
import { type Exercise, type SuggestContext, type SuggestReason, type Weekday } from "@trama/method";
import { DrawingThumb } from "@trama/ui";
import { useEffect, useMemo, useRef } from "react";
import { it } from "../../../it";
import { boardSvg, exerciseBoard } from "../exercises";
import { type WeekData } from "../week";

const s = it.modules.train.sessionEdit;

export function Preview({
  exercise,
  fill = false,
  onOpen,
}: {
  exercise: Exercise;
  /** As wide as its column (the details of an exercise) instead of the small drawing of a row. */
  fill?: boolean;
  /** Opens the exercise full screen when the drawing is touched. */
  onOpen?: () => void;
}) {
  const svg = useMemo(() => {
    const b = exerciseBoard(exercise);
    return b ? boardSvg(b, exercise.name) : null;
  }, [exercise]);
  if (fill)
    return svg ? (
      <div className="drawing" dangerouslySetInnerHTML={{ __html: svg }} />
    ) : (
      <div className="drawing empty">{s.noDrawing}</div>
    );
  return (
    <DrawingThumb
      svg={svg}
      emptyText={s.noDrawing}
      {...(onOpen ? { onOpen, openLabel: s.fullscreenOf(exercise.name) } : {})}
    />
  );
}

/** Days a session can go to: not the match day; for a move not its own day nor a day that has a training. */
export function freeDays(week: WeekData, own: number, duplicate: boolean): Weekday[] {
  return ([0, 1, 2, 3, 4, 5, 6] as Weekday[]).filter(
    (d) =>
      !week.items.some((i) => i.day === d && i.event.kind === "match") &&
      (duplicate || (d !== own && !week.items.some((i) => i.day === d && i.event.kind === "training"))),
  );
}

export function useDialog() {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return ref;
}

export function reasonText(r: SuggestReason, principle: (id: string) => string): string {
  switch (r.kind) {
    case "cycle":
      return s.reasons.cycle(principle(r.principleId));
    case "model":
      return s.reasons.model(principle(r.principleId));
    case "match":
      return s.reasons.match(principle(r.principleId));
    case "md":
      return r.fits ? s.reasons.mdFits : s.reasons.mdNot;
    case "players":
      return s.reasons.players(r.present);
    case "category":
      return s.reasons.category;
    case "usedRecently":
      return s.reasons.usedRecently;
    case "usedThisWeek":
      return s.reasons.usedThisWeek;
    case "untagged":
      return s.reasons.untagged;
  }
}

export interface SuggestInput {
  context: SuggestContext;
  principleName: (id: string) => string;
}
