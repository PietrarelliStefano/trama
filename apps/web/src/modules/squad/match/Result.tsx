/**
 * Step 4: score, minutes, goals and cards of the players in the line-up (plan 2.0, T8). Starters first,
 * then the bench; «Minuti ai titolari» fills the starters in one go, so 16 players take less than a minute.
 */
import type { CalendarEvent, Player } from "@trama/core-data";
import { playerName } from "@trama/core-data";
import {
  Button,
  ButtonLink,
  DataTable,
  Field,
  FieldRow,
  Input,
  Notice,
  NumberStepper,
  Select,
  useToast,
  type Column,
} from "@trama/ui";
import { useState } from "react";
import { it } from "../../../it";
import { core } from "../../../store";
import { type MatchData } from "./data";

const t = it.modules.squad;

interface Row {
  minutes: string;
  goals: number;
  assists: number;
  yellow: number;
  red: boolean;
}

/** Who goes in the result: the line-up (starters, then bench), plus anyone who already has minutes. */
export function resultPlayers(data: MatchData): { player: Player; starter: boolean }[] {
  const byId = new Map(data.players.map((p) => [p.id, p]));
  const starters = data.lineup?.slots.filter(Boolean) ?? [];
  const ids = [...starters, ...(data.lineup?.bench ?? [])];
  for (const a of data.attendance) if (a.minutes && !ids.includes(a.playerId)) ids.push(a.playerId);
  return ids.map((id) => ({ player: byId.get(id)!, starter: starters.includes(id) })).filter((x) => x.player); // guests of the match have no minutes or figures (they are not in the roster)
}

