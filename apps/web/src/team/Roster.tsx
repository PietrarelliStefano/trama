/**
 * Rosa: the players of the team, added and edited in a dialog (only the birth year for minors). Built only
 * with @trama/ui (plan 2.0, T3): a table on wide screens, one block per player on a phone.
 */
import type { Availability, AvailabilityStatus, Foot, Player, PlayerInput, Team } from "@trama/core-data";
import { playerName, statusOn } from "@trama/core-data";
import { ALL_POSITIONS, attendanceRate, roleOf } from "@trama/lineup";
import { addDays } from "@trama/method";
import {
  Button,
  DataTable,
  Dialog,
  EmptyState,
  Field,
  FormGrid,
  Input,
  Menu,
  Notice,
  PlayerNumber,
  Section,
  Select,
  StatusDot,
  TextLink,
  useConfirm,
  type Column,
  type Status,
} from "@trama/ui";
import { useCallback, useEffect, useId, useState } from "react";
import { it } from "../it";
import { core } from "../store";
import { localParts, today } from "./dates";

const FEET: Foot[] = ["right", "left", "both"];
const POSITIONS = ALL_POSITIONS.map((x) => ({ value: x, label: x }));

/** The dot's colour for an availability status: in doubt or in the first team is limited, the rest is out. */
const dotOf = (s: AvailabilityStatus): Status => (s === "doubtful" || s === "first_team" ? "warn" : "out");

export function PlayerDialog({
  player,
  onSave,
  onClose,
}: {
  player: Player | "new";
  onSave: (input: PlayerInput) => Promise<void>;
  onClose: () => void;
}) {
  const p = player === "new" ? null : player;
  const formId = useId();
  const [lastName, setLastName] = useState(p?.lastName ?? "");
  const [firstName, setFirstName] = useState(p?.firstName ?? "");
  const [number, setNumber] = useState(p?.number?.toString() ?? "");
  const [position, setPosition] = useState(p?.positions[0] ?? "");
  const [alt, setAlt] = useState(p?.positions[1] ?? "");
  const [foot, setFoot] = useState<Foot | "">(p?.foot ?? "");
  const [birthYear, setBirthYear] = useState(p?.birthYear?.toString() ?? "");
  const [error, setError] = useState("");

  return (
    <Dialog
      open
      title={p ? it.roster.edit : it.roster.add}
      onClose={onClose}
      actions={
        <>
          <Button onClick={onClose}>{it.cancel}</Button>
          <Button type="submit" form={formId} variant="primary">
            {it.roster.save}
          </Button>
        </>
      }
    >
      <FormGrid
        id={formId}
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
            onClose();
          } catch (err) {
            setError((err as Error).message);
          }
        }}
      >
        <Field label={it.roster.lastName}>
          <Input required value={lastName} onChange={(e) => setLastName(e.target.value)} />
        </Field>
        <Field label={it.roster.firstName}>
          <Input value={firstName} onChange={(e) => setFirstName(e.target.value)} />
        </Field>
        <Field label={it.roster.number}>
          <Input inputMode="numeric" value={number} onChange={(e) => setNumber(e.target.value.replace(/\D/g, ""))} />
        </Field>
        <Field label={it.roster.position}>
          <Select placeholder="—" options={POSITIONS} value={position} onChange={(e) => setPosition(e.target.value)} />
        </Field>
        <Field label={it.roster.altPosition}>
          <Select
            placeholder="—"
            options={POSITIONS.filter((x) => x.value !== position)}
            value={alt}
            onChange={(e) => setAlt(e.target.value)}
            disabled={!position}
          />
        </Field>
        <Field label={it.roster.foot}>
          <Select
            placeholder="—"
            options={FEET.map((f) => ({ value: f, label: it.roster.feet[f] }))}
            value={foot}
            onChange={(e) => setFoot(e.target.value as Foot | "")}
          />
        </Field>
        <Field label={it.roster.birthYear} hint={it.roster.birthYearHint}>
          <Input
            inputMode="numeric"
            maxLength={4}
            value={birthYear}
            onChange={(e) => setBirthYear(e.target.value.replace(/\D/g, ""))}
          />
        </Field>
        {error && <Notice tone="error">{error}</Notice>}
      </FormGrid>
    </Dialog>
  );
}

interface Row {
  player: Player;
  status: AvailabilityStatus | null;
  /** Attendance over the trainings with attendance taken (TrainMind's «Presenze»), or null. */
  attendance: { pct: number; present: number; total: number } | null;
}

type RoleFilter = "all" | "GK" | "DEF" | "MID" | "FWD";
/** Statuses set from the table (TrainMind's direct select): from today, until the coach says otherwise. */
const QUICK: AvailabilityStatus[] = ["injured", "ill", "doubtful", "absent", "first_team"];

