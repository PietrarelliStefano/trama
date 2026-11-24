/**
 * A shared link of Trama Train (F5), readable without an account: the session for the players (time,
 * place, focus, exercises and drawings of their group) or the week for the sporting director (sessions,
 * attendance as counts, team RPE and load). Never staff notes, names or wellness.
 */
import type { SharedSession, SharedWeek } from "@trama/core-data";
import { DataTable } from "@trama/ui";
import type { Exercise } from "@trama/method";
import { useEffect, useMemo, useState } from "react";
import { it } from "../../it";
import { core } from "../../store";
import { dayLabel, localParts } from "../../team/dates";
import { boardSvg, exerciseBoard } from "./exercises";

const t = it.modules.train.share;
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

function SessionView({ s }: { s: SharedSession }) {
  const svgs = useMemo(
    () =>
      s.groups.map((g) =>
        g.items.map((i) => {
          const b = exerciseBoard(i as unknown as Exercise);
          return b ? boardSvg(b, String(i.name ?? "")) : null;
        }),
      ),
    [s],
  );
  return (
    <>
      <header className="print-head">
        <div>
          <h1>{s.title ?? t.session}</h1>
          <p>
            {s.team} · {dayLabel(s.startsAt)} · {localParts(s.startsAt).time}
            {s.location ? ` · ${s.location}` : ""}
          </p>
        </div>
        {s.md && <span className="md-chip">{s.md}</span>}
      </header>
      {s.focus && (
        <p>
          <b>{t.focus}:</b> {s.focus}
        </p>
      )}
      {s.groups.map((g, gi) => (
        <section key={gi} className="print-group">
          {s.groups.length > 1 && <h2 className="print-group-head">{g.name}</h2>}
          {g.items.map((i, k) => (
            <article key={k} className={`print-exercise${svgs[gi]![k] ? "" : " text-only"}`}>
              {svgs[gi]![k] && <div className="print-drawing" dangerouslySetInnerHTML={{ __html: svgs[gi]![k]! }} />}
              <div className="stack tight">
                <h2>
                  {k + 1}. {String(i.name ?? "")}
                </h2>
                <p className="muted">
                  {Number(i.minutes ?? 0)}′{i.space ? ` · ${String(i.space)}` : ""}
                  {i.players ? ` · ${String(i.players)}` : ""}
                </p>
                {i.description ? <p>{String(i.description)}</p> : null}
                {i.coaching ? (
                  <p>
                    <b>{t.coaching}:</b> {String(i.coaching)}
                  </p>
                ) : null}
              </div>
            </article>
          ))}
        </section>
      ))}
    </>
  );
}

function WeekView({ w }: { w: SharedWeek }) {
  const trainings = w.events.filter((e) => e.kind === "training");
  const real = w.events.reduce((a, e) => a + (mean(e.rpes) ?? 0) * (e.durationMin ?? 0), 0);
  const planned = trainings.reduce((a, e) => a + (e.plannedRpe ?? 0) * (e.durationMin ?? 0), 0);
  const principles = [
    ...new Set(trainings.flatMap((e) => e.exercises.map((x) => x.principle).filter(Boolean))),
  ] as string[];
  return (
    <>
      <header className="print-head">
        <div>
          <h1>{t.weekTitle(w.team)}</h1>
          <p>{t.weekOf(dayLabel(`${w.monday}T12:00:00`))}</p>
        </div>
      </header>
      <DataTable
        label={t.weekTitle(w.team)}
        rows={w.events.map((e, k) => ({ e, k }))}
        rowKey={({ k }) => String(k)}
        columns={[
          {
            key: "day",
            header: t.day,
            cell: ({ e }) => `${dayLabel(e.startsAt)} ${localParts(e.startsAt).time}`,
          },
          {
            key: "what",
            header: t.what,
            primary: true,
            cell: ({ e }) =>
              e.kind === "match" ? (
                <b>
                  {t.match}
                  {e.opponent ? ` · ${e.opponent}` : ""}
                  {e.goalsFor !== null && e.goalsAgainst !== null ? ` · ${e.goalsFor}–${e.goalsAgainst}` : ""}
                </b>
              ) : (
                <>
                  <b>{e.title ?? t.session}</b>
                  {e.md && <span className="md-chip">{e.md}</span>}
                  {e.exercises.length > 0 && (
                    <span className="muted small"> · {e.exercises.map((x) => x.name).join(", ")}</span>
                  )}
                </>
              ),
          },
          {
            key: "attendance",
            header: t.attendance,
            cell: ({ e }) => (e.taken ? t.present(e.present, e.taken) : "—"),
          },
          { key: "rpe", header: t.rpe, numeric: true, cell: ({ e }) => mean(e.rpes)?.toFixed(1) ?? "—" },
        ]}
      />
      <p>
        <b>{t.load}:</b> {t.loads(Math.round(planned), Math.round(real))}
      </p>
      {principles.length > 0 && (
        <p>
          <b>{t.principles}:</b> {principles.join(" · ")}
        </p>
      )}
    </>
  );
}

export default function SharedPage({ slug }: { slug: string }) {
  const [data, setData] = useState<SharedSession | SharedWeek | null | undefined>(undefined);
  useEffect(() => {
    void core.getShared(slug).then(setData, () => setData(null));
  }, [slug]);
  if (data === undefined) return <p className="muted pad">{it.modules.loading}</p>;
  if (data === null)
    return (
      <section className="panel stack narrow">
        <h1>{t.goneTitle}</h1>
        <p>{t.gone}</p>
      </section>
    );
  return (
    <div className="print-page">
      <div className="row end no-print">
        <button onClick={() => window.print()}>{t.print}</button>
      </div>
      {data.kind === "session" ? <SessionView s={data} /> : <WeekView w={data} />}
      <p className="muted small">{t.footer}</p>
    </div>
  );
}
