/** Page of a player's or guardian's invitation (docs/PIANO_GIOCATORI.md §3.3): who invites, for whom, then joins. */
import { Button, FieldRow, Notice, Section } from "@trama/ui";
import type { PlayerInviteInfo } from "@trama/core-data";
import { useEffect, useState } from "react";
import { it } from "../it";
import { players } from "../store";

const t = it.players;

export function AcceptPlayerInvite({ slug, onDone }: { slug: string; onDone: (accepted: boolean) => void }) {
  const [info, setInfo] = useState<PlayerInviteInfo | null | undefined>(undefined);
  const [error, setError] = useState("");
  useEffect(() => {
    void players.inviteInfo(slug).then(setInfo, () => setInfo(null));
  }, [slug]);
  if (info === undefined) return <Notice>{it.modules.loading}</Notice>;
  return (
    <Section title={t.acceptTitle}>
      {info ? (
        <>
          <p>{t.acceptText(info.team, info.player, info.role)}</p>
          {error && <Notice tone="error">{error}</Notice>}
          <FieldRow>
            <Button
              variant="primary"
              onClick={async () => {
                try {
                  await players.acceptInvite(slug);
                  onDone(true);
                } catch (e) {
                  setError((e as Error).message);
                }
              }}
            >
              {t.accept}
            </Button>
            <Button variant="quiet" onClick={() => onDone(false)}>
              {it.cancel}
            </Button>
          </FieldRow>
        </>
      ) : (
        <>
          <p>{t.gone}</p>
          <Button onClick={() => onDone(false)}>{t.toApp}</Button>
        </>
      )}
    </Section>
  );
}
