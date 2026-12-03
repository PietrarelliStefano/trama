/**
 * The player's card (docs/ARCHITETTURA.md §4.1, SQUAD_BASE.md §4.1): one place for a player, opened from Squad › Rosa.
 * Data and availability belong to the core (any active module); the season summary and the evaluations of Train appear
 * only when the organisation has Train. No diagnosis is ever asked: the note is free text.
 */
import { Button, DateField, PlayerNumber, Section, Select, StatusDot, Tabs, TextLink, useConfirm } from "@trama/ui";
import type { Availability, AvailabilityStatus, Player, Team } from "@trama/core-data";
import { playerName, statusOn } from "@trama/core-data";
import { addDays } from "@trama/method";
import { useCallback, useEffect, useState } from "react";
import { it } from "../it";
import { PlayerDetail } from "../modules/train/PlayersPage";
import { useEntitlement } from "../rights";
import { core } from "../store";
import { today } from "./dates";
import { PlayerDialog } from "./Roster";
import { PlayerAccounts } from "../players/PlayerAccounts";

const t = it.team.player;
const STATUSES: AvailabilityStatus[] = ["injured", "ill", "doubtful", "absent", "first_team", "suspended"];
const short = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;

/** Text of one availability record: «infortunato · dal 10/11 · rientro 28/11». */
export function availabilityText(a: Availability): string {
  return [
    t.statuses[a.status],
    t.from(short(a.fromDate)),
    a.toDate ? t.back(short(addDays(a.toDate, 1))) : a.matches ? t.matches(a.matches) : t.open,
  ].join(" · ");
}

function AvailabilityForm({ player, onSaved }: { player: Player; onSaved: () => void }) {
  const [status, setStatus] = useState<AvailabilityStatus>("injured");
  const [from, setFrom] = useState(today());
  const [back, setBack] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  return (
    <form
      className="stack availability-form"
      onSubmit={async (e) => {
        e.preventDefault();
        setError("");
        if (back && back <= from) return setError(t.backAfter);
        try {
          await core.addAvailability({
            playerId: player.id,
            status,
            fromDate: from,
            // In the data the end is the last day out; the coach thinks in «back on».
            toDate: back ? addDays(back, -1) : null,
            matches: null,
            note: note.trim() || null,
          });
          setBack("");
          setNote("");
          onSaved();
        } catch (err) {
          setError((err as Error).message);
        }
      }}
    >
      <div className="row wrap">
        <label className="field">
          <span>{t.status}</span>
          <Select value={status} onChange={(e) => setStatus(e.target.value as AvailabilityStatus)}>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {t.statuses[s]}
              </option>
            ))}
          </Select>
        </label>
        <label className="field">
          <span>{t.fromLabel}</span>
          <DateField value={from} required onChange={setFrom} />
        </label>
        <label className="field">
          <span>{t.backLabel}</span>
          <DateField value={back} min={from} onChange={setBack} />
        </label>
      </div>
      <label className="field">
        <span>{t.note}</span>
        <input value={note} maxLength={500} placeholder={t.noteHint} onChange={(e) => setNote(e.target.value)} />
      </label>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <div className="row end">
        <button type="submit" className="primary">
          {t.add}
        </button>
      </div>
    </form>
  );
}

