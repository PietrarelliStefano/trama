/**
 * Rosa: the players of the team, added and edited in a dialog (only the birth year for minors). Built only
 * with @trama/ui (plan 2.0, T3): a table on wide screens, one block per player on a phone.
 */
import type { Availability, AvailabilityStatus, Foot, Player, PlayerInput, Team } from "@trama/core-data";
import { playerName, statusOn } from "@trama/core-data";
import { ALL_POSITIONS, roleOf } from "@trama/lineup";
import {
  Button,
  ButtonLink,
  DataTable,
  Dialog,
  EmptyState,
  Field,
  FormGrid,
  IconButton,
  Input,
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
import { X } from "lucide-react";
import { useCallback, useEffect, useId, useState } from "react";
import { it } from "../it";
import { core } from "../store";
import { today } from "./dates";

const FEET: Foot[] = ["right", "left", "both"];
const POSITIONS = ALL_POSITIONS.map((x) => ({ value: x, label: x }));

/** The dot's colour for an availability status: in doubt is limited, the rest is out. */
const dotOf = (s: AvailabilityStatus): Status => (s === "doubtful" ? "warn" : "out");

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

  const remove = async (p: Player) => {
    if (!(await askConfirm(it.roster.confirmRemove(playerName(p)), { action: it.ui.takeOff, danger: true }))) return;
    try {
      await core.deletePlayer(p.id);
      await reload();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const rows: Row[] = (players ?? []).map((player) => ({
    player,
    status: statusOn(
      availability.filter((a) => a.playerId === player.id),
      today(),
      matchDays,
    ),
  }));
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
      cell: ({ status }) =>
        status ? (
          <StatusDot status={dotOf(status)} label={it.team.player.statuses[status]} />
        ) : (
          <StatusDot status="ok" label={it.team.player.available} />
        ),
    },
    {
      key: "actions",
      header: "",
      actions: true,
      cell: ({ player }) => (
        <>
          <Button size="sm" onClick={() => setEditing(player)}>
            {it.roster.editShort}
          </Button>
          <ButtonLink size="sm" href={`#/squadra/giocatore/${player.id}`}>
            {it.roster.statusShort}
          </ButtonLink>
          <IconButton
            size="sm"
            icon={X}
            label={`${it.roster.remove}: ${playerName(player)}`}
            onClick={() => void remove(player)}
          />
        </>
      ),
    },
  ];

  return (
    <Section
      title={players ? it.roster.count(players.length) : it.loading}
      actions={
        <Button variant="primary" onClick={() => setEditing("new")}>
          {it.roster.add}
        </Button>
      }
    >
      {error && <Notice tone="error">{error}</Notice>}
      {players && (
        <DataTable
          label={it.nav.squad.roster}
          rows={rows}
          rowKey={(r) => r.player.id}
          columns={columns}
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
