/** The library of exercises inside a session: the organisation's and TrainMind's base drills, suggestions first. */
import { Select } from "@trama/ui";
import { type Drill } from "@trama/core-data";
import { suggestDrills, type Exercise } from "@trama/method";
import { useMemo, useState } from "react";
import { it } from "../../../it";
import { libraryEntries, searchLibrary } from "../exercises";
import { Preview, reasonText, useDialog, type SuggestInput } from "./parts";

const t = it.modules.train;
const s = it.modules.train.sessionEdit;
const PHASES = ["attivazione", "iniziale", "centrale", "finale", "condizionale"] as const;
const phaseName = (p: string) => t.phases[p as keyof typeof t.phases] ?? p;

export function LibraryDialog({
  drills,
  suggest,
  onPick,
  onClose,
}: {
  drills: readonly Drill[];
  suggest: SuggestInput | null;
  onPick: (e: Exercise) => void;
  onClose: () => void;
}) {
  const ref = useDialog();
  const [query, setQuery] = useState("");
  const [phase, setPhase] = useState("");
  const entries = useMemo(() => libraryEntries(drills), [drills]);
  const found = searchLibrary(entries, query, phase).slice(0, 60);
  const suggested = useMemo(
    () =>
      suggest && drills.some((d) => d.tags)
        ? suggestDrills(
            drills.map((d) => ({ id: d.id, name: d.name, tags: d.tags })),
            suggest.context,
          ).filter((x) => x.reasons[0]?.kind !== "untagged")
        : [],
    [drills, suggest],
  );
  return (
    <dialog ref={ref} onClose={onClose} className="wide" aria-labelledby="library-title">
      <div className="stack">
        <div className="row between">
          <h2 id="library-title">{s.libraryTitle}</h2>
          <button className="ghost" onClick={() => ref.current?.close()}>
            {t.close}
          </button>
        </div>
        <div className="row">
          <label className="field grow">
            <span>{s.search}</span>
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} autoFocus />
          </label>
          <label className="field small">
            <span>{s.phase}</span>
            <Select value={phase} onChange={(e) => setPhase(e.target.value)}>
              <option value="">{s.allPhases}</option>
              {PHASES.map((p) => (
                <option key={p} value={p}>
                  {phaseName(p)}
                </option>
              ))}
            </Select>
          </label>
        </div>
        <button
          className="ghost"
          onClick={() => {
            onPick({
              name: s.newExercise,
              phase: "centrale",
              minutes: 15,
              space: "",
              players: "",
              description: "",
              principle: "",
              coaching: "",
            });
            ref.current?.close();
          }}
        >
          + {s.blank}
        </button>
        {!query && !phase && suggested.length > 0 && (
          <div className="stack tight suggested">
            <h3>{s.suggested}</h3>
            <ul className="library">
              {suggested.map((x) => {
                const e = entries.find((en) => en.key === `org:${x.id}`)!;
                return (
                  <li key={x.id}>
                    <button
                      className="library-item"
                      onClick={() => {
                        onPick(structuredClone(e.exercise));
                        ref.current?.close();
                      }}
                    >
                      <Preview exercise={e.exercise} />
                      <span className="stack tight">
                        <b>{e.exercise.name}</b>
                        <span className="muted small">
                          {x.reasons.map((r) => reasonText(r, suggest!.principleName)).join(" · ") || s.reasons.none}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
            <h3>{s.all}</h3>
          </div>
        )}
        {!found.length && <p className="muted">{s.noResults}</p>}
        <ul className="library">
          {found.map((e) => (
            <li key={e.key}>
              <button
                className="library-item"
                onClick={() => {
                  onPick(structuredClone(e.exercise));
                  ref.current?.close();
                }}
              >
                <Preview exercise={e.exercise} />
                <span className="stack tight">
                  <b>{e.exercise.name}</b>
                  <span className="muted">
                    {phaseName(String(e.exercise.phase))} · {t.minutes(e.exercise.minutes)} ·{" "}
                    {e.source === "org" ? s.fromOrg : s.fromBase}
                  </span>
                  {e.exercise.principle && <span className="muted small">{e.exercise.principle}</span>}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </dialog>
  );
}