export function Roster({ team }: { team: Team }) {
  const [askConfirm, confirmDialog] = useConfirm();
  const [players, setPlayers] = useState<Player[] | null>(null);
  const [editing, setEditing] = useState<Player | "new" | null>(null);
  const [error, setError] = useState("");
  const [availability, setAvailability] = useState<Availability[]>([]);
  const [matchDays, setMatchDays] = useState<string[]>([]);
  const [trainingDays, setTrainingDays] = useState<string[]>([]);
  const [sessions, setSessions] = useState<{ done: boolean; present: string[] | null }[]>([]);
  const [roleFilter, setRoleFilter] = useState<RoleFilter>("all");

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
          // Training days: an «Assente» without end holds for its training only, as in Train (one rule for both).
          setTrainingDays(events.filter((e) => e.kind === "training").map((e) => localParts(e.startsAt).date));
          // Attendance % over the trainings already held whose attendance was taken (TrainMind).
          const held = events.filter((e) => e.kind === "training" && e.startsAt <= new Date().toISOString());
          const att = await core.listAttendanceFor(held.map((e) => e.id)).catch(() => []);
          setSessions(
            held.map((e) => {
              const of = att.filter((a) => a.eventId === e.id);
              return {
                done: of.length > 0,
                present: of.length
                  ? of.filter((a) => a.status === "present" || a.status === "late").map((a) => a.playerId)
                  : null,
              };
            }),
          );
        })
        .catch((e: Error) => setError(e.message)),
    [team.id],
  );
  useEffect(() => {
    void reload();
  }, [reload]);

  const remove = async (p: Player) => {
    if (!(await askConfirm(it.roster.confirmRemove(playerName(p)), { action: it.ui.takeOff, danger: true }))) return;
    try {
      await core.deletePlayer(p.id);
      await reload();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const all: Row[] = (players ?? []).map((player) => ({
    player,
    status: statusOn(
      availability.filter((a) => a.playerId === player.id),
      today(),
      matchDays,
      trainingDays,
    ),
    attendance: attendanceRate(sessions, player.id),
  }));
  const rows = all.filter((r) => roleFilter === "all" || roleOf(r.player.positions) === roleFilter);
  const out = all.filter((r) => r.status && r.status !== "doubtful").length;
  const injured = all.filter((r) => r.status === "injured").length;
  /** TrainMind's status select in the table: a new status from today, or back available (the open one ends). */
  const setStatus = async (player: Player, value: string) => {
    setError("");
    try {
      const now = today();
      if (value === "available") {
        for (const a of availability.filter(
          (x) =>
            x.playerId === player.id && x.fromDate <= now && (!x.toDate || x.toDate >= now) && x.status !== "suspended",
        ))
          await (a.fromDate >= now ? core.deleteAvailability(a.id) : core.endAvailability(a.id, addDays(now, -1)));
      } else
        await core.addAvailability({
          playerId: player.id,
          status: value as AvailabilityStatus,
          fromDate: now,
          toDate: null,
          matches: null,
          note: null,
        });
      await reload();
    } catch (e) {
      setError((e as Error).message);
    }
  };
  const columns: Column<Row>[] = [
    {
      key: "number",
      header: it.roster.number,
      numeric: true,
      cell: ({ player }) => <PlayerNumber number={player.number} />,
    },
    {
      key: "name",
      header: it.roster.lastName,
      primary: true,
      cell: ({ player }) => <TextLink href={`#/squadra/giocatore/${player.id}`}>{playerName(player)}</TextLink>,
    },
    {
      key: "position",
      header: it.roster.position,
      cell: ({ player }) => {
        const role = roleOf(player.positions);
        return player.positions.join(" / ") || (role ? it.roster.roles[role] : "");
      },
    },
    { key: "foot", header: it.roster.foot, cell: ({ player }) => (player.foot ? it.roster.feet[player.foot] : "") },
    { key: "year", header: it.roster.birthYear, numeric: true, cell: ({ player }) => player.birthYear ?? "" },
    {
      key: "today",
      header: it.roster.today,
      summary: true,
      cell: ({ player, status }) =>
        status === "suspended" ? (
          <StatusDot status={dotOf(status)} label={it.team.player.statuses[status]} />
        ) : (
          <span className="row tight">
            <Select
              aria-label={it.roster.statusOf(playerName(player))}
              value={status ?? "available"}
              onChange={(e) => void setStatus(player, e.target.value)}
            >
              <option value="available">{it.team.player.available}</option>
              {QUICK.map((q) => (
                <option key={q} value={q}>
                  {it.team.player.statuses[q]}
                </option>
              ))}
            </Select>
          </span>
        ),
    },
    {
      key: "attendance",
      header: it.roster.attendance,
      numeric: true,
      cell: ({ attendance }) =>
        attendance ? (
          <span title={it.roster.attendanceOf(attendance.present, attendance.total)}>{attendance.pct}%</span>
        ) : (
          "—"
        ),
    },
    {
      key: "actions",
      header: "",
      actions: true,
      cell: ({ player }) => (
        // One menu per row instead of two buttons repeated on every line (I7, anti-template N8).
        <Menu
          size="sm"
          label={it.roster.moreOf(playerName(player))}
          items={[
            { label: it.roster.editShort, onSelect: () => setEditing(player) },
            { label: it.roster.remove, danger: true, onSelect: () => void remove(player) },
          ]}
        />
      ),
    },
  ];

  return (
    <Section
      title={players ? it.roster.count(players.length) : it.loading}
      intro={players ? it.roster.availableCount(all.length - out, all.length, injured) : undefined}
      actions={
        <Button variant="primary" onClick={() => setEditing("new")}>
          {it.roster.add}
        </Button>
      }
    >
      {error && <Notice tone="error">{error}</Notice>}
      {players && players.length > 0 && (
        <Field label={it.roster.filter}>
          <Select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value as RoleFilter)}
            options={[
              { value: "all", label: it.roster.allRoles },
              ...(["GK", "DEF", "MID", "FWD"] as const).map((r) => ({ value: r, label: it.roster.rolesPlural[r] })),
            ]}
          />
        </Field>
      )}
      {players && (
        <DataTable
          label={it.nav.squad.roster}
          rows={rows}
          rowKey={(r) => r.player.id}
          columns={columns}
          details={(r) => playerName(r.player)}
          empty={<EmptyState title={it.roster.empty} />}
        />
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
    </Section>
  );
}
