/** Step 2: the line-up, proposed from the call-up and the players' condition. */
import { Select, useToast } from "@trama/ui";
import type { CalendarEvent, LineupDoc } from "@trama/core-data";
import { playerName } from "@trama/core-data";
import { conditionFactor, lineupPlayer, proposeFormation, slotsOf, type PlayerCondition } from "@trama/lineup";
import { useState } from "react";
import { it } from "../../../it";
import { core } from "../../../store";
import { SYSTEMS, type MatchData } from "./data";

const t = it.modules.squad;

function conditionNote(c: PlayerCondition | undefined): string {
  if (!c) return "";
  return conditionFactor(c)
    .reasons.map((r) =>
      r.kind === "readiness"
        ? t.condition[r.color]
        : r.kind === "limited"
          ? t.condition.limited
          : t.condition.trained(r.present, r.total),
    )
    .join(" · ");
}

export function Lineup({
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
  const called = data.callups.filter((c) => c.response !== "no").map((c) => c.playerId);
  const pool = [...data.players.filter((p) => called.includes(p.id)), ...data.guests];
  const [doc, setDoc] = useState<LineupDoc>(
    () => data.lineup ?? { schema: "lineup/1", system: "1-4-3-3", slots: slotsOf("1-4-3-3").map(() => ""), bench: [] },
  );
  const toast = useToast();
  const [error, setError] = useState("");
  const slots = slotsOf(doc.system);
  const inSlots = new Set(doc.slots.filter(Boolean));
  const bench = pool.filter((p) => !inSlots.has(p.id)).map((p) => p.id);
  const name = (id: string) => {
    const p = data.players.find((x) => x.id === id) ?? data.guests.find((x) => x.id === id);
    return p ? `${p.number !== null ? `${p.number} ` : ""}${playerName(p)}` : "—";
  };
  if (!pool.length) return <p className="muted">{t.noCalled}</p>;
  return (
    <div className="stack">
      <div className="row">
        <label className="field small">
          <span>{t.system}</span>
          <Select
            disabled={!canEdit}
            value={doc.system}
            onChange={(e) => setDoc({ ...doc, system: e.target.value, slots: slotsOf(e.target.value).map(() => "") })}
          >
            {SYSTEMS.map((x) => (
              <option key={x} value={x}>
                {x}
              </option>
            ))}
          </Select>
        </label>
        {canEdit && (
          <button
            onClick={() =>
              setDoc({
                ...doc,
                slots: proposeFormation(
                  doc.system,
                  pool.map((p) => lineupPlayer(p)),
                  // Who arrives tired, unready or after few trainings weighs less for a place.
                  new Map(pool.map((p) => [p.id, conditionFactor(data.condition.get(p.id) ?? {}).factor])),
                ),
              })
            }
          >
            {t.propose}
          </button>
        )}
        <a className="button" href={`#/partite/stampa/${match.id}`}>
          {t.print}
        </a>
      </div>
      <div className="lineup-grid">
        {slots.map((slot, k) => (
          <label key={k} className="field small">
            <span>{t.slots[slot as keyof typeof t.slots] ?? slot}</span>
            <Select
              disabled={!canEdit}
              value={doc.slots[k] ?? ""}
              onChange={(e) => {
                const next = [...doc.slots];
                while (next.length < slots.length) next.push("");
                // A player is in one place only.
                for (let i = 0; i < next.length; i++) if (next[i] === e.target.value) next[i] = "";
                next[k] = e.target.value;
                setDoc({ ...doc, slots: next });
              }}
            >
              <option value="">—</option>
              {pool.map((p) => (
                <option key={p.id} value={p.id}>
                  {name(p.id)}
                </option>
              ))}
            </Select>
            {doc.slots[k] && conditionNote(data.condition.get(doc.slots[k]!)) && (
              <small className="warn-text">{conditionNote(data.condition.get(doc.slots[k]!))}</small>
            )}
          </label>
        ))}
      </div>
      <p>
        <b>{t.bench}:</b> {bench.map(name).join(", ") || "—"}
      </p>
      <label className="field small">
        <span>{t.captain}</span>
        <Select
          disabled={!canEdit}
          value={doc.captain ?? ""}
          onChange={(e) =>
            setDoc({ ...doc, ...(e.target.value ? { captain: e.target.value } : { captain: undefined }) } as LineupDoc)
          }
        >
          <option value="">—</option>
          {doc.slots.filter(Boolean).map((id) => (
            <option key={id} value={id}>
              {name(id)}
            </option>
          ))}
        </Select>
      </label>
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
                const { captain, ...rest } = doc;
                await core.saveLineup(match.id, { ...rest, bench, ...(captain ? { captain } : {}) });
                toast(t.saved, "ok");
                onSaved();
              } catch (e) {
                setError((e as Error).message);
              }
            }}
          >
            {t.saveLineup}
          </button>
        </div>
      )}
    </div>
  );
}