export function PlayerCard({ team, playerId, canEdit }: { team: Team; playerId: string; canEdit: boolean }) {
  const [askConfirm, confirmDialog] = useConfirm();
  const train = useEntitlement("train");
  const [player, setPlayer] = useState<Player | null | undefined>(undefined);
  const [records, setRecords] = useState<Availability[]>([]);
  const [matchDays, setMatchDays] = useState<string[]>([]);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<"availability" | "train">("availability");
  const reload = useCallback(async () => {
    try {
      const [players, av, events] = await Promise.all([
        core.listPlayers(team.id),
        core.listAvailability([playerId]),
        core.listEvents(team.id),
      ]);
      setPlayer(players.find((p) => p.id === playerId) ?? null);
      setRecords(av);
      setMatchDays(events.filter((e) => e.kind === "match").map((e) => e.startsAt.slice(0, 10)));
    } catch (e) {
      setError((e as Error).message);
    }
  }, [team.id, playerId]);
  useEffect(() => {
    void reload();
  }, [reload]);

  if (player === undefined) return <p className="muted pad">{it.loading}</p>;
  if (player === null)
    return (
      <section className="panel stack">
        <p>{t.missing}</p>
        <a href="#/squadra">{t.toRoster}</a>
      </section>
    );
  const now = today();
  const status = statusOn(records, now, matchDays);
  const sorted = [...records].sort((a, b) => b.fromDate.localeCompare(a.fromDate));
  const act = (fn: () => Promise<unknown>) => async () => {
    setError("");
    try {
      await fn();
      await reload();
    } catch (e) {
      setError((e as Error).message);
    }
  };
  return (
    <>
      <section className="player-head" aria-label={playerName(player)}>
        <PlayerNumber number={player.number} />
        <div className="stack tight grow">
          <h2>{playerName(player)}</h2>
          <span className="muted">
            {[
              player.positions.join(" / "),
              player.foot ? it.roster.feet[player.foot] : "",
              player.birthYear ? t.born(player.birthYear) : "",
            ]
              .filter(Boolean)
              .join(" · ") || t.noData}
          </span>
        </div>
        <StatusDot
          status={!status ? "ok" : status === "doubtful" || status === "first_team" ? "warn" : "out"}
          label={status ? t.statuses[status] : t.available}
        />
        <div className="row">
          {canEdit && <Button onClick={() => setEditing(true)}>{it.roster.edit}</Button>}
          <TextLink href="#/squadra">{t.toRoster}</TextLink>
        </div>
      </section>
      {train.known && (
        <Tabs
          label={t.sections}
          value={tab}
          onChange={setTab}
          tabs={[
            { value: "availability", label: t.availability },
            { value: "train", label: t.train },
          ]}
        />
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {(tab === "availability" || !train.known) && (
        <Section title={t.availability} label={t.availability}>
          {!sorted.length && <p className="muted">{t.none}</p>}
          {sorted.length > 0 && (
            <ul className="plain-list">
              {sorted.map((a) => {
                const current = statusOn([a], now, matchDays) !== null;
                return (
                  <li key={a.id}>
                    <span>
                      <b>{availabilityText(a)}</b>
                      {a.note && <span className="muted"> · {a.note}</span>}
                    </span>
                    {canEdit && (
                      <span className="row tight">
                        {current && a.status !== "suspended" && (
                          <button
                            className="small"
                            onClick={act(() =>
                              a.fromDate >= now
                                ? core.deleteAvailability(a.id)
                                : core.endAvailability(a.id, addDays(now, -1)),
                            )}
                          >
                            {t.isBack}
                          </button>
                        )}
                        <button
                          className="ghost danger small"
                          aria-label={t.remove(availabilityText(a))}
                          onClick={act(async () => {
                            if (await askConfirm(t.confirmRemove, { action: it.ui.takeOff, danger: true }))
                              await core.deleteAvailability(a.id);
                          })}
                        >
                          ✕
                        </button>
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          {canEdit && <AvailabilityForm player={player} onSaved={() => void reload()} />}
        </Section>
      )}
      {(tab === "availability" || !train.known) && <PlayerAccounts team={team} player={player} canEdit={canEdit} />}
      {train.known && tab === "train" && <PlayerDetail team={team} player={player} canEdit={train.active} embedded />}
      {editing && (
        <PlayerDialog
          player={player}
          onClose={() => setEditing(false)}
          onSave={async (input) => {
            await core.updatePlayer(player.id, input);
            await reload();
          }}
        />
      )}
      {confirmDialog}
    </>
  );
}
