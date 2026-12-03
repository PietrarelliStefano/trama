/**
 * Today's readiness of the squad (F3): traffic light with reasons, wellness and consent entered by the
 * coach. Health data: shown only to who the database lets see it, never in links, PDFs or AI requests.
 */
import { Button, DateField, ListRow, RowList, Section, Select, StatusDot, useConfirm } from "@trama/ui";
import type { Player, Team, Wellness } from "@trama/core-data";
import { playerName } from "@trama/core-data";
import { hooper, type ReadinessColor, type ReadinessReason } from "@trama/method";
import { useCallback, useEffect, useRef, useState } from "react";
import { it } from "../../it";
import { core } from "../../store";
import { today as todayIso } from "../../team/dates";
import { loadReadiness, WELLNESS_POLICY, type PlayerReadiness } from "./readiness";

const t = it.modules.train.readiness;
/** The readiness light as the suite's status dot (the colour's name is written beside it). */
const DOT: Record<ReadinessColor, "ok" | "warn" | "out" | "none"> = {
  green: "ok",
  yellow: "warn",
  red: "out",
  grey: "none",
};
const ITEMS = ["sleep", "stress", "fatigue", "soreness"] as const;

export const reasonText = (r: ReadinessReason): string => {
  switch (r.kind) {
    case "noConsent":
      return t.reasons.noConsent;
    case "noEntry":
      return t.reasons.noEntry;
    case "fewEntries":
      return t.reasons.fewEntries(r.count);
    case "hooper":
      return t.reasons.hooper(r.hooper, r.mean);
    case "item":
      return t.reasons.item(t.items[r.item], r.value);
    case "load":
      return t.reasons.load(r.ratio);
  }
};

/**
 * The consents still missing, in one dialog (plan E3) instead of a button per player: each player is ticked on its
 * own, so the coach still confirms them one by one.
 */
function ConsentsDialog({ players, onDone, onClose }: { players: Player[]; onDone: () => void; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [picked, setPicked] = useState<ReadonlySet<string>>(() => new Set(players.map((p) => p.id)));
  const [error, setError] = useState("");
  useEffect(() => ref.current?.showModal(), []);
  return (
    <dialog ref={ref} onClose={onClose} aria-labelledby="consents-title">
      <form
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            for (const p of players)
              if (picked.has(p.id)) await core.grantConsent(p.id, "wellness", "staff", WELLNESS_POLICY);
            onDone();
            ref.current?.close();
          } catch (err) {
            setError((err as Error).message);
          }
        }}
      >
        <h2 id="consents-title">{t.consentsTitle}</h2>
        <p>{t.consentsText}</p>
        <fieldset className="stack tight" aria-label={t.consentsTitle}>
          {players.map((p) => (
            <label key={p.id} className="check">
              <input
                type="checkbox"
                checked={picked.has(p.id)}
                onChange={(e) => {
                  const next = new Set(picked);
                  if (e.target.checked) next.add(p.id);
                  else next.delete(p.id);
                  setPicked(next);
                }}
              />
              {playerName(p)}
            </label>
          ))}
        </fieldset>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <div className="row end">
          <button type="button" onClick={() => ref.current?.close()}>
            {it.cancel}
          </button>
          <button type="submit" className="primary" disabled={!picked.size}>
            {t.consentsSave(picked.size)}
          </button>
        </div>
      </form>
    </dialog>
  );
}

