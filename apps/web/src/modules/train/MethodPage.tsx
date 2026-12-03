/**
 * The team's method (parity with TrainMind's team settings): level, game systems with their stage, game
 * model in the coach's words, session structure, style of the days, per phase what the coach wants and what
 * the team does today, space per player, staff, warm-up and final game, the coach's switches for the AI.
 */
import { AiButton, Button, Drawer, EmptyState, Notice, Section, Select, TimeField, useToast } from "@trama/ui";
import type { Team } from "@trama/core-data";
import {
  addDays,
  AI_RULES,
  GAME_PHASES,
  mondayOf,
  PRIORITIES,
  readProfile,
  SPACE_TYPES,
  SYSTEM_STAGES,
  type TrainProfile,
} from "@trama/method";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { it } from "../../it";
import { core } from "../../store";
import { useTeam } from "../../team/team";
import { useSaveOnLeave } from "../../saveOnLeave";
import { today } from "../../team/dates";
import { reviewText } from "../../../api/_ai/method";
import { todayFromReviews } from "./ai/aiClient";
import { aiContext, scrubNames } from "./ai/context";
import { useAi } from "../../rights";

const t = it.modules.train.method;
const phaseLabel = it.modules.train.model.phases;
const days = it.modules.train.days;

function Text({
  label,
  value,
  onChange,
  hint,
  rows = 3,
  disabled,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  hint?: string;
  rows?: number;
  disabled: boolean;
}) {
  return (
    <label className="field">
      <span>{label}</span>
      <textarea
        rows={rows}
        value={value}
        placeholder={hint}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}

export function MethodPage({ team, canEdit }: { team: Team; canEdit: boolean }) {
  const teamState = useTeam();
  const [p, setP] = useState<TrainProfile | null>(null);
  const toast = useToast();
  const [error, setError] = useState("");
  const aiOn = useAi();
  const [editing, setEditing] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  /**
   * TrainMind's «Compila "oggi" dalle analisi delle partite»: the AI reads the coach's match reviews of the last ten
   * weeks (and the video counts) and writes «oggi la squadra» for each phase it can say something about.
   */
  const fillToday = async () => {
    if (!p) return;
    setError("");
    setReading(true);
    try {
      const monday = mondayOf(today());
      const [weeks, players] = await Promise.all([
        core.listTrainWeeks(team.id, addDays(monday, -70), addDays(monday, 21)),
        core.listPlayers(team.id).catch(() => []),
      ]);
      const reviews = weeks
        .filter((w) => w.review)
        .map((w) => `${w.weekStart}: ${reviewText({ ...w.review!, minutes: null }, w.plan.idea)}`);
      if (!reviews.length) {
        setError(t.todayNoReviews);
        return;
      }
      const draft = await todayFromReviews(
        team.id,
        await aiContext(team, monday),
        scrubNames(reviews.join("\n\n"), players),
      );
      const phases = { ...p.phases };
      let n = 0;
      for (const ph of GAME_PHASES) {
        const text = draft.phases[ph];
        if (!text) continue;
        phases[ph] = { ...(phases[ph] ?? { want: "", today: "", priority: "medium" }), today: text };
        n++;
      }
      set({ phases });
      toast(t.todayFilled(n), "ok");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setReading(false);
    }
  };
  const dirty = useRef(false);
  const latest = useRef(p);
  latest.current = p;
  // Saves by itself a moment after the last change, and at once when the page is hidden, closed or left.
  const flush = () => {
    if (!dirty.current || !latest.current) return;
    dirty.current = false;
    core.saveTrainProfile(team.id, readProfile(latest.current)).then(
      () => toast(t.saved, "ok"),
      (e: Error) => setError(e.message),
    );
  };
  useSaveOnLeave(flush);
  useEffect(() => {
    if (!p || !dirty.current) return;
    const timer = setTimeout(flush, 700);
    return () => clearTimeout(timer);
  }, [p, team.id, toast]);

  useEffect(() => {
    let live = true;
    core.getTrainProfile(team.id).then(
      (x) => live && setP(x),
      (e: Error) => live && setError(e.message),
    );
    return () => {
      live = false;
    };
  }, [team.id]);

  if (!p) return error ? <Notice tone="error">{error}</Notice> : <Notice>{it.modules.loading}</Notice>;
  const ro = !canEdit;
  const set = (patch: Partial<TrainProfile>) => {
    setP({ ...p, ...patch });
    dirty.current = true;
  };
  // Each section: what is written (read only) and «Modifica», which opens its fields in a side panel.
  const blocks: { id: string; title: string; rows: [string, string][]; body: ReactNode }[] = [
    {
      id: "team",
      title: t.team,
      rows: [
        [t.level, p.level],
        [t.facilities, p.facilities],
        [
          t.systems,
          p.systems
            .map((x) => x.name)
            .filter(Boolean)
            .join(" · "),
        ],
        [t.gameModel, p.gameModel],
        [t.sessionStructure, p.sessionStructure],
      ],
      body: (
        <>
          <div className="row">
            <label className="field">
              <span>{t.level}</span>
              <input
                value={p.level}
                placeholder={t.levelHint}
                disabled={ro}
                onChange={(e) => set({ level: e.target.value })}
              />
            </label>
            <label className="field">
              <span>{t.facilities}</span>
              <input value={p.facilities} disabled={ro} onChange={(e) => set({ facilities: e.target.value })} />
            </label>
          </div>
          <h3>{t.systems}</h3>
          {p.systems.map((s, i) => (
            <div key={i} className="row method-system">
              <label className="field small">
                <span>{t.systemName}</span>
                <input
                  value={s.name}
                  disabled={ro}
                  onChange={(e) =>
                    set({ systems: p.systems.map((x, k) => (k === i ? { ...x, name: e.target.value } : x)) })
                  }
                />
              </label>
              <label className="field grow">
                <span>{t.systemUse}</span>
                <input
                  value={s.use}
                  disabled={ro}
                  onChange={(e) =>
                    set({ systems: p.systems.map((x, k) => (k === i ? { ...x, use: e.target.value } : x)) })
                  }
                />
              </label>
              <label className="field small">
                <span>{t.systemStage}</span>
                <Select
                  value={s.stage}
                  disabled={ro}
                  onChange={(e) =>
                    set({
                      systems: p.systems.map((x, k) =>
                        k === i ? { ...x, stage: e.target.value as (typeof SYSTEM_STAGES)[number] } : x,
                      ),
                    })
                  }
                >
                  {SYSTEM_STAGES.map((st) => (
                    <option key={st} value={st}>
                      {t.stages[st]}
                    </option>
                  ))}
                </Select>
              </label>
              {canEdit && (
                <button
                  type="button"
                  className="ghost danger"
                  aria-label={t.removeSystem(s.name)}
                  onClick={() => set({ systems: p.systems.filter((_, k) => k !== i) })}
                >
                  ×
                </button>
              )}
            </div>
          ))}
          {canEdit && p.systems.length < 6 && (
            <div>
              <button
                type="button"
                onClick={() => set({ systems: [...p.systems, { name: "", use: "", stage: "building" }] })}
              >
                + {t.addSystem}
              </button>
            </div>
          )}
          <Text
            label={t.gameModel}
            hint={t.gameModelHint}
            rows={8}
            value={p.gameModel}
            disabled={ro}
            onChange={(v) => set({ gameModel: v })}
          />
          <Text
            label={t.sessionStructure}
            hint={t.sessionStructureHint}
            value={p.sessionStructure}
            disabled={ro}
            onChange={(v) => set({ sessionStructure: v })}
          />
        </>
      ),
    },
    {
      id: "dayStyles",
      title: t.dayStyles,
      rows: days.map((d, i) => [d, p.dayStyles[String(i)] ?? ""] as [string, string]),
      body: (
        <>
          <p className="muted small">{t.dayStylesHint}</p>
          {days.map((d, i) => (
            <label key={i} className="field">
              <span>{d}</span>
              <input
                value={p.dayStyles[String(i)] ?? ""}
                disabled={ro}
                onChange={(e) => set({ dayStyles: { ...p.dayStyles, [String(i)]: e.target.value } })}
              />
            </label>
          ))}
        </>
      ),
    },
    {
      id: "phases",
      title: t.phases,
      rows: GAME_PHASES.map(
        (ph) =>
          [
            phaseLabel[ph],
            p.phases[ph]?.want ? `${p.phases[ph]!.want} (${t.priorities[p.phases[ph]!.priority]})` : "",
          ] as [string, string],
      ),
      body: (
        <>
          {canEdit && aiOn.train && (
            <div className="row">
              <AiButton disabled={reading} onClick={() => void fillToday()}>
                {reading ? t.todayReading : t.todayFill}
              </AiButton>
            </div>
          )}
          {GAME_PHASES.map((ph) => {
            const x = p.phases[ph] ?? { want: "", today: "", priority: "medium" as const };
            const put = (patch: Partial<typeof x>) => set({ phases: { ...p.phases, [ph]: { ...x, ...patch } } });
            return (
              <fieldset key={ph} className="stack tight method-phase">
                <legend>{phaseLabel[ph]}</legend>
                <div className="row">
                  <Text
                    label={`${t.want} · ${phaseLabel[ph]}`}
                    rows={2}
                    value={x.want}
                    disabled={ro}
                    onChange={(v) => put({ want: v })}
                  />
                  <Text
                    label={`${t.today} · ${phaseLabel[ph]}`}
                    rows={2}
                    value={x.today}
                    disabled={ro}
                    onChange={(v) => put({ today: v })}
                  />
                  <label className="field small">
                    <span>{t.priority}</span>
                    <Select
                      value={x.priority}
                      disabled={ro}
                      aria-label={`${t.priority} · ${phaseLabel[ph]}`}
                      onChange={(e) => put({ priority: e.target.value as (typeof PRIORITIES)[number] })}
                    >
                      {PRIORITIES.map((pr) => (
                        <option key={pr} value={pr}>
                          {t.priorities[pr]}
                        </option>
                      ))}
                    </Select>
                  </label>
                </div>
              </fieldset>
            );
          })}
        </>
      ),
    },
    {
      id: "spaces",
      title: t.spaces,
      rows: SPACE_TYPES.map((k) => [t.spaceTypes[k], `${p.spaces[k][0]}–${p.spaces[k][1]} m²`] as [string, string]),
      body: (
        <>
          <p className="muted small">{t.spacesHint}</p>
          {SPACE_TYPES.map((k) => (
            <div key={k} className="row method-space">
              <span className="grow">{t.spaceTypes[k]}</span>
              {[0, 1].map((i) => (
                <label key={i} className="field small">
                  <span>{i === 0 ? t.min : t.max}</span>
                  <input
                    type="number"
                    min={1}
                    max={2000}
                    aria-label={`${t.spaceTypes[k]} ${i === 0 ? t.min : t.max}`}
                    value={p.spaces[k][i]}
                    disabled={ro}
                    onChange={(e) => {
                      const r: [number, number] = [...p.spaces[k]];
                      r[i] = Number(e.target.value);
                      set({ spaces: { ...p.spaces, [k]: r } });
                    }}
                  />
                </label>
              ))}
            </div>
          ))}
        </>
      ),
    },
    {
      id: "staff",
      title: t.staff,
      rows: [
        [t.fitnessCoach, p.fitnessCoach ? it.modules.train.method.yes : it.modules.train.method.no],
        [t.notes, p.notes],
      ],
      body: (
        <>
          <label className="row tight">
            <input
              type="checkbox"
              checked={p.fitnessCoach}
              disabled={ro}
              onChange={(e) => set({ fitnessCoach: e.target.checked })}
            />
            {t.fitnessCoach}
          </label>
          <label className="row tight">
            <input
              type="checkbox"
              checked={p.coachAlone}
              disabled={ro}
              onChange={(e) => set({ coachAlone: e.target.checked })}
            />
            {t.coachAlone}
          </label>
          <div className="row">
            <label className="field small">
              <span>{t.goalkeeperCoach}</span>
              <Select
                value={p.goalkeeperCoach}
                disabled={ro}
                onChange={(e) => set({ goalkeeperCoach: e.target.value as TrainProfile["goalkeeperCoach"] })}
              >
                {(["never", "sometimes", "always"] as const).map((g) => (
                  <option key={g} value={g}>
                    {t.goalkeeperCoaches[g]}
                  </option>
                ))}
              </Select>
            </label>
            <label className="field small">
              <span>{t.activation}</span>
              <input
                type="number"
                min={0}
                max={30}
                value={p.activation}
                disabled={ro}
                onChange={(e) => set({ activation: Number(e.target.value) })}
              />
            </label>
            <label className="field small">
              <span>{t.finalGame}</span>
              <input
                type="number"
                min={0}
                max={45}
                value={p.finalGame}
                disabled={ro}
                onChange={(e) => set({ finalGame: Number(e.target.value) })}
              />
            </label>
          </div>
          {/* The team's usual match day (TrainMind's settings): the MD days of every week without a match in
              the calendar come from it; a single week changes it in «Partita della settimana». */}
          <label className="field small">
            <span>{t.matchDay}</span>
            <Select
              value={team.matchWeekday ?? ""}
              disabled={ro}
              onChange={async (e) => {
                try {
                  await core.updateTeam(team.id, {
                    name: team.name,
                    season: team.season,
                    category: team.category,
                    matchWeekday: e.target.value ? Number(e.target.value) : null,
                  });
                  await teamState.reload();
                  toast(t.saved, "ok");
                } catch (err) {
                  toast((err as Error).message, "error");
                }
              }}
            >
              <option value="">{t.matchDayNone}</option>
              {it.modules.train.daysLong.map((d, i) => (
                <option key={d} value={i + 1}>
                  {d}
                </option>
              ))}
            </Select>
          </label>
          {/* The team's usual week (TrainMind's settings): the template week and the AI start from it. */}
          <fieldset className="stack tight">
            <legend className="muted small">{t.trainingDays}</legend>
            <div className="row">
              {days.map((d, i) => (
                <label key={i} className="row tight training-day">
                  <input
                    type="checkbox"
                    aria-label={`${t.trainingDays}: ${d}`}
                    checked={p.trainingDays.includes(i)}
                    disabled={ro}
                    onChange={(e) =>
                      set({
                        trainingDays: e.target.checked
                          ? [...p.trainingDays, i].sort()
                          : p.trainingDays.filter((x) => x !== i),
                      })
                    }
                  />
                  {d}
                  {p.trainingDays.includes(i) && (
                    <TimeField
                      aria-label={`${t.timeOf} ${d}`}
                      value={p.times[String(i)] ?? "18:00"}
                      disabled={ro}
                      onChange={(hm) => hm && set({ times: { ...p.times, [String(i)]: hm } })}
                    />
                  )}
                </label>
              ))}
            </div>
            <label className="field small">
              <span>{t.sessionMinutes}</span>
              <input
                type="number"
                min={30}
                max={240}
                value={p.sessionMinutes}
                disabled={ro}
                onChange={(e) => set({ sessionMinutes: Number(e.target.value) })}
              />
            </label>
          </fieldset>
          {p.goalkeeperCoach === "sometimes" && (
            <fieldset className="stack tight">
              <legend className="muted small">{t.goalkeeperDays}</legend>
              <div className="row">
                {days.map((d, i) => (
                  <label key={i} className="row tight">
                    <input
                      type="checkbox"
                      checked={p.goalkeeperDays.includes(i)}
                      disabled={ro}
                      onChange={(e) =>
                        set({
                          goalkeeperDays: e.target.checked
                            ? [...p.goalkeeperDays, i].sort()
                            : p.goalkeeperDays.filter((x) => x !== i),
                        })
                      }
                    />
                    {d}
                  </label>
                ))}
              </div>
            </fieldset>
          )}
          <h3>{t.reference}</h3>
          <div className="row">
            <label className="field small">
              <span>{t.referenceCoach}</span>
              <input value={p.referenceCoach} disabled={ro} onChange={(e) => set({ referenceCoach: e.target.value })} />
            </label>
            <Text
              label={t.referencePrinciples}
              rows={2}
              value={p.referencePrinciples}
              disabled={ro}
              onChange={(v) => set({ referencePrinciples: v })}
            />
          </div>
          <Text label={t.notes} value={p.notes} disabled={ro} onChange={(v) => set({ notes: v })} />
        </>
      ),
    },
    {
      id: "rules",
      title: t.rules,
      rows: [
        [t.rules, t.rulesOn(AI_RULES.filter((r) => p.rules[r]).length, AI_RULES.length)],
        [t.aiDrawings, p.aiDrawings ? t.on : t.off],
      ],
      body: (
        <>
          <p className="muted small">{t.rulesHint}</p>
          {AI_RULES.map((r) => (
            <label key={r} className="row tight">
              <input
                type="checkbox"
                checked={p.rules[r]}
                disabled={ro}
                onChange={(e) => set({ rules: { ...p.rules, [r]: e.target.checked } })}
              />
              {t.ruleLabels[r]}
            </label>
          ))}
          <label className="row tight">
            <input
              type="checkbox"
              checked={p.aiDrawings}
              disabled={ro}
              onChange={(e) => set({ aiDrawings: e.target.checked })}
            />
            {t.aiDrawings}
          </label>
          <p className="muted small">{t.aiDrawingsHint}</p>
        </>
      ),
    },
  ];
  const current = blocks.find((b) => b.id === editing) ?? null;

  return (
    <div className="stack method">
      <p className="muted">{t.intro}</p>
      {error && <Notice tone="error">{error}</Notice>}
      {blocks.map((b) => {
        const rows = b.rows.filter(([, v]) => v.trim());
        return (
          <Section
            key={b.id}
            title={b.title}
            label={b.title}
            actions={
              canEdit && (
                <Button size="sm" aria-label={t.editOf(b.title)} onClick={() => setEditing(b.id)}>
                  {t.edit}
                </Button>
              )
            }
          >
            {rows.length ? (
              <dl className="tu-details method-summary">
                {rows.map(([k, v]) => (
                  <div key={k}>
                    <dt className="muted small">{k}</dt>
                    <dd>{v}</dd>
                  </div>
                ))}
              </dl>
            ) : (
              <EmptyState title={t.emptySection} />
            )}
          </Section>
        );
      })}
      {/* Fields in a side panel; what is typed saves by itself (plan 2.0, T7: no «Salva» to remember). */}
      <Drawer open={!!current} title={current?.title ?? ""} onClose={() => setEditing(null)}>
        {current?.body}
      </Drawer>
    </div>
  );
}
