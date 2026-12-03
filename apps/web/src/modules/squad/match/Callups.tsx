/** Step 1: the call-up with the players' responses and the guests of this match only. */
import { DataTable, Select, useToast } from "@trama/ui";
import type { CalendarEvent, CallupResponse, Player } from "@trama/core-data";
import { outForMatchOn, playerName, unavailableOn } from "@trama/core-data";
import { ALL_POSITIONS } from "@trama/lineup";
import { useState } from "react";
import { it } from "../../../it";
import { core, players } from "../../../store";
import { useOrgFeatures } from "../../../players/features";
import { localParts } from "../../../team/dates";
import { CallupImage } from "./CallupImage";
import { type MatchData } from "./data";
import { useTeam } from "../../../team/team";

const t = it.modules.squad;

export function Callups({
  match,
  data,
  canEdit,
  onSaved,
}: {
  match: CalendarEvent;
  data: MatchData;
  canEdit: boolean;
  onSaved: () => void;
}) {
  const day = localParts(match.startsAt).date;
  const out = unavailableOn(data.availability, day);
  const outForMatch = outForMatchOn(data.availability, day);
  const [rows, setRows] = useState(
    () => new Map(data.callups.map((c) => [c.playerId, { response: c.response, note: c.note ?? "" }])),
  );
  const toast = useToast();
  const { team } = useTeam();
  const playersOn = useOrgFeatures(team?.orgId).includes("players");
  const source = new Map(data.callups.map((c) => [c.playerId, c.source ?? null]));
  const [error, setError] = useState("");
  const set = (id: string, v: { response: CallupResponse; note: string } | null) => {
    const next = new Map(rows);
    if (v) next.set(id, v);
    else next.delete(id);
    setRows(next);
  };
  const counts = [...rows.values()].reduce(
    (a, r) => ({ ...a, [r.response]: (a[r.response] ?? 0) + 1 }),
    {} as Record<string, number>,
  );
  return (
    <div className="stack">
      <p className="muted">{t.callupSummary(rows.size, counts.yes ?? 0, counts.no ?? 0, counts.pending ?? 0)}</p>
      <div className="row">
        {canEdit && (
          <button
            onClick={() => {
              const next = new Map(rows);
              for (const p of data.players)
                // «Acciaccato» and «aggregato» can be called up (they play for this team).
                if (!outForMatch.has(p.id) && !next.has(p.id)) next.set(p.id, { response: "pending", note: "" });
              setRows(next);
            }}
          >
            {t.callAvailable}
          </button>
        )}
        {team && (
          <CallupImage
            teamId={team.id}
            teamName={team.name}
            match={match}
            players={data.players}
            rows={rows}
            guests={data.guests}
          />
        )}
        {canEdit && playersOn && data.callups.length > 0 && (
          <button
            onClick={async () => {
              setError("");
              try {
                toast(it.players.notified(await players.notifyCallup(match.id)), "ok");
              } catch (e) {
                setError((e as Error).message);
              }
            }}
          >
            {it.players.notify}
          </button>
        )}
      </div>
      <DataTable
        label={t.callupTable}
        rows={data.players}
        rowKey={(p) => p.id}
        details={playerName}
        rowTone={(p) => (outForMatch.has(p.id) ? "muted" : undefined)}
        columns={[
          {
            key: "called",
            header: t.called,
            summary: true,
            cell: (p) => (
              <input
                type="checkbox"
                aria-label={t.callPlayer(playerName(p))}
                disabled={!canEdit}
                checked={rows.has(p.id)}
                onChange={(e) => set(p.id, e.target.checked ? { response: "pending", note: "" } : null)}
              />
            ),
          },
          {
            key: "player",
            header: t.player,
            primary: true,
            cell: (p) => {
              const status = out.get(p.id);
              return (
                <>
                  {p.number !== null && <span className="muted">{p.number} </span>}
                  {playerName(p)}
                  {status && <span className="warn-text small"> · {t.unavailable[status]}</span>}
                </>
              );
            },
          },
          {
            key: "trainings",
            header: t.trainings,
            numeric: true,
            cell: (p) => {
              const [present, total] = data.trainings.get(p.id) ?? [0, 0];
              return total ? `${present}/${total}` : "—";
            },
          },
          {
            key: "response",
            header: t.response,
            cell: (p) => {
              const r = rows.get(p.id);
              if (!r) return null;
              const s = source.get(p.id);
              return (
                <>
                  <Select
                    aria-label={t.responseOf(playerName(p))}
                    disabled={!canEdit}
                    value={r.response}
                    onChange={(e) => set(p.id, { ...r, response: e.target.value as CallupResponse })}
                  >
                    {(["pending", "yes", "maybe", "no"] as const).map((x) => (
                      <option key={x} value={x}>
                        {t.responses[x]}
                      </option>
                    ))}
                  </Select>
                  {s && s !== "staff" && <span className="muted small"> {it.players.fromApp[s]}</span>}
                </>
              );
            },
          },
          {
            key: "note",
            header: t.note,
            cell: (p) => {
              const r = rows.get(p.id);
              return (
                r && (
                  <input
                    aria-label={t.noteOf(playerName(p))}
                    disabled={!canEdit}
                    maxLength={200}
                    value={r.note}
                    onChange={(e) => set(p.id, { ...r, note: e.target.value })}
                  />
                )
              );
            },
          },
        ]}
      />
      <MatchGuests match={match} guests={data.guests} canEdit={canEdit} onChange={onSaved} />
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {canEdit && (
        <div className="row end">
          <button
            className="primary"
            onClick={async () => {
              setError("");
              try {
                await core.setCallups(
                  match.id,
                  [...rows].map(([playerId, r]) => ({ playerId, response: r.response, note: r.note })),
                );
                toast(t.saved, "ok");
                onSaved();
              } catch (e) {
                setError((e as Error).message);
              }
            }}
          >
            {t.saveCallup}
          </button>
        </div>
      )}
    </div>
  );
}