function WellnessDialog({ row, onDone, onClose }: { row: PlayerReadiness; onDone: () => void; onClose: () => void }) {
  const [askConfirm, confirmDialog] = useConfirm();
  const ref = useRef<HTMLDialogElement>(null);
  const start: Wellness | null = row.today;
  const [day, setDay] = useState(todayIso());
  const [values, setValues] = useState<Record<(typeof ITEMS)[number], number>>({
    sleep: start?.sleep ?? 3,
    stress: start?.stress ?? 3,
    fatigue: start?.fatigue ?? 3,
    soreness: start?.soreness ?? 3,
  });
  const [note, setNote] = useState(start?.note ?? "");
  const [error, setError] = useState("");
  useEffect(() => ref.current?.showModal(), []);
  const name = playerName(row.player);
  const run = async (fn: () => Promise<unknown>) => {
    setError("");
    try {
      await fn();
      onDone();
      ref.current?.close();
    } catch (err) {
      setError((err as Error).message);
    }
  };
  return (
    <dialog ref={ref} onClose={onClose} aria-labelledby="wellness-title">
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          void run(() => core.saveWellness({ playerId: row.player.id, day, ...values, note }));
        }}
      >
        <h2 id="wellness-title">{t.wellnessTitle(name)}</h2>
        <label className="field small">
          <span>{t.day}</span>
          <DateField value={day} max={todayIso()} onChange={setDay} required />
        </label>
        <p className="muted">{t.scale}</p>
        <div className="row">
          {ITEMS.map((k) => (
            <label key={k} className="field small">
              <span>{t.items[k]}</span>
              <Select value={values[k]} onChange={(e) => setValues({ ...values, [k]: Number(e.target.value) })}>
                {[1, 2, 3, 4, 5, 6, 7].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </Select>
            </label>
          ))}
        </div>
        <label className="field">
          <span>{t.note}</span>
          <textarea maxLength={300} rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
          <small className="muted">{t.noteHint}</small>
        </label>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <div className="row spread">
          <button
            type="button"
            className="ghost danger"
            onClick={async () => {
              if (row.consent && (await askConfirm(t.confirmRevoke, { action: it.ui.revoke, danger: true })))
                void run(() => core.revokeConsent(row.consent!.id));
            }}
          >
            {t.revoke}
          </button>
          <div className="row">
            {start && (
              <button type="button" onClick={() => void run(() => core.deleteWellness(row.player.id, start.day))}>
                {t.remove}
              </button>
            )}
            <button type="button" onClick={() => ref.current?.close()}>
              {it.cancel}
            </button>
            <button type="submit" className="primary">
              {t.save}
            </button>
          </div>
        </div>
      </form>
      {confirmDialog}
    </dialog>
  );
}

export function ReadinessPanel({ team, canEdit }: { team: Team; canEdit: boolean }) {
  const [rows, setRows] = useState<PlayerReadiness[] | null>(null);
  const [error, setError] = useState("");
  const [consenting, setConsenting] = useState(false);
  const [wellnessFor, setWellnessFor] = useState<PlayerReadiness | null>(null);
  const reload = useCallback(async () => {
    try {
      setRows(await loadReadiness(team, todayIso()));
    } catch (e) {
      setError((e as Error).message);
    }
  }, [team]);
  useEffect(() => {
    void reload();
  }, [reload]);
  const missing = (rows ?? []).filter((r) => !r.consent).map((r) => r.player);
  return (
    <Section
      title={t.title}
      label={t.title}
      intro={t.intro}
      actions={
        canEdit && missing.length > 0 ? (
          <Button onClick={() => setConsenting(true)}>{t.consentsMissing(missing.length)}</Button>
        ) : undefined
      }
    >
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {rows && !rows.length && <p className="muted">{t.noPlayers}</p>}
      {rows && rows.length > 0 && (
        <RowList label={t.title}>
          {rows.map((r) => (
            <ListRow
              key={r.player.id}
              title={<span className="tu-one-line">{playerName(r.player)}</span>}
              meta={
                <span className="stack tight">
                  <span>
                    <StatusDot status={DOT[r.readiness.color]} label={t.colors[r.readiness.color]} />
                    {r.today && <span className="muted"> · {t.entered(hooper(r.today))}</span>}
                  </span>
                  {r.readiness.reasons.length > 0 && <span>{r.readiness.reasons.map(reasonText).join(" · ")}</span>}
                  {r.today?.note && <i>{r.today.note}</i>}
                  <span>{t.load7(r.load7, r.reference)}</span>
                </span>
              }
              trailing={
                canEdit &&
                r.consent && (
                  <Button size="sm" onClick={() => setWellnessFor(r)}>
                    {t.enter}
                  </Button>
                )
              }
            />
          ))}
        </RowList>
      )}
      {consenting && <ConsentsDialog players={missing} onDone={reload} onClose={() => setConsenting(false)} />}
      {wellnessFor && <WellnessDialog row={wellnessFor} onDone={reload} onClose={() => setWellnessFor(null)} />}
    </Section>
  );
}
