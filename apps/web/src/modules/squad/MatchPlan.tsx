/**
 * The match plan (docs/SQUAD_BASE.md §4), on the model of the coach's «Piano gara», laid out like the PDF it
 * makes: the starters on a pitch and the bench (tap a player for short name, vice captain, penalty taker), the key
 * concepts as cards, the boards of the phases and of the set pieces as large previews (drawn with Trama Board),
 * notes. Saved by itself a moment after each change; downloaded as PDF (`planPdf.ts`).
 */
import { createBoard, migrate, type BoardDoc } from "@trama/board-core";
import type { CalendarEvent, LineupDoc, MatchPlan as Plan, Player, Team } from "@trama/core-data";
import { MAX_PLAN_DIAGRAMS, readMatchPlan } from "@trama/core-data";
import { SaveIndicator } from "@trama/ui";
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { it } from "../../it";
import { core } from "../../store";
import { useSaveOnLeave } from "../../saveOnLeave";
import { dayLabel, localParts } from "../../team/dates";
import { boardSvg, drawingPng } from "../train/exercises";
import { lineupSpots, planBoard } from "./planLayout";
import { planPdf } from "./planPdf";

const t = it.modules.squad.plan;
const DrawDialog = lazy(() => import("../train/SessionPanel").then((m) => ({ default: m.DrawDialog })));
const SAVE_DELAY_MS = 1000;

const thumb = (board: unknown, title: string) => {
  try {
    return boardSvg(migrate(board), title);
  } catch {
    return "";
  }
};

type Save = "saved" | "pending" | "saving" | "error";