/** Why a player is not at their best, in a few words (empty when fit). */
function MatchGuests({
  match,
  guests,
  canEdit,
  onChange,
}: {
  match: CalendarEvent;
  guests: Player[];
  canEdit: boolean;
  onChange: () => void;
}) {
  const [name, setName] = useState("");
  const [position, setPosition] = useState("");
  const [error, setError] = useState("");
  return (
    <section className="stack tight match-guests" aria-label={t.guests}>
      <h3>{t.guests}</h3>
      <p className="muted small">{t.guestsHint}</p>
      {guests.length > 0 && (
        <ul className="plain-list">
          {guests.map((g) => (
            <li key={g.id}>
              <span>
                <b>{g.lastName}</b>
                {g.positions.length > 0 && <span className="muted"> · {g.positions.join(", ")}</span>}
              </span>
              {canEdit && (
                <button
                  className="ghost danger small"
                  aria-label={t.removeGuest(g.lastName)}
                  onClick={async () => {
                    try {
                      await core.removeGuest(g.id);
                      onChange();
                    } catch (e) {
                      setError((e as Error).message);
                    }
                  }}
                >
                  ✕
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {canEdit && (
        <form
          className="row wrap"
          onSubmit={async (e) => {
            e.preventDefault();
            setError("");
            try {
              await core.addGuest(match.id, { name, positions: position ? [position] : [] });
              setName("");
              setPosition("");
              onChange();
            } catch (err) {
              setError((err as Error).message);
            }
          }}
        >
          <label className="field">
            <span>{t.guestName}</span>
            <input
              value={name}
              maxLength={80}
              required
              placeholder={t.guestNameHint}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <label className="field">
            <span>{t.guestPosition}</span>
            <Select value={position} onChange={(e) => setPosition(e.target.value)}>
              <option value="">—</option>
              {ALL_POSITIONS.map((x) => (
                <option key={x} value={x}>
                  {x}
                </option>
              ))}
            </Select>
          </label>
          <button type="submit" className="align-end">
            + {t.addGuest}
          </button>
        </form>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
