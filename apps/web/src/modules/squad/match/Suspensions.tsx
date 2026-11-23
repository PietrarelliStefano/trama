/** Suspensions due from the cards, registered as availability. */
import type { Player, Team } from "@trama/core-data";
import { playerName } from "@trama/core-data";
import { suspensionsDue } from "@trama/lineup";
import { addDays } from "@trama/method";
import { useCallback, useEffect, useRef, useState } from "react";
import { it } from "../../../it";
import { core } from "../../../store";
import { dayLabel, localParts } from "../../../team/dates";

const t = it.modules.squad;

export function Suspensions({
  team,
  canEdit,
  version,
  focus,
}: {
  team: Team;
  canEdit: boolean;
  version: number;
  /** Opened from «Squalifiche» (⌘K, an old link): the page scrolls here. */
  focus?: boolean;
}) {
  const box = useRef<HTMLElement>(null);
  useEffect(() => {
    if (focus) box.current?.scrollIntoView?.({ block: "start" });
  }, [focus]);
  const [due, setDue] = useState<{ player: Player; s: ReturnType<typeof suspensionsDue>[number] }[] | null>(null);
  const [rule, setRule] = useState({ yellowLimit: 5, redMatches: 1 });
  const [error, setError] = useState("");
  const reload = useCallback(async () => {
    try {
      const [players, events, r] = await Promise.all([
        core.listPlayers(team.id),
        core.listEvents(team.id),
        core.getDisciplineRule(team.id),
      ]);
      setRule(r);
      const matches = events.filter((e) => e.kind === "match");
      const [figures, availability] = await Promise.all([
        core.listMatchPlayers(matches.map((m) => m.id)),
        core.listAvailability(players.map((p) => p.id)),
      ]);
      const dateOf = new Map(matches.map((m) => [m.id, localParts(m.startsAt).date]));
      const registered = availability
        .filter((a) => a.status === "suspended")
        .map((a) => ({ playerId: a.playerId, afterMatch: addDays(a.fromDate, -1) }));
      const list = suspensionsDue(
        figures.map((f) => ({ date: dateOf.get(f.eventId)!, playerId: f.playerId, yellow: f.yellow, red: f.red })),
        r,
        registered,
      );
      setDue(list.map((s) => ({ player: players.find((p) => p.id === s.playerId)!, s })).filter((x) => x.player));
    } catch (e) {
      setError((e as Error).message);
    }
  }, [team.id]);
  useEffect(() => {
    void reload();
  }, [reload, version]);
  return (
    <section ref={box} id="squalifiche" className="panel stack" aria-label={t.suspensions}>
      <h2>{t.suspensions}</h2>
      <div className="row">
        <label className="field small">
          <span>{t.yellowLimit}</span>
          <input
            inputMode="numeric"
            disabled={!canEdit}
            value={rule.yellowLimit}
            onChange={(e) => setRule({ ...rule, yellowLimit: Number(e.target.value.replace(/\D/g, "")) || 0 })}
            onBlur={() =>
              canEdit && void core.saveDisciplineRule(team.id, rule).then(reload, (e: Error) => setError(e.message))
            }
          />
        </label>
        <label className="field small">
          <span>{t.redMatches}</span>
          <input
            inputMode="numeric"
            disabled={!canEdit}
            value={rule.redMatches}
            onChange={(e) => setRule({ ...rule, redMatches: Number(e.target.value.replace(/\D/g, "")) || 0 })}
            onBlur={() =>
              canEdit && void core.saveDisciplineRule(team.id, rule).then(reload, (e: Error) => setError(e.message))
            }
          />
        </label>
      </div>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {due && !due.length && <p className="muted">{t.noSuspensions}</p>}
      <ul className="readiness">
        {due?.map(({ player, s }) => (
          <li key={player.id + s.afterMatch} className="ready red">
            <span className="light" aria-hidden="true" />
            <span className="grow">
              <b>{playerName(player)}</b> · {s.reason === "red" ? t.dueRed(s.matches) : t.dueYellows(s.yellows)} ·{" "}
              <span className="muted">{t.after(dayLabel(`${s.afterMatch}T12:00:00`))}</span>
            </span>
            {canEdit && (
              <button
                onClick={async () => {
                  await core.addAvailability({
                    playerId: player.id,
                    status: "suspended",
                    fromDate: addDays(s.afterMatch, 1),
                    matches: s.matches,
                    note: s.reason === "red" ? t.noteRed : t.noteYellows(s.yellows),
                  });
                  await reload();
                }}
              >
                {t.register}
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
