/** The teams of the session (plan 2.0, T6: own file). */
import { Select } from "@trama/ui";
import { type Player } from "@trama/core-data";
import { playerName } from "@trama/core-data";
import { type SessionTeam } from "@trama/method";
import { it } from "../../../it";
import { moveInTeams, sideStats, teamCoverage, type TeamSlot } from "../exercises";

const s = it.modules.train.sessionEdit;

/**
 * The teams of the day. With `onChange` each player can be moved to another side or team (TrainMind's manual
 * changes), and every side shows its roles and left-footed players.
 */
export function TeamsPanel({
  teams,
  players,
  labels,
  onChange,
  systems = [],
}: {
  teams: readonly SessionTeam[];
  players: readonly Player[];
  labels?: readonly string[];
  onChange?: (teams: SessionTeam[]) => void;
  /** Systems to check each team against (TrainMind's «1-4-3-3 ✓ / manca centrale»). */
  systems?: readonly string[];
}) {
  const name = (id: string) => {
    const p = players.find((x) => x.id === id);
    return p ? `${p.number !== null ? `${p.number} ` : ""}${playerName(p)}` : "—";
  };
  const slots: TeamSlot[] = teams.flatMap((_, k) => [
    { team: k, side: "A" as const },
    { team: k, side: "B" as const },
    { team: k, side: "goalkeepers" as const },
  ]);
  const slotName = (x: TeamSlot) =>
    `${labels?.[x.team] ?? s.teamName(x.team)} · ${x.side === "goalkeepers" ? s.goalkeepers : x.side}`;
  const side = (ids: readonly string[], here: TeamSlot, title: string) => (
    <div className="team-side">
      <p className="small">
        <b>{title}</b>
        {here.side !== "goalkeepers" && ids.length > 0 && s.sideStats(sideStats(ids, players)) && (
          <span className="muted"> · {s.sideStats(sideStats(ids, players))}</span>
        )}
      </p>
      {onChange ? (
        <ul className="team-list">
          {ids.map((id) => (
            <li key={id}>
              <span>{name(id)}</span>
              <Select
                aria-label={s.movePlayer(name(id))}
                value=""
                onChange={(e) => {
                  const to = slots[Number(e.target.value)];
                  if (to) onChange(moveInTeams(teams, id, to));
                }}
              >
                <option value="">{s.moveTo}</option>
                {slots.map((x, n) =>
                  x.team === here.team && x.side === here.side ? null : (
                    <option key={n} value={n}>
                      {slotName(x)}
                    </option>
                  ),
                )}
              </Select>
            </li>
          ))}
        </ul>
      ) : (
        <p className="small">{ids.map(name).join(", ")}</p>
      )}
    </div>
  );
  return (
    <div className="teams">
      {teams.map((tm, k) => (
        <div key={k} className="team-box">
          <h4>
            {!labels && k < 3 && <span className={`tu-team-swatch tu-team-swatch--${k}`} aria-hidden="true" />}
            {labels?.[k] ?? s.teamName(k)}
          </h4>
          {systems.length > 0 && (
            <p className="muted small">{teamCoverage([...tm.sub.A, ...tm.sub.B], players, systems).join(" · ")}</p>
          )}
          {side(tm.sub.A, { team: k, side: "A" }, "A")}
          {side(tm.sub.B, { team: k, side: "B" }, "B")}
          {(tm.goalkeepers.length > 0 || onChange) &&
            side(tm.goalkeepers, { team: k, side: "goalkeepers" }, s.goalkeepers)}
        </div>
      ))}
    </div>
  );
}
