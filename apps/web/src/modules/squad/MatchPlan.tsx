/**
 * The match plan (docs/SQUAD_BASE.md §4), on the model of the coach's «Piano gara», laid out like the PDF it
 * makes: the starters on a pitch and the bench (tap a player for short name, vice captain, penalty taker), the key
 * concepts as cards, the boards of the phases and of the set pieces as large previews (drawn with Trama Board),
 * notes. Saved by itself a moment after each change; downloaded as PDF (`planPdf.ts`).
 */
import { createBoard, migrate, type BoardDoc } from "@trama/board-core";
import type { CalendarEvent, LineupDoc, MatchPlan as Plan, Player, Team } from "@trama/core-data";
import { MAX_PLAN_DIAGRAMS, readMatchPlan } from "@trama/core-data";
import {
  AddCard,
  Button,
  Card,
  CardGrid,
  CardMedia,
  Field,
  Input,
  LineupPitch,
  ListRow,
  PlayerNumber,
  RowList,
  SaveIndicator,
  Section,
  Split,
  Stack,
  TextArea,
  TitleInput,
  useConflict,
} from "@trama/ui";
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { it } from "../../it";
import { core } from "../../store";
import { useReloadOnReturn, useSaveOnLeave } from "../../saveOnLeave";
import { saveOrAsk } from "../../conflicts";
import { dropDraft, readDraft, writeDraft } from "../../localDrafts";
import { dayLabel, localParts } from "../../team/dates";
import { boardSvg, drawingPng } from "../train/exercises";
import { lineupSpots, planBoard } from "./planLayout";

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
  // C2: the version of the stored plan (null = none yet), passed to every save; a change on its way is also kept on
  // the device (`localDrafts`) until saved, so a page closed meanwhile asks at the next opening.
  const version = useRef<number | null>(null);
  const draftKey = `match-plan.${match.id}`;
  const [askConflict, conflictDialog] = useConflict();

  /** Takes what is stored now (first opening, «Ricarica», back on the page). */
  const loadStored = useCallback(async () => {
    const stored = await core.loadMatchPlan(match.id);
    version.current = stored?.version ?? null;
    setPlan(stored?.plan ?? readMatchPlan(null, defaults));
    return stored;
  }, [match.id, defaults]);

  /** Writes the latest change (a moment after the last edit, and when leaving the tab). */
  const flush = useCallback(async () => {
    window.clearTimeout(timer.current);
    const next = pending.current;
    if (!next) return;
    pending.current = null;
    setSave("saving");
    writeDraft(draftKey, { version: version.current, value: next });
    try {
      const r = await saveOrAsk(() => core.saveMatchPlan(match.id, next, version.current), {
        ask: askConflict,
        message: it.conflicts.matchPlan,
        keep: async () => core.saveMatchPlan(match.id, next, (await core.loadMatchPlan(match.id))?.version ?? null),
        reload: async () => {
          pending.current = null;
          await loadStored();
        },
      });
      if (r.kind === "saved") version.current = r.value.version;
      dropDraft(draftKey);
      setSave(pending.current ? "pending" : "saved");
      setError("");
    } catch (e) {
      pending.current ??= next;
      setSave("error");
      setError((e as Error).message);
    }
  }, [match.id, draftKey, askConflict, loadStored]);

  useEffect(() => {
    let live = true;
    (async () => {
      const stored = await loadStored();
      // A change kept on the device from a page closed while saving: saved now, or the coach chooses.
      const draft = readDraft<Plan>(draftKey);
      if (!live || !draft) return;
      if (stored && JSON.stringify(readMatchPlan(draft.value)) === JSON.stringify(stored.plan)) {
        dropDraft(draftKey);
        return;
      }
      setPlan(draft.value);
      pending.current = draft.value;
      if (draft.version !== version.current) {
        // Someone saved after that change: the dialog opens at the save, with the version the change was made on.
        version.current = draft.version;
      }
      await flush();
    })().catch((e: Error) => live && setError(e.message));
    return () => {
      live = false;
    };
    // Once per match: `flush` and `loadStored` change with it.
  }, [match.id]);
  // Also when the page is hidden or closed, not only when the section is left.
  useSaveOnLeave(flush);
  // Back on the page with nothing waiting to be saved: what another device saved is read again.
  useReloadOnReturn(async () => {
    const stored = await core.loadMatchPlan(match.id);
    if ((stored?.version ?? null) !== version.current) await loadStored();
  }, save !== "saved");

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
      const { planPdf } = await import("./planPdf");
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
    const title = section === "play" ? t.sectionPlay : t.sectionSetPieces;
    return (
      <Section title={title} label={title}>
        <CardGrid min={320}>
          {list.map((d) => (
            <Card key={d.id} label={d.title}>
              <TitleInput
                aria-label={t.diagramTitle}
                value={d.title}
                disabled={ro}
                onChange={(e) => putDiagram(d.id, { title: e.target.value })}
              />
              <CardMedia
                aria-label={t.editDiagram(d.title)}
                disabled={ro}
                onClick={() => setDrawing(d.id)}
                svg={thumb(d.board, d.title)}
              />
              <TextArea
                rows={2}
                aria-label={t.diagramNote}
                placeholder={t.diagramNoteHint}
                value={d.note}
                disabled={ro}
                onChange={(e) => putDiagram(d.id, { note: e.target.value })}
              />
              {canEdit && (
                <div className="row tight">
                  <Button variant="quiet" size="sm" onClick={() => setDrawing(d.id)}>
                    {t.edit}
                  </Button>
                  <Button
                    variant="quiet"
                    size="sm"
                    onClick={() => putDiagram(d.id, { section: section === "play" ? "setPieces" : "play" })}
                  >
                    {section === "play" ? t.toSetPieces : t.toPlay}
                  </Button>
                  <Button
                    variant="quiet"
                    size="sm"
                    aria-label={t.removeDiagram(d.title)}
                    onClick={() => change({ diagrams: plan.diagrams.filter((x) => x.id !== d.id) })}
                  >
                    {t.remove}
                  </Button>
                </div>
              )}
            </Card>
          ))}
          {canEdit && !full && (
            <AddCard>
              <span className="muted small">{section === "play" ? t.addPlay : t.addSetPiece}</span>
              <Button onClick={() => addDiagram(section, "lineup")}>+ {t.fromLineup}</Button>
              <Button variant="quiet" onClick={() => addDiagram(section, "blank")}>
                + {t.blank}
              </Button>
            </AddCard>
          )}
        </CardGrid>
        {canEdit && full && <p className="muted small">{t.maxDiagrams(MAX_PLAN_DIAGRAMS)}</p>}
      </Section>
    );
  };

  const pitchPlayers = lineupSpots(lineup.system, lineup.slots).map((s) => {
    const mark = s.playerId === captain ? " (C)" : s.playerId === vice ? " (VC)" : "";
    return {
      id: s.playerId,
      x: s.x,
      y: s.y,
      mark: String(numberOf(s.playerId) ?? labelOf(s.playerId).slice(0, 1).toUpperCase()),
      name: `${labelOf(s.playerId)}${mark}`.toUpperCase(),
      label: t.selectPlayer(labelOf(s.playerId)),
    };
  });

  return (
    <Stack className="match-plan">
      <div className="row between">
        <SaveIndicator state={{ kind: save }} readOnly={ro} />
        <Button variant="primary" disabled={making} onClick={() => void download()}>
          {making ? t.preparing : t.pdf}
        </Button>
      </div>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      <Split
        aside={
          <>
            {sel ? (
              <Card tone="selected" label={t.selected}>
                <div className="row between">
                  <b>
                    {numberOf(sel) !== null ? `${numberOf(sel)} · ` : ""}
                    {fullName(sel)}
                  </b>
                  <Button variant="quiet" size="sm" onClick={() => setSelected(null)}>
                    {t.done}
                  </Button>
                </div>
                <Field label={t.shortName}>
                  <Input
                    aria-label={t.nameOf(fullName(sel))}
                    value={plan.labels[sel] ?? ""}
                    placeholder={byId.get(sel)?.lastName ?? ""}
                    maxLength={24}
                    disabled={ro}
                    onChange={(e) => change({ labels: { ...plan.labels, [sel]: e.target.value } })}
                  />
                </Field>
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
              </Card>
            ) : (
              <p className="muted small">{t.tapHint}</p>
            )}
            <Card title={t.bench} label={t.bench}>
              {lineup.bench.length ? (
                <RowList>
                  {lineup.bench.map((id) => (
                    <li key={id}>
                      <Button aria-pressed={sel === id} onClick={() => setSelected(sel === id ? null : id)}>
                        <PlayerNumber number={numberOf(id)} />
                        {labelOf(id).toUpperCase()}
                      </Button>
                    </li>
                  ))}
                </RowList>
              ) : (
                <p className="muted small">{t.noBench}</p>
              )}
            </Card>
            <Card title={t.penalties} label={t.penalties}>
              {plan.penalties.length ? (
                <RowList>
                  {plan.penalties.map((id, i) => (
                    <ListRow
                      key={id}
                      leading={<PlayerNumber number={numberOf(id)} />}
                      title={labelOf(id).toUpperCase()}
                      trailing={
                        canEdit && (
                          <>
                            <Button
                              variant="quiet"
                              size="sm"
                              aria-label={t.up(labelOf(id))}
                              disabled={i === 0}
                              onClick={() => movePenalty(i, -1)}
                            >
                              ↑
                            </Button>
                            <Button
                              variant="quiet"
                              size="sm"
                              aria-label={t.removePenalty(labelOf(id))}
                              onClick={() => togglePenalty(id)}
                            >
                              ✕
                            </Button>
                          </>
                        )
                      }
                    />
                  ))}
                </RowList>
              ) : (
                <p className="muted small">{t.noPenalties}</p>
              )}
            </Card>
          </>
        }
      >
        <LineupPitch
          players={pitchPlayers}
          label={t.pitch}
          selected={sel}
          onSelect={(id) => setSelected(sel === id ? null : id)}
        />
      </Split>

      <Section title={t.concepts} label={t.concepts}>
        <CardGrid>
          {plan.concepts.map((c, i) => (
            <Card
              key={i}
              tone="accent"
              corner={
                canEdit && (
                  <Button
                    variant="quiet"
                    size="sm"
                    aria-label={t.removeConcept(i + 1)}
                    onClick={() => change({ concepts: plan.concepts.filter((_, k) => k !== i) })}
                  >
                    ✕
                  </Button>
                )
              }
            >
              <TitleInput
                aria-label={t.conceptTitle(i + 1)}
                value={c.title}
                disabled={ro}
                onChange={(e) =>
                  change({ concepts: plan.concepts.map((x, k) => (k === i ? { ...x, title: e.target.value } : x)) })
                }
              />
              <TextArea
                rows={3}
                aria-label={t.conceptText(i + 1)}
                placeholder={t.conceptHint}
                value={c.text}
                disabled={ro}
                onChange={(e) =>
                  change({ concepts: plan.concepts.map((x, k) => (k === i ? { ...x, text: e.target.value } : x)) })
                }
              />
            </Card>
          ))}
          {canEdit && (
            <AddCard onClick={() => change({ concepts: [...plan.concepts, { title: "", text: "" }] })}>
              + {t.addConcept}
            </AddCard>
          )}
        </CardGrid>
      </Section>

      {diagramSection("play")}
      {diagramSection("setPieces")}

      <Section title={t.notes}>
        <TextArea
          rows={3}
          aria-label={t.notes}
          value={plan.notes}
          disabled={ro}
          onChange={(e) => change({ notes: e.target.value })}
        />
      </Section>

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
      {conflictDialog}
    </Stack>
  );
}
