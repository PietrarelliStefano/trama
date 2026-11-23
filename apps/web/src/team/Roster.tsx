/** Rosa: the players of the team, added and edited in a dialog (only the birth year for minors). */
import type { Availability, Foot, Player, PlayerInput, Team } from "@trama/core-data";
import { playerName, statusOn } from "@trama/core-data";
import { today } from "./dates";
import { ALL_POSITIONS, roleOf } from "@trama/lineup";
import { useCallback, useEffect, useRef, useState } from "react";
import { it } from "../it";
import { useConfirm } from "../ui/ConfirmDialog";
import { core } from "../store";

const FEET: Foot[] = ["right", "left", "both"];

export function PlayerDialog({
  player,
  onSave,
  onClose,
}: {
  player: Player | "new";
  onSave: (input: PlayerInput) => Promise<void>;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const p = player === "new" ? null : player;
  const [lastName, setLastName] = useState(p?.lastName ?? "");
  const [firstName, setFirstName] = useState(p?.firstName ?? "");
  const [number, setNumber] = useState(p?.number?.toString() ?? "");
  const [position, setPosition] = useState(p?.positions[0] ?? "");
  const [alt, setAlt] = useState(p?.positions[1] ?? "");
  const [foot, setFoot] = useState<Foot | "">(p?.foot ?? "");
  const [birthYear, setBirthYear] = useState(p?.birthYear?.toString() ?? "");
  const [error, setError] = useState("");

  useEffect(() => {
    ref.current?.showModal();
  }, []);

  return (
    <dialog ref={ref} onClose={onClose} aria-labelledby="player-title">
      <form
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault();
          setError("");
          try {
            await onSave({
              lastName,
              firstName,
              number: number === "" ? null : Number(number),
              positions: [position, alt].filter(Boolean),
              foot: foot || null,
              birthYear: birthYear === "" ? null : Number(birthYear),
            });
            ref.current?.close();
          } catch (err) {
            setError((err as Error).message);
          }
        }}
      >
        <h2 id="player-title">{p ? it.roster.edit : it.roster.add}</h2>
        <div className="row">
          <label className="field grow">
            <span>{it.roster.lastName}</span>
            <input required value={lastName} onChange={(e) => setLastName(e.target.value)} />
          </label>
          <label className="field grow">
            <span>{it.roster.firstName}</span>
            <input value={firstName} onChange={(e) => setFirstName(e.target.value)} />
          </label>
          <label className="field small">
            <span>{it.roster.number}</span>
            <input inputMode="numeric" value={number} onChange={(e) => setNumber(e.target.value.replace(/\D/g, ""))} />
          </label>
        </div>
        <div className="row">
          <label className="field grow">
            <span>{it.roster.position}</span>
            <select value={position} onChange={(e) => setPosition(e.target.value)}>
              <option value="">—</option>
              {ALL_POSITIONS.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          <label className="field grow">
            <span>{it.roster.altPosition}</span>
            <select value={alt} onChange={(e) => setAlt(e.target.value)} disabled={!position}>
              <option value="">—</option>
              {ALL_POSITIONS.filter((x) => x !== position).map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
        </div>
        <div className="row">
          <label className="field grow">
            <span>{it.roster.foot}</span>
            <select value={foot} onChange={(e) => setFoot(e.target.value as Foot | "")}>
              <option value="">—</option>
              {FEET.map((f) => (
                <option key={f} value={f}>
                  {it.roster.feet[f]}
                </option>
              ))}
            </select>
          </label>
          <label className="field grow">
            <span>{it.roster.birthYear}</span>
            <input
              inputMode="numeric"
              maxLength={4}
              value={birthYear}
              title={it.roster.birthYearHint}
              onChange={(e) => setBirthYear(e.target.value.replace(/\D/g, ""))}
            />
          </label>
        </div>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <div className="row end">
          <button type="button" onClick={() => ref.current?.close()}>
            {it.cancel}
          </button>
          <button type="submit" className="primary">
            {it.roster.save}
          </button>
        </div>
      </form>
    </dialog>
  );
}

export function Roster({ team }: { team: Team }) {
  const [askConfirm, confirmDialog] = useConfirm();
  const [players, setPlayers] = useState<Player[] | null>(null);
  const [editing, setEditing] = useState<Player | "new" | null>(null);
  const [error, setError] = useState("");
  const [availability, setAvailability] = useState<Availability[]>([]);
  const [matchDays, setMatchDays] = useState<string[]>([]);

  const reload = useCallback(
    () =>
      core
        .listPlayers(team.id)
        .then(async (list) => {
          setPlayers(list);
          const [av, events] = await Promise.all([
            core.listAvailability(list.map((p) => p.id)),
            core.listEvents(team.id),
          ]);
          setAvailability(av);
          setMatchDays(events.filter((e) => e.kind === "match").map((e) => e.startsAt.slice(0, 10)));
        })
        .catch((e: Error) => setError(e.message)),
    [team.id],
  );
  useEffect(() => {
    void reload();
  }, [reload]);

  return (
    <section className="panel stack">
      <div className="row between">
        <span className="muted">{players ? it.roster.count(players.length) : it.loading}</span>
        <button className="primary" onClick={() => setEditing("new")}>
          {it.roster.add}
        </button>
      </div>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {players && !players.length && <p className="muted">{it.roster.empty}</p>}
      {players && players.length > 0 && (
        <table className="list roster">
          <thead>
            <tr>
              <th className="num">{it.roster.number}</th>
              <th>{it.roster.lastName}</th>
              <th>{it.roster.position}</th>
              <th>{it.roster.foot}</th>
              <th className="num">{it.roster.birthYear}</th>
              <th>{it.roster.today}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {players.map((p) => {
              const role = roleOf(p.positions);
              const status = statusOn(
                availability.filter((a) => a.playerId === p.id),
                today(),
                matchDays,
              );
              return (
                <tr key={p.id}>
                  <td className="num">{p.number ?? ""}</td>
                  <td>
                    <a className="player-link" href={`#/squadra/giocatore/${p.id}`}>
                      {playerName(p)}
                    </a>
                  </td>
                  <td>{p.positions.join(" / ") || (role ? it.roster.roles[role] : "")}</td>
                  <td>{p.foot ? it.roster.feet[p.foot] : ""}</td>
                  <td className="num">{p.birthYear ?? ""}</td>
                  <td>
                    {status ? (
                      <span className="badge warn">{it.team.player.statuses[status]}</span>
                    ) : (
                      <span className="muted small">{it.team.player.available}</span>
                    )}
                  </td>
                  <td className="actions">
                    <button className="small" onClick={() => setEditing(p)}>
                      {it.roster.editShort}
                    </button>
                    <a className="button small" href={`#/squadra/giocatore/${p.id}`}>
                      {it.roster.statusShort}
                    </a>
                    <button
                      className="ghost danger small"
                      title={it.roster.remove}
                      aria-label={`${it.roster.remove}: ${playerName(p)}`}
                      onClick={async () => {
                        if (
                          !(await askConfirm(it.roster.confirmRemove(playerName(p)), {
                            action: it.ui.takeOff,
                            danger: true,
                          }))
                        )
                          return;
                        try {
                          await core.deletePlayer(p.id);
                          await reload();
                        } catch (e) {
                          setError((e as Error).message);
                        }
                      }}
                    >
                      ✕
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      {editing && (
        <PlayerDialog
          player={editing}
          onClose={() => setEditing(null)}
          onSave={async (input) => {
            if (editing === "new") await core.createPlayer(team.id, input);
            else await core.updatePlayer(editing.id, input);
            await reload();
          }}
        />
      )}
      {confirmDialog}
    </section>
  );
}
