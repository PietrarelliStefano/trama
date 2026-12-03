/**
 * «Partite» of the player's app (docs/PIANO_GIOCATORI.md §5, SQUAD_BASE.md §1): the call-ups from 7 days ago on, with
 * yes / no / maybe and a short note for the staff until kick-off. Never the line-up or the staff's notes.
 */
import { Button, FieldRow, Notice, Section, Segmented, TextArea } from "@trama/ui";
import type { MyCallup, MyPlayer } from "@trama/core-data";
import { useCallback, useEffect, useState } from "react";
import { it } from "../it";
import { players } from "../store";

const t = it.players;
type Answer = "yes" | "no" | "maybe";
const ANSWERS = (["yes", "maybe", "no"] as const).map((v) => ({ value: v, label: t.callupAnswers[v] ?? v }));
const when = (iso: string) =>
  new Intl.DateTimeFormat("it-IT", {
    weekday: "long",
    day: "numeric",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Rome",
  }).format(new Date(iso));

function CallupCard({ player, c, onDone }: { player: MyPlayer; c: MyCallup; onDone: () => Promise<void> }) {
  const [answer, setAnswer] = useState<string>(c.response === "pending" ? "" : c.response);
  const [note, setNote] = useState(c.note ?? "");
  const [error, setError] = useState("");
  const title = c.opponent ? t.callupWith(c.opponent, c.home) : (c.title ?? t.tabs.matches);
  return (
    <article className="stack tight" aria-label={title}>
      <b>{title}</b>
      <span className="muted">
        {when(c.startsAt)}
        {c.location ? ` · ${c.location}` : ""}
      </span>
      {c.response !== "pending" && (
        <span className="muted">
          {t.callupAnswered(t.callupAnswers[c.response] ?? c.response, t.callupBy[c.source ?? "staff"] ?? "")}
        </span>
      )}
      {c.open ? (
        <form
          className="stack tight"
          onSubmit={async (e) => {
            e.preventDefault();
            setError("");
            try {
              await players.respondCallup(c.eventId, player.playerId, answer as Answer, note);
              await onDone();
            } catch (err) {
              setError((err as Error).message);
            }
          }}
        >
          <Segmented label={title} options={ANSWERS} value={answer} onChange={setAnswer} />
          <label className="stack tight">
            <span>{t.callupNote}</span>
            <TextArea value={note} maxLength={200} rows={2} onChange={(e) => setNote(e.target.value)} />
            <span className="muted">{t.callupNoteHint}</span>
          </label>
          {error && <Notice tone="error">{error}</Notice>}
          <FieldRow>
            <Button type="submit" variant="primary" disabled={!answer}>
              {t.callupSend}
            </Button>
          </FieldRow>
        </form>
      ) : (
        <p className="muted">{t.callupClosed}</p>
      )}
    </article>
  );
}

export function Matches({ player }: { player: MyPlayer }) {
  const [list, setList] = useState<MyCallup[] | undefined>(undefined);
  const [error, setError] = useState("");
  const reload = useCallback(async () => {
    try {
      setList(await players.myCallups(player.playerId));
    } catch (e) {
      setError((e as Error).message);
      setList([]);
    }
  }, [player.playerId]);
  useEffect(() => {
    void reload();
  }, [reload]);
  if (list === undefined) return <p className="muted">{it.modules.loading}</p>;
  return (
    <Section title={t.callupsTitle}>
      {error && <Notice tone="error">{error}</Notice>}
      {list.length === 0 ? (
        <p className="muted">{t.callupsNone}</p>
      ) : (
        list.map((c) => <CallupCard key={`${c.eventId}:${c.response}`} player={player} c={c} onDone={reload} />)
      )}
    </Section>
  );
}
