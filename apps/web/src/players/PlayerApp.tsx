/**
 * The player's app (docs/PIANO_GIOCATORI.md §3.3, TRAIN_STAGIONE_E_GIOCATORI.md §6): a phone view for players and
 * guardians, at `#/io`. «Oggi», «Sedute», «Partite» fill up in G2–G4; «Privacy» gives and revokes consents with the text
 * of the notice draft (docs/INFORMATIVA_BOZZA.md). Everything comes from `my_players()`: only the linked players.
 */
import { Button, Notice, PageHeader, Section, Select, Tabs } from "@trama/ui";
import type { ConsentKind, MyPlayer } from "@trama/core-data";
import { useCallback, useEffect, useState } from "react";
import { it } from "../it";
import { useSession } from "../session";
import { players } from "../store";
import { disablePush } from "./push";
import { Matches } from "./Matches";
import { Sessions } from "./Sessions";
import { Today } from "./Today";

const t = it.players;
type Tab = "today" | "sessions" | "matches" | "privacy";
const KINDS: ConsentKind[] = ["wellness", "video"];
const PICK = "trama.player";
const dmy = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
const nameOf = (p: MyPlayer) => [p.firstName, p.lastName].filter(Boolean).join(" ");

function Privacy({ player, onChange }: { player: MyPlayer; onChange: () => Promise<void> }) {
  const [error, setError] = useState("");
  const guardian = player.role === "guardian";
  const mayAct = guardian || player.adult;
  const act = (fn: () => Promise<unknown>) => async () => {
    setError("");
    try {
      await fn();
      await onChange();
    } catch (e) {
      setError((e as Error).message);
    }
  };
  return (
    <Section title={t.tabs.privacy} intro={t.privacyIntro}>
      <Notice tone="warn">{t.draft}</Notice>
      {error && <Notice tone="error">{error}</Notice>}
      {!mayAct && <p className="muted">{t.minorNote}</p>}
      {KINDS.map((kind) => {
        const active = player.consents.find((c) => c.kind === kind);
        return (
          <article key={kind} className="stack" aria-label={t.kinds[kind]}>
            <h3>{t.kinds[kind]}</h3>
            <p>{t.consentText[kind](player.teamName, guardian, player.firstName ?? player.lastName)}</p>
            {active ? (
              <p className="muted">
                {t.given(dmy(active.grantedAt))} · {t.grantedAs[active.grantedAs]}
              </p>
            ) : null}
            {mayAct &&
              (active ? (
                <Button variant="quiet" onClick={act(() => players.revokeConsent(player.playerId, kind))}>
                  {t.revoke}
                </Button>
              ) : (
                <Button
                  variant="primary"
                  onClick={act(() => players.grantConsent(player.playerId, kind, player.policyVersion))}
                >
                  {t.give}
                </Button>
              ))}
          </article>
        );
      })}
      <p className="muted">{t.version(player.policyVersion)}</p>
    </Section>
  );
}

export function PlayerApp() {
  const { signOut } = useSession();
  const [list, setList] = useState<MyPlayer[] | null>(null);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<Tab>("today");
  const [chosen, setChosen] = useState<string | null>(() => {
    try {
      return localStorage.getItem(PICK);
    } catch {
      return null;
    }
  });
  const reload = useCallback(async () => {
    try {
      setList(await players.myPlayers());
    } catch (e) {
      setError((e as Error).message);
      setList([]);
    }
  }, []);
  useEffect(() => {
    void reload();
  }, [reload]);
  if (list === null) return <Notice>{it.modules.loading}</Notice>;
  const player = list.find((p) => p.playerId === chosen) ?? list[0] ?? null;
  return (
    <main className="stack pad">
      <PageHeader
        eyebrow={player?.teamName}
        title={player ? nameOf(player) : t.appTitle}
        actions={
          <Button
            variant="quiet"
            onClick={() =>
              void disablePush()
                .catch(() => undefined)
                .then(signOut)
            }
          >
            {t.signOut}
          </Button>
        }
      />
      {error && <Notice tone="error">{error}</Notice>}
      {!player && <p>{t.none}</p>}
      {list.length > 1 && player && (
        <label className="field">
          <span>{t.choose}</span>
          <Select
            value={player.playerId}
            onChange={(e) => {
              setChosen(e.target.value);
              try {
                localStorage.setItem(PICK, e.target.value);
              } catch {
                // The choice lasts until the page closes.
              }
            }}
          >
            {list.map((p) => (
              <option key={p.playerId} value={p.playerId}>
                {nameOf(p)} · {p.teamName}
              </option>
            ))}
          </Select>
        </label>
      )}
      {player && (
        <>
          <Tabs
            label={t.appTitle}
            value={tab}
            onChange={setTab}
            tabs={(Object.keys(t.tabs) as Tab[]).map((v) => ({ value: v, label: t.tabs[v] }))}
          />
          {tab === "privacy" ? (
            <Privacy player={player} onChange={reload} />
          ) : tab === "today" ? (
            <Today key={player.playerId} player={player} />
          ) : tab === "sessions" ? (
            <Sessions key={player.playerId} player={player} />
          ) : (
            <Matches key={player.playerId} player={player} />
          )}
        </>
      )}
    </main>
  );
}
