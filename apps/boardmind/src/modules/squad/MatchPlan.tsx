/**
 * The match plan (docs/SQUAD_BASE.md §4), on the model of the coach's «Piano gara»: the line-up's starters and
 * bench with short names and the vice captain, key concepts, boards of the phases and of the set pieces drawn
 * with Trama Board, penalty takers, notes; downloaded as PDF (`planPdf.ts`).
 */
import {
  boardWithFormations,
  createBoard,
  FORMATION_KEYS,
  migrate,
  type BoardDoc,
  type FormationKey,
} from "@mind/board-core";
import type { CalendarEvent, LineupDoc, MatchPlan as Plan, Player, Team } from "@mind/core-data";
import { MAX_PLAN_DIAGRAMS, readMatchPlan } from "@mind/core-data";
import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { it } from "../../it";
import { core } from "../../store";
import { dayLabel, localParts } from "../../team/dates";
import { boardSvg, drawingPng } from "../train/exercises";
import { lineupSpots } from "./planLayout";
import { planPdf } from "./planPdf";

const t = it.modules.squad.plan;
const DrawDialog = lazy(() => import("../train/SessionPanel").then((m) => ({ default: m.DrawDialog })));

const formationOf = (system: string): FormationKey => {
  const key = system.replace(/^1-/, "") as FormationKey;
  return FORMATION_KEYS.includes(key) ? key : "4-4-2";
};

const thumb = (board: unknown, title: string) => {
  try {
    return boardSvg(migrate(board), title);
  } catch {
    return "";
  }
};

