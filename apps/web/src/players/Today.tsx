/**
 * «Oggi» of the player's app (docs/PIANO_GIOCATORI.md §4.4, TRAIN_STAGIONE_E_GIOCATORI.md §2 F3): the morning
 * questionnaire (four answers 1–7, no free text, under 20 seconds), the RPE of the events whose window is open, the
 * reminders. Past values are never shown: `my_day` says only whether today's questionnaire is done.
 */
import { Button, FieldRow, Notice, Section, Segmented } from "@trama/ui";
import type { MyDay, MyPlayer, WellnessAnswers } from "@trama/core-data";
import { useCallback, useEffect, useState } from "react";
import { it } from "../it";
import { players } from "../store";
import { disablePush, enablePush, pushState, type PushState } from "./push";

const t = it.players;
const ITEMS = ["sleep", "stress", "fatigue", "soreness"] as const;
const SEVEN = [1, 2, 3, 4, 5, 6, 7].map((n) => ({ value: String(n), label: String(n) }));
const TEN = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => ({ value: String(n), label: String(n) }));
const when = (iso: string) =>
  new Intl.DateTimeFormat("it-IT", {
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Rome",
  }).format(new Date(iso));

function Wellness({ player, day, onDone }: { player: MyPlayer; day: MyDay; onDone: () => Promise<void> }) {
  const [answers, setAnswers] = useState<Partial<Record<(typeof ITEMS)[number], string>>>({});
  const [error, setError] = useState("");
  if (!day.wellnessConsent) return <Notice>{t.wellnessNoConsent}</Notice>;
  if (day.wellnessDone) return <Notice>{t.wellnessDone}</Notice>;
  return (
    <form
      className="stack"
      onSubmit={async (e) => {
        e.preventDefault();
        setError("");
        if (ITEMS.some((k) => !answers[k])) return setError(t.wellnessMissing);
        try {
          const a = Object.fromEntries(ITEMS.map((k) => [k, Number(answers[k])])) as unknown as WellnessAnswers;
          await players.submitWellness(player.playerId, day.day, a);
          await onDone();
        } catch (err) {
          setError((err as Error).message);
        }
      }}
    >
      <p className="muted">{t.wellnessScale}</p>
      {ITEMS.map((k) => (
        <div key={k} className="stack tight">
          <b>{t.wellnessItems[k]}</b>
          <Segmented
            label={t.wellnessItems[k]}
            options={SEVEN}
            value={answers[k] ?? ""}
            onChange={(v) => setAnswers((a) => ({ ...a, [k]: v }))}
          />
        </div>
      ))}
      {error && <Notice tone="error">{error}</Notice>}
      <FieldRow>
        <Button type="submit" variant="primary">
          {t.wellnessSend}
        </Button>
      </FieldRow>
    </form>
  );
}

function Rpe({ player, day, onDone }: { player: MyPlayer; day: MyDay; onDone: () => Promise<void> }) {
  const [values, setValues] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const open = day.events.filter((e) => e.rpeOpen || e.rpeSource === "player");
  if (!open.length) return <p className="muted">{t.rpeNone}</p>;
  return (
    <div className="stack">
      {error && <Notice tone="error">{error}</Notice>}
      {open.map((e) => (
        <article key={e.id} className="stack tight" aria-label={e.title ?? t.eventKinds[e.kind]}>
          <b>{t.rpeOf(e.title ?? t.eventKinds[e.kind] ?? "", when(e.startsAt))}</b>
          {e.rpeSource === "player" && e.rpe != null && <span className="muted">{t.rpeSent(e.rpe)}</span>}
          {e.rpeOpen && (
            <>
              <Segmented
                label={t.rpeTitle}
                options={TEN}
                value={values[e.id] ?? (e.rpeSource === "player" && e.rpe != null ? String(e.rpe) : "")}
                onChange={(v) => setValues((s) => ({ ...s, [e.id]: v }))}
              />
              <FieldRow>
                <Button
                  disabled={!values[e.id]}
                  onClick={async () => {
                    setError("");
                    try {
                      await players.submitRpe(e.id, player.playerId, Number(values[e.id]));
                      await onDone();
                    } catch (err) {
                      setError((err as Error).message);
                    }
                  }}
                >
                  {t.rpeSend}
                </Button>
              </FieldRow>
            </>
          )}
        </article>
      ))}
    </div>
  );
}

function Reminders() {
  const [state, setState] = useState<PushState | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    void pushState().then(setState, () => setState("unavailable"));
  }, []);
  if (!state) return null;
  const run = (fn: () => Promise<PushState>) => async () => {
    setError("");
    try {
      setState(await fn());
    } catch (e) {
      setError((e as Error).message);
    }
  };
  return (
    <Section title={t.pushTitle} intro={t.pushIntro}>
      {error && <Notice tone="error">{error}</Notice>}
      {state === "install" && <p className="muted">{t.pushInstall}</p>}
      {state === "unavailable" && <p className="muted">{t.pushUnavailable}</p>}
      {state === "denied" && <p className="muted">{t.pushDenied}</p>}
      {state === "on" && (
        <>
          <p>{t.pushOn}</p>
          <Button variant="quiet" onClick={run(disablePush)}>
            {t.pushDisable}
          </Button>
        </>
      )}
      {state === "off" && (
        <Button variant="primary" onClick={run(enablePush)}>
          {t.pushEnable}
        </Button>
      )}
    </Section>
  );
}

export function Today({ player }: { player: MyPlayer }) {
  const [day, setDay] = useState<MyDay | null | undefined>(undefined);
  const [error, setError] = useState("");
  const reload = useCallback(async () => {
    try {
      setDay(await players.myDay(player.playerId));
    } catch (e) {
      setError((e as Error).message);
      setDay(null);
    }
  }, [player.playerId]);
  useEffect(() => {
    void reload();
  }, [reload]);
  if (day === undefined) return <p className="muted">{it.modules.loading}</p>;
  return (
    <>
      {error && <Notice tone="error">{error}</Notice>}
      {day && (
        <>
          <Section title={t.wellnessTitle} intro={t.wellnessIntro}>
            <Wellness player={player} day={day} onDone={reload} />
          </Section>
          <Section title={t.rpeTitle} intro={t.rpeIntro}>
            <Rpe player={player} day={day} onDone={reload} />
          </Section>
        </>
      )}
      <Reminders />
    </>
  );
}