export function Result({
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
  const list = resultPlayers(data);
  const [gf, setGf] = useState<number | null>(match.match?.goalsFor ?? null);
  const [ga, setGa] = useState<number | null>(match.match?.goalsAgainst ?? null);
  const [full, setFull] = useState<number | null>(90);
  const [rows, setRows] = useState(
    () =>
      new Map<string, Row>(
        list.map(({ player: p }) => {
          const f = data.figures.find((x) => x.playerId === p.id);
          const a = data.attendance.find((x) => x.playerId === p.id);
          return [
            p.id,
            {
              minutes: a?.minutes?.toString() ?? "",
              goals: f?.goals ?? 0,
              assists: f?.assists ?? 0,
              yellow: f?.yellow ?? 0,
              red: f?.red ?? false,
            },
          ];
        }),
      ),
  );
  const toast = useToast();
  const [error, setError] = useState("");
  const set = (id: string, patch: Partial<Row>) => setRows(new Map(rows).set(id, { ...rows.get(id)!, ...patch }));
  const num = (v: string) => (v.trim() === "" ? null : Math.max(0, Math.min(600, Number(v.replace(/\D/g, "")) || 0)));

  const save = async () => {
    setError("");
    try {
      const info = { ...(match.match ?? {}) };
      if (gf !== null && ga !== null) Object.assign(info, { goalsFor: gf, goalsAgainst: ga });
      await core.updateEvent(match.id, {
        kind: match.kind,
        startsAt: match.startsAt,
        durationMin: match.durationMin,
        title: match.title,
        location: match.location,
        match: info,
      });
      if (list.length) {
        // Minutes on attendance (they enter Train's load); the RPE already given is kept.
        await core.setAttendance(
          match.id,
          list
            .filter(
              ({ player: p }) => rows.get(p.id)!.minutes !== "" || data.attendance.some((a) => a.playerId === p.id),
            )
            .map(({ player: p }) => {
              const a = data.attendance.find((x) => x.playerId === p.id);
              const minutes = num(rows.get(p.id)!.minutes);
              return {
                playerId: p.id,
                status: minutes ? "present" : (a?.status ?? "absent"),
                rpe: a?.rpe ?? null,
                minutes,
              };
            }),
        );
        await core.setMatchPlayers(
          match.id,
          list.map(({ player: p }) => {
            const r = rows.get(p.id)!;
            return { playerId: p.id, goals: r.goals, assists: r.assists, yellow: r.yellow, red: r.red };
          }),
        );
      }
      toast(t.saved, "ok");
      onSaved();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const columns: Column<{ player: Player; starter: boolean }>[] = [
    {
      key: "player",
      header: t.player,
      primary: true,
      cell: ({ player, starter }) => (
        <span>
          {playerName(player)} <small className="muted">{starter ? t.startedShort : t.subShort}</small>
        </span>
      ),
    },
    {
      key: "minutes",
      header: t.minutes,
      numeric: true,
      cell: ({ player: p }) => (
        <Input
          aria-label={t.minutesOf(playerName(p))}
          className="result-minutes"
          inputMode="numeric"
          disabled={!canEdit}
          value={rows.get(p.id)!.minutes}
          onChange={(e) => set(p.id, { minutes: e.target.value.replace(/\D/g, "") })}
        />
      ),
    },
    {
      key: "goals",
      header: t.goals,
      cell: ({ player: p }) => (
        <NumberStepper
          label={t.goalsOf(playerName(p))}
          max={20}
          disabled={!canEdit}
          value={rows.get(p.id)!.goals}
          onChange={(v) => set(p.id, { goals: v ?? 0 })}
        />
      ),
    },
    {
      key: "assists",
      header: t.assists,
      cell: ({ player: p }) => (
        <NumberStepper
          label={t.assistsOf(playerName(p))}
          max={20}
          disabled={!canEdit}
          value={rows.get(p.id)!.assists}
          onChange={(v) => set(p.id, { assists: v ?? 0 })}
        />
      ),
    },
    {
      key: "yellow",
      header: t.yellow,
      numeric: true,
      cell: ({ player: p }) => (
        <Select
          aria-label={t.yellowOf(playerName(p))}
          disabled={!canEdit}
          value={String(rows.get(p.id)!.yellow)}
          onChange={(e) => set(p.id, { yellow: Number(e.target.value) })}
          options={["0", "1", "2"].map((x) => ({ value: x, label: x }))}
        />
      ),
    },
    {
      key: "red",
      header: t.red,
      numeric: true,
      cell: ({ player: p }) => (
        <input
          type="checkbox"
          aria-label={t.redOf(playerName(p))}
          disabled={!canEdit}
          checked={rows.get(p.id)!.red}
          onChange={(e) => set(p.id, { red: e.target.checked })}
        />
      ),
    },
  ];

  return (
    <div className="stack">
      <FieldRow>
        <Field label={t.goalsFor}>
          <NumberStepper label={t.goalsFor} max={99} disabled={!canEdit} value={gf} onChange={setGf} />
        </Field>
        <Field label={t.goalsAgainst}>
          <NumberStepper label={t.goalsAgainst} max={99} disabled={!canEdit} value={ga} onChange={setGa} />
        </Field>
      </FieldRow>
      {!list.length ? (
        <Notice>{t.resultNeedsLineup}</Notice>
      ) : (
        <>
          {canEdit && (
            <FieldRow>
              <Field label={t.matchLength}>
                <NumberStepper label={t.matchLength} min={10} max={130} step={5} value={full} onChange={setFull} />
              </Field>
              <Button
                onClick={() => {
                  const next = new Map(rows);
                  for (const { player, starter } of list)
                    if (starter && full) next.set(player.id, { ...next.get(player.id)!, minutes: String(full) });
                  setRows(next);
                }}
              >
                {t.fillStarters}
              </Button>
            </FieldRow>
          )}
          <DataTable label={t.resultTable} rows={list} rowKey={(x) => x.player.id} columns={columns} />
        </>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <div className="row end">
        {canEdit && (
          <Button variant="primary" onClick={() => void save()}>
            {t.saveResult}
          </Button>
        )}
        <ButtonLink href={`#/partite/report/${match.id}`}>{t.openReport}</ButtonLink>
      </div>
    </div>
  );
}