export function MatchPlanTab({
  team,
  match,
  players,
  lineup,
  canEdit,
}: {
  team: Team;
  match: CalendarEvent;
  players: Player[];
  lineup: LineupDoc | null;
  canEdit: boolean;
}) {
  const defaults = useMemo(() => t.defaultConcepts.map((title) => ({ title, text: "" })), []);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [drawing, setDrawing] = useState<string | null>(null);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [making, setMaking] = useState(false);

  useEffect(() => {
    let live = true;
    core.getMatchPlan(match.id).then(
      (p) => live && setPlan(p ?? readMatchPlan(null, defaults)),
      (e: Error) => live && setError(e.message),
    );
    return () => {
      live = false;
    };
  }, [match.id, defaults]);

  if (!lineup) return <p className="notice">{t.noLineup}</p>;
  if (!plan) return error ? <p className="error">{error}</p> : <p className="muted">{it.modules.loading}</p>;

  const ro = !canEdit;
  const set = (patch: Partial<Plan>) => {
    setPlan({ ...plan, ...patch });
    setStatus("");
  };
  const byId = new Map(players.map((p) => [p.id, p]));
  const starters = lineup.slots.filter(Boolean);
  const inPlan = [...starters, ...lineup.bench];
  const labelOf = (id: string) => plan.labels[id] ?? byId.get(id)?.lastName ?? "";
  const fullName = (id: string) => {
    const p = byId.get(id);
    return p ? `${p.number !== null ? `${p.number} ` : ""}${p.firstName ?? ""} ${p.lastName}`.trim() : "—";
  };
  const opponent = match.match?.opponent ?? "";
  const home = match.match?.home !== false;

  const addDiagram = (from: "lineup" | "blank") => {
    const title = t.newDiagram(plan.diagrams.length + 1);
    const board: BoardDoc =
      from === "lineup" ? boardWithFormations(formationOf(lineup.system), "4-4-2", { title }) : createBoard({ title });
    const id = `d${Date.now().toString(36)}`;
    set({ diagrams: [...plan.diagrams, { id, title, section: "play", note: "", board }] });
    setDrawing(id);
  };
  const putDiagram = (id: string, patch: Partial<Plan["diagrams"][number]>) =>
    set({ diagrams: plan.diagrams.map((d) => (d.id === id ? { ...d, ...patch } : d)) });

  const save = async () => {
    setError("");
    try {
      setPlan(await core.saveMatchPlan(match.id, plan));
      setStatus(t.saved);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const download = async () => {
    setMaking(true);
    setError("");
    try {
      const date = localParts(match.startsAt).date;
      const us = team.name;
      const blob = await planPdf({
        title: opponent ? (home ? t.vs(us, opponent) : t.vs(opponent, us)) : us,
        subtitle: [
          dayLabel(match.startsAt),
          localParts(match.startsAt).time,
          match.match?.competition ?? "",
          match.location ?? "",
        ]
          .filter(Boolean)
          .join(" · "),
        team: us,
        system: lineup.system,
        spots: lineupSpots(lineup.system, lineup.slots),
        players: inPlan.map((id) => ({ id, number: byId.get(id)?.number ?? null, label: labelOf(id) })),
        bench: lineup.bench,
        captain: lineup.captain ?? null,
        viceCaptain: plan.viceCaptain ?? null,
        penalties: plan.penalties,
        concepts: plan.concepts.filter((c) => c.text.trim()),
        diagrams: await Promise.all(
          plan.diagrams.map(async (d) => {
            let image = null;
            try {
              const board = migrate(d.board);
              image = await drawingPng({ name: d.title, board } as never, 1400);
            } catch {
              image = null;
            }
            return { title: d.title, section: d.section, note: d.note, image };
          }),
        ),
        notes: plan.notes,
      });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = t.file(opponent || team.name, date.split("-").reverse().join("-"));
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setMaking(false);
    }
  };

  const editing = plan.diagrams.find((d) => d.id === drawing);

  return (
    <div className="stack match-plan">
      <p className="muted">{t.intro}</p>

      <section className="stack tight">
        <h3>{t.names}</h3>
        <p className="muted small">{t.namesHint}</p>
        <div className="plan-names">
          {inPlan.map((id) => (
            <label key={id} className="field small">
              <span>{fullName(id)}</span>
              <input
                aria-label={t.nameOf(fullName(id))}
                value={plan.labels[id] ?? ""}
                placeholder={byId.get(id)?.lastName ?? ""}
                maxLength={24}
                disabled={ro}
                onChange={(e) => set({ labels: { ...plan.labels, [id]: e.target.value } })}
              />
            </label>
          ))}
        </div>
        <label className="field small">
          <span>{t.viceCaptain}</span>
          <select
            value={plan.viceCaptain ?? ""}
            disabled={ro}
            onChange={(e) => {
              const { viceCaptain: _v, ...rest } = plan;
              setPlan(e.target.value ? { ...rest, viceCaptain: e.target.value } : rest);
              setStatus("");
            }}
          >
            <option value="">{t.none}</option>
            {starters
              .filter((id) => id !== lineup.captain)
              .map((id) => (
                <option key={id} value={id}>
                  {fullName(id)}
                </option>
              ))}
          </select>
        </label>
      </section>

      <section className="stack tight">
        <h3>{t.concepts}</h3>
        {plan.concepts.map((c, i) => (
          <div key={i} className="stack tight plan-concept">
            <div className="row tight">
              <input
                className="grow"
                aria-label={t.conceptTitle(i + 1)}
                value={c.title}
                disabled={ro}
                onChange={(e) =>
                  set({ concepts: plan.concepts.map((x, k) => (k === i ? { ...x, title: e.target.value } : x)) })
                }
              />
              {canEdit && (
                <button
                  className="ghost danger"
                  aria-label={t.removeConcept(i + 1)}
                  onClick={() => set({ concepts: plan.concepts.filter((_, k) => k !== i) })}
                >
                  ✕
                </button>
              )}
            </div>
            <textarea
              rows={2}
              aria-label={t.conceptText(i + 1)}
              value={c.text}
              disabled={ro}
              onChange={(e) =>
                set({ concepts: plan.concepts.map((x, k) => (k === i ? { ...x, text: e.target.value } : x)) })
              }
            />
          </div>
        ))}
        {canEdit && (
          <div>
            <button onClick={() => set({ concepts: [...plan.concepts, { title: "", text: "" }] })}>
              + {t.addConcept}
            </button>
          </div>
        )}
      </section>

      <section className="stack tight">
        <h3>{t.diagrams}</h3>
        <div className="plan-diagrams">
          {plan.diagrams.map((d) => (
            <article key={d.id} className="plan-diagram stack tight">
              <div className="drawing" dangerouslySetInnerHTML={{ __html: thumb(d.board, d.title) }} />
              <input
                aria-label={t.diagramTitle}
                value={d.title}
                disabled={ro}
                onChange={(e) => putDiagram(d.id, { title: e.target.value })}
              />
              <select
                aria-label={t.section}
                value={d.section}
                disabled={ro}
                onChange={(e) => putDiagram(d.id, { section: e.target.value as "play" | "setPieces" })}
              >
                <option value="play">{t.sectionPlay}</option>
                <option value="setPieces">{t.sectionSetPieces}</option>
              </select>
              <textarea
                rows={2}
                aria-label={t.diagramNote}
                placeholder={t.diagramNote}
                value={d.note}
                disabled={ro}
                onChange={(e) => putDiagram(d.id, { note: e.target.value })}
              />
              {canEdit && (
                <div className="row tight">
                  <button onClick={() => setDrawing(d.id)}>{t.edit}</button>
                  <button
                    className="ghost danger"
                    aria-label={t.removeDiagram(d.title)}
                    onClick={() => set({ diagrams: plan.diagrams.filter((x) => x.id !== d.id) })}
                  >
                    ✕
                  </button>
                </div>
              )}
            </article>
          ))}
        </div>
        {canEdit &&
          (plan.diagrams.length < MAX_PLAN_DIAGRAMS ? (
            <div className="row">
              <button onClick={() => addDiagram("lineup")}>+ {t.fromLineup}</button>
              <button onClick={() => addDiagram("blank")}>+ {t.blank}</button>
            </div>
          ) : (
            <p className="muted small">{t.maxDiagrams(MAX_PLAN_DIAGRAMS)}</p>
          ))}
      </section>

      <section className="stack tight">
        <h3>{t.penalties}</h3>
        <ol>
          {plan.penalties.map((id) => (
            <li key={id} className="row tight">
              <span className="grow">{fullName(id)}</span>
              {canEdit && (
                <button
                  className="ghost danger"
                  aria-label={t.removePenalty(fullName(id))}
                  onClick={() => set({ penalties: plan.penalties.filter((x) => x !== id) })}
                >
                  ✕
                </button>
              )}
            </li>
          ))}
        </ol>
        {canEdit && (
          <select
            aria-label={t.addPenalty}
            value=""
            onChange={(e) => e.target.value && set({ penalties: [...plan.penalties, e.target.value] })}
          >
            <option value="">{t.addPenalty}</option>
            {inPlan
              .filter((id) => !plan.penalties.includes(id))
              .map((id) => (
                <option key={id} value={id}>
                  {fullName(id)}
                </option>
              ))}
          </select>
        )}
      </section>

      <label className="field">
        <span>{t.notes}</span>
        <textarea rows={2} value={plan.notes} disabled={ro} onChange={(e) => set({ notes: e.target.value })} />
      </label>

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <div className="row">
        {canEdit && (
          <button className="primary" onClick={() => void save()}>
            {t.save}
          </button>
        )}
        <button disabled={making} onClick={() => void download()}>
          {making ? t.preparing : t.pdf}
        </button>
        {status && <span role="status">{status}</span>}
      </div>

      {editing && (
        <Suspense fallback={null}>
          <DrawDialog
            board={(() => {
              try {
                return migrate(editing.board);
              } catch {
                return createBoard({ title: editing.title });
              }
            })()}
            onSave={(b) => putDiagram(editing.id, { board: b })}
            onClose={() => setDrawing(null)}
          />
        </Suspense>
      )}
    </div>
  );
}
