/**
 * The team's method (parity with TrainMind's team settings): level, game systems with their stage, game
 * model in the coach's words, session structure, style of the days, per phase what the coach wants and what
 * the team does today, space per player, staff, warm-up and final game, the coach's switches for the AI.
 */
import { useToast } from "@trama/ui";
import type { Team } from "@trama/core-data";
import {
  AI_RULES,
  GAME_PHASES,
  PRIORITIES,
  readProfile,
  SPACE_TYPES,
  SYSTEM_STAGES,
  type TrainProfile,
} from "@trama/method";
import { useEffect, useState } from "react";
import { it } from "../../it";
import { core } from "../../store";
import { useTeam } from "../../team/team";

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

  if (!p) return error ? <p className="error pad">{error}</p> : <p className="muted pad">{it.modules.loading}</p>;
  const ro = !canEdit;
  const set = (patch: Partial<TrainProfile>) => {
    setP({ ...p, ...patch });
  };

  return (
    <form
      className="stack method"
      onSubmit={async (e) => {
        e.preventDefault();
        setError("");
        try {
          setP(await core.saveTrainProfile(team.id, readProfile(p)));
          toast(t.saved, "ok");
        } catch (err) {
          setError((err as Error).message);
        }
      }}
    >
      <p className="muted">{t.intro}</p>

      <section className="panel stack">
        <h2>{t.team}</h2>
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
              <select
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
              </select>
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
      </section>

      <section className="panel stack">
        <h2>{t.dayStyles}</h2>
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
      </section>

      <section className="panel stack">
        <h2>{t.phases}</h2>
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
                  <select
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
                  </select>
                </label>
              </div>
            </fieldset>
          );
        })}
      </section>

      <section className="panel stack">
        <h2>{t.spaces}</h2>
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
      </section>

      <section className="panel stack">
        <h2>{t.staff}</h2>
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
            <select
              value={p.goalkeeperCoach}
              disabled={ro}
              onChange={(e) => set({ goalkeeperCoach: e.target.value as TrainProfile["goalkeeperCoach"] })}
            >
              {(["never", "sometimes", "always"] as const).map((g) => (
                <option key={g} value={g}>
                  {t.goalkeeperCoaches[g]}
                </option>
              ))}
            </select>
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
          <select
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
          </select>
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
                  <input
                    type="time"
                    className="tiny"
                    aria-label={`${t.timeOf} ${d}`}
                    value={p.times[String(i)] ?? "18:00"}
                    disabled={ro}
                    onChange={(e) => set({ times: { ...p.times, [String(i)]: e.target.value } })}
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
      </section>

      <section className="panel stack">
        <h2>{t.rules}</h2>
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
      </section>

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {canEdit && (
        <div className="row method-save">
          <button className="primary" type="submit">
            {t.save}
          </button>
        </div>
      )}
    </form>
  );
}