/** The pitch of the plan, vertical (own goal at the bottom), in metres: 68 × 105. */
function PlanPitch({
  lineup,
  numberOf,
  labelOf,
  captain,
  vice,
  selected,
  onSelect,
}: {
  lineup: LineupDoc;
  numberOf: (id: string) => number | null;
  labelOf: (id: string) => string;
  captain: string | null;
  vice: string | null;
  selected: string | null;
  onSelect: (id: string) => void;
}) {
  const spots = lineupSpots(lineup.system, lineup.slots);
  return (
    <svg className="plan-pitch" viewBox="-3 -3 74 111" role="group" aria-label={t.pitch}>
      <rect x={-3} y={-3} width={74} height={111} rx={2} className="grass" />
      {Array.from({ length: 7 }, (_, i) => (
        <rect key={i} x={0} y={i * 15} width={68} height={7.5} className="stripe" />
      ))}
      <g className="lines">
        <rect x={0} y={0} width={68} height={105} />
        <line x1={0} y1={52.5} x2={68} y2={52.5} />
        <circle cx={34} cy={52.5} r={9.15} />
        <rect x={13.84} y={0} width={40.32} height={16.5} />
        <rect x={24.84} y={0} width={18.32} height={5.5} />
        <rect x={13.84} y={88.5} width={40.32} height={16.5} />
        <rect x={24.84} y={99.5} width={18.32} height={5.5} />
      </g>
      {spots.map((s) => {
        const cx = s.x * 68;
        const cy = 105 - (s.y * 0.94 * 105 + 2);
        const n = numberOf(s.playerId);
        const mark = s.playerId === captain ? " (C)" : s.playerId === vice ? " (VC)" : "";
        const name = `${labelOf(s.playerId)}${mark}`.toUpperCase();
        const w = Math.max(10, name.length * 1.55 + 3);
        return (
          <g
            key={s.playerId}
            className={`plan-player${selected === s.playerId ? " on" : ""}`}
            role="button"
            tabIndex={0}
            aria-label={t.selectPlayer(labelOf(s.playerId))}
            aria-pressed={selected === s.playerId}
            onClick={() => onSelect(s.playerId)}
            onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onSelect(s.playerId))}
          >
            <circle cx={cx} cy={cy} r={3.6} className="disc" />
            <text x={cx} y={cy + 0.1} className="num">
              {n ?? labelOf(s.playerId).slice(0, 1).toUpperCase()}
            </text>
            <rect x={cx - w / 2} y={cy + 4.3} width={w} height={3.6} rx={0.9} className="pill" />
            <text x={cx} y={cy + 6.2} className="name">
              {name}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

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
  const [selected, setSelected] = useState<string | null>(null);
  const [drawing, setDrawing] = useState<string | null>(null);
  const [save, setSave] = useState<Save>("saved");
  const [error, setError] = useState("");
  const [making, setMaking] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  const pending = useRef<Plan | null>(null);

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

  /** Writes the latest change (a moment after the last edit, and when leaving the tab). */
  const flush = useCallback(async () => {
    window.clearTimeout(timer.current);
    const next = pending.current;
    if (!next) return;
    pending.current = null;
    setSave("saving");
    try {
      await core.saveMatchPlan(match.id, next);
      setSave(pending.current ? "pending" : "saved");
      setError("");
    } catch (e) {
      pending.current ??= next;
      setSave("error");
      setError((e as Error).message);
    }
  }, [match.id]);
  // Also when the page is hidden or closed, not only when the section is left.
  useSaveOnLeave(flush);

  if (!lineup) return <p className="notice">{t.noLineup}</p>;
  if (!plan) return error ? <p className="error">{error}</p> : <p className="muted">{it.modules.loading}</p>;

  const ro = !canEdit;
  const commit = (next: Plan) => {
    if (ro) return;
    setPlan(next);
    pending.current = next;
    setSave("pending");
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void flush(), SAVE_DELAY_MS);
  };
  const change = (patch: Partial<Plan>) => commit({ ...plan, ...patch });

  const byId = new Map(players.map((p) => [p.id, p]));
  const starters = lineup.slots.filter(Boolean);
  const inPlan = [...starters, ...lineup.bench];
  const numberOf = (id: string) => byId.get(id)?.number ?? null;
  const labelOf = (id: string) => plan.labels[id] || byId.get(id)?.lastName || "";
  const fullName = (id: string) => {
    const p = byId.get(id);
    return p ? `${p.firstName ?? ""} ${p.lastName}`.trim() : "—";
  };
  const opponent = match.match?.opponent ?? "";
  const home = match.match?.home !== false;
  const captain = lineup.captain ?? null;
  const vice = plan.viceCaptain ?? null;

  const setVice = (id: string | null) => {
    const { viceCaptain: _v, ...rest } = plan;
    commit(id ? { ...rest, viceCaptain: id } : rest);
  };
  const togglePenalty = (id: string) =>
    change({
      penalties: plan.penalties.includes(id) ? plan.penalties.filter((x) => x !== id) : [...plan.penalties, id],
    });
  const movePenalty = (i: number, by: number) => {
    const next = [...plan.penalties];
    const [x] = next.splice(i, 1);
    next.splice(i + by, 0, x!);
    change({ penalties: next });
  };

  const addDiagram = (section: "play" | "setPieces", from: "lineup" | "blank") => {
    const title = section === "play" ? t.newPlay : t.newSetPiece;
    // Our starters with their shirt numbers and short names (never a formation's generic numbers).
    const starters = new Map(
      lineup.slots.filter(Boolean).map((pid) => {
        const p = byId.get(pid);
        return [pid, { playerId: pid, number: p?.number != null ? String(p.number) : "", name: labelOf(pid) }] as const;
      }),
    );
    const board: BoardDoc =
      from === "lineup"
        ? planBoard({ base: createBoard({ title }), system: lineup.system, slots: lineup.slots, starters, section })
        : createBoard({ title });
    const id = `d${Date.now().toString(36)}`;
    change({ diagrams: [...plan.diagrams, { id, title, section, note: "", board }] });
    setDrawing(id);
  };
  const putDiagram = (id: string, patch: Partial<Plan["diagrams"][number]>) =>
    change({ diagrams: plan.diagrams.map((d) => (d.id === id ? { ...d, ...patch } : d)) });

  const download = async () => {
    setMaking(true);
    setError("");
    try {
      await flush();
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
        players: inPlan.map((id) => ({ id, number: numberOf(id), label: labelOf(id) })),
        bench: lineup.bench,
        captain,
        viceCaptain: vice,
        penalties: plan.penalties,
        concepts: plan.concepts.filter((c) => c.text.trim()),
        diagrams: await Promise.all(
          plan.diagrams.map(async (d) => {
            let image = null;
            try {
              image = await drawingPng({ name: d.title, board: migrate(d.board) } as never, 1400);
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
  const sel = selected && inPlan.includes(selected) ? selected : null;

  const diagramSection = (section: "play" | "setPieces") => {
    const list = plan.diagrams.filter((d) => d.section === section);
    const full = plan.diagrams.length >= MAX_PLAN_DIAGRAMS;
    return (
      <section className="plan-block" aria-label={section === "play" ? t.sectionPlay : t.sectionSetPieces}>
        <h3 className="plan-title">{section === "play" ? t.sectionPlay : t.sectionSetPieces}</h3>
        <div className="plan-diagrams">
          {list.map((d) => (
            <article key={d.id} className="plan-diagram">
              <input
                className="plan-diagram-title"
                aria-label={t.diagramTitle}
                value={d.title}
                disabled={ro}
                onChange={(e) => putDiagram(d.id, { title: e.target.value })}
              />
              <button
                className="plan-diagram-board"
                aria-label={t.editDiagram(d.title)}
                disabled={ro}
                onClick={() => setDrawing(d.id)}
                dangerouslySetInnerHTML={{ __html: thumb(d.board, d.title) }}
              />
              <textarea
                rows={2}
                aria-label={t.diagramNote}
                placeholder={t.diagramNoteHint}
                value={d.note}
                disabled={ro}
                onChange={(e) => putDiagram(d.id, { note: e.target.value })}
              />
              {canEdit && (
                <div className="row tight">
                  <button className="ghost small" onClick={() => setDrawing(d.id)}>
                    {t.edit}
                  </button>
                  <button
                    className="ghost small"
                    onClick={() => putDiagram(d.id, { section: section === "play" ? "setPieces" : "play" })}
                  >
                    {section === "play" ? t.toSetPieces : t.toPlay}
                  </button>
                  <button
                    className="ghost danger small"
                    aria-label={t.removeDiagram(d.title)}
                    onClick={() => change({ diagrams: plan.diagrams.filter((x) => x.id !== d.id) })}
                  >
                    {t.remove}
                  </button>
                </div>
              )}
            </article>
          ))}
          {canEdit && !full && (
            <div className="plan-diagram plan-add">
              <span className="muted small">{section === "play" ? t.addPlay : t.addSetPiece}</span>
              <button onClick={() => addDiagram(section, "lineup")}>+ {t.fromLineup}</button>
              <button className="ghost" onClick={() => addDiagram(section, "blank")}>
                + {t.blank}
              </button>
            </div>
          )}
        </div>
        {canEdit && full && <p className="muted small">{t.maxDiagrams(MAX_PLAN_DIAGRAMS)}</p>}
      </section>
    );
  };

  return (
    <div className="match-plan">
      <div className="plan-bar">
        <SaveIndicator state={{ kind: save }} readOnly={ro} />
        <button className="primary" disabled={making} onClick={() => void download()}>
          {making ? t.preparing : t.pdf}
        </button>
      </div>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      <div className="plan-top">
        <PlanPitch
          lineup={lineup}
          numberOf={numberOf}
          labelOf={labelOf}
          captain={captain}
          vice={vice}
          selected={sel}
          onSelect={(id) => setSelected(sel === id ? null : id)}
        />
        <aside className="plan-side">
          {sel ? (
            <section className="plan-card plan-selected" aria-label={t.selected}>
              <div className="row between">
                <b>
                  {numberOf(sel) !== null ? `${numberOf(sel)} · ` : ""}
                  {fullName(sel)}
                </b>
                <button className="ghost small" onClick={() => setSelected(null)}>
                  {t.done}
                </button>
              </div>
              <label className="field">
                <span>{t.shortName}</span>
                <input
                  aria-label={t.nameOf(fullName(sel))}
                  value={plan.labels[sel] ?? ""}
                  placeholder={byId.get(sel)?.lastName ?? ""}
                  maxLength={24}
                  disabled={ro}
                  onChange={(e) => change({ labels: { ...plan.labels, [sel]: e.target.value } })}
                />
              </label>
              {sel === captain ? (
                <p className="muted small">{t.isCaptain}</p>
              ) : (
                starters.includes(sel) && (
                  <label className="row tight">
                    <input
                      type="checkbox"
                      checked={vice === sel}
                      disabled={ro}
                      onChange={(e) => setVice(e.target.checked ? sel : null)}
                    />
                    {t.viceCaptain}
                  </label>
                )
              )}
              <label className="row tight">
                <input
                  type="checkbox"
                  checked={plan.penalties.includes(sel)}
                  disabled={ro}
                  onChange={() => togglePenalty(sel)}
                />
                {t.penaltyTaker}
              </label>
            </section>
          ) : (
            <p className="muted small plan-hint">{t.tapHint}</p>
          )}
          <section className="plan-card" aria-label={t.bench}>
            <h3 className="plan-title">{t.bench}</h3>
            {lineup.bench.length ? (
              <ul className="plan-bench">
                {lineup.bench.map((id) => (
                  <li key={id}>
                    <button
                      className={sel === id ? "on" : ""}
                      aria-pressed={sel === id}
                      onClick={() => setSelected(sel === id ? null : id)}
                    >
                      <span className="plan-num">{numberOf(id) ?? ""}</span>
                      {labelOf(id).toUpperCase()}
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted small">{t.noBench}</p>
            )}
          </section>
          <section className="plan-card" aria-label={t.penalties}>
            <h3 className="plan-title">{t.penalties}</h3>
            {plan.penalties.length ? (
              <ol className="plan-penalties">
                {plan.penalties.map((id, i) => (
                  <li key={id} className="row tight">
                    <span className="plan-num">{numberOf(id) ?? ""}</span>
                    <span className="grow">{labelOf(id).toUpperCase()}</span>
                    {canEdit && (
                      <>
                        <button
                          className="ghost small"
                          aria-label={t.up(labelOf(id))}
                          disabled={i === 0}
                          onClick={() => movePenalty(i, -1)}
                        >
                          ↑
                        </button>
                        <button
                          className="ghost danger small"
                          aria-label={t.removePenalty(labelOf(id))}
                          onClick={() => togglePenalty(id)}
                        >
                          ✕
                        </button>
                      </>
                    )}
                  </li>
                ))}
              </ol>
            ) : (
              <p className="muted small">{t.noPenalties}</p>
            )}
          </section>
        </aside>
      </div>

      <section className="plan-block" aria-label={t.concepts}>
        <h3 className="plan-title">{t.concepts}</h3>
        <div className="plan-concepts">
          {plan.concepts.map((c, i) => (
            <article key={i} className="plan-concept">
              <input
                className="plan-concept-title"
                aria-label={t.conceptTitle(i + 1)}
                value={c.title}
                disabled={ro}
                onChange={(e) =>
                  change({ concepts: plan.concepts.map((x, k) => (k === i ? { ...x, title: e.target.value } : x)) })
                }
              />
              <textarea
                rows={3}
                aria-label={t.conceptText(i + 1)}
                placeholder={t.conceptHint}
                value={c.text}
                disabled={ro}
                onChange={(e) =>
                  change({ concepts: plan.concepts.map((x, k) => (k === i ? { ...x, text: e.target.value } : x)) })
                }
              />
              {canEdit && (
                <button
                  className="ghost danger small plan-concept-remove"
                  aria-label={t.removeConcept(i + 1)}
                  onClick={() => change({ concepts: plan.concepts.filter((_, k) => k !== i) })}
                >
                  ✕
                </button>
              )}
            </article>
          ))}
          {canEdit && (
            <button
              className="plan-concept plan-add"
              onClick={() => change({ concepts: [...plan.concepts, { title: "", text: "" }] })}
            >
              + {t.addConcept}
            </button>
          )}
        </div>
      </section>

      {diagramSection("play")}
      {diagramSection("setPieces")}

      <section className="plan-block">
        <h3 className="plan-title">{t.notes}</h3>
        <textarea
          rows={3}
          aria-label={t.notes}
          value={plan.notes}
          disabled={ro}
          onChange={(e) => change({ notes: e.target.value })}
        />
      </section>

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
