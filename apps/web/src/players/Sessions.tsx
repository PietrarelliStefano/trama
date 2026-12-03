/**
 * «Sedute» of the player's app (docs/PIANO_GIOCATORI.md §6): the sessions of the last 60 days and the next 7, with the
 * clips of the player's group or why they are not available.
 */
import { Notice, Section } from "@trama/ui";
import type { MyPlayer, MySessions } from "@trama/core-data";
import { useEffect, useState } from "react";
import { it } from "../it";
import { players } from "../store";
import { ClipPlayer } from "./ClipPlayer";

const t = it.players;
const when = (iso: string) =>
  new Intl.DateTimeFormat("it-IT", {
    weekday: "long",
    day: "numeric",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Rome",
  }).format(new Date(iso));

export function Sessions({ player }: { player: MyPlayer }) {
  const [data, setData] = useState<MySessions | undefined>(undefined);
  const [error, setError] = useState("");
  useEffect(() => {
    void players.mySessionClips(player.playerId).then(setData, (e: Error) => {
      setError(e.message);
      setData({ reason: null, sessions: [] });
    });
  }, [player.playerId]);
  if (data === undefined) return <p className="muted">{it.modules.loading}</p>;
  const why =
    data.reason === "release"
      ? t.sessionsVideoRelease
      : data.reason === "consent"
        ? t.sessionsVideoConsent
        : data.reason === "off"
          ? t.sessionsVideoOff
          : null;
  return (
    <Section title={t.sessionsTitle}>
      {error && <Notice tone="error">{error}</Notice>}
      {data.sessions.length === 0 && <p className="muted">{t.sessionsNone}</p>}
      {data.sessions.map((s) => (
        <article key={s.eventId} className="stack tight" aria-label={s.title ?? t.eventKinds.training}>
          <b>{s.title ?? t.eventKinds.training}</b>
          <span className="muted">
            {when(s.startsAt)}
            {s.location ? ` · ${s.location}` : ""}
          </span>
          {why ? (
            <p className="muted small">{why}</p>
          ) : s.clips.length === 0 ? (
            <p className="muted small">{t.sessionsNoClips}</p>
          ) : (
            s.clips.map((c) => <ClipPlayer key={c.id} title={c.title} path={c.path} />)
          )}
        </article>
      ))}
    </Section>
  );
}
